/* global describe it before beforeEach ethers */

const { expect } = require('chai')
const { deployDiamond } = require('../scripts/deploy.js')

describe('Prediction Market Facets', function () {
  let diamondAddress
  let owner
  let trader
  let other
  let liquidityFacet
  let tradingFacet
  let lifecycleFacet
  let yesToken
  let noToken
  let buyAmount
  let sellAmount
  let buyPrice
  let sellPrice

  before(async function () {
    [owner, trader, other] = await ethers.getSigners()
    diamondAddress = await deployDiamond()
    liquidityFacet = await ethers.getContractAt('PredictionLiquidityFacet', diamondAddress)
    tradingFacet = await ethers.getContractAt('PredictionTradingFacet', diamondAddress)
    lifecycleFacet = await ethers.getContractAt('PredictionLifecycleFacet', diamondAddress)

    const prediction = await lifecycleFacet.getPrediction()
    yesToken = await ethers.getContractAt('PredictionMarketToken', prediction.yesToken)
    noToken = await ethers.getContractAt('PredictionMarketToken', prediction.noToken)
  })

  it('initializes prediction market state', async function () {
    const prediction = await lifecycleFacet.getPrediction()
    expect(prediction.question).to.equal('Will ETH close above $3,000 at year end?')
    expect(prediction.oracle).to.equal(owner.address)
    expect(prediction.predictionMarketOwner).to.equal(owner.address)
    expect(prediction.isReported).to.equal(false)
    expect(prediction.winningToken).to.equal(ethers.constants.AddressZero)
    expect(prediction.lpTradingRevenue).to.equal(0)
    expect(prediction.initialTokenValue).to.equal(ethers.utils.parseEther('0.01'))
    expect(prediction.initialProbability).to.equal(50)
    expect(prediction.percentageLocked).to.equal(50)
    expect(prediction.yesTokenReserve).to.equal(prediction.noTokenReserve)
    expect(prediction.ethCollateral).to.equal(ethers.utils.parseEther('10'))

    await expect(
      yesToken.connect(owner).transfer(other.address, 1)
    ).to.be.reverted
  })

  it('owner can add and remove liquidity before report', async function () {
    const additionalLiquidity = ethers.utils.parseEther('1')
    const predictionBefore = await lifecycleFacet.getPrediction()

    await expect(
      liquidityFacet.connect(owner).addLiquidity({ value: additionalLiquidity })
    ).to.emit(liquidityFacet, 'LiquidityAdded')

    let prediction = await lifecycleFacet.getPrediction()
    expect(prediction.ethCollateral).to.equal(predictionBefore.ethCollateral.add(additionalLiquidity))

    const tokensMinted = additionalLiquidity.mul(ethers.utils.parseEther('1')).div(
      predictionBefore.initialTokenValue
    )
    expect(prediction.yesTokenReserve).to.equal(predictionBefore.yesTokenReserve.add(tokensMinted))
    expect(prediction.noTokenReserve).to.equal(predictionBefore.noTokenReserve.add(tokensMinted))

    await expect(
      liquidityFacet.connect(owner).removeLiquidity(additionalLiquidity)
    ).to.emit(liquidityFacet, 'LiquidityRemoved')

    prediction = await lifecycleFacet.getPrediction()
    expect(prediction.ethCollateral).to.equal(predictionBefore.ethCollateral)
    expect(prediction.yesTokenReserve).to.equal(predictionBefore.yesTokenReserve)
    expect(prediction.noTokenReserve).to.equal(predictionBefore.noTokenReserve)
  })

  it('allows trading before market resolution', async function () {
    const predictionState = await lifecycleFacet.getPrediction()
    buyAmount = predictionState.yesTokenReserve.div(2)
    expect(buyAmount).to.be.gt(0)
    buyPrice = await tradingFacet.connect(trader).getBuyPriceInEth(0, buyAmount)

    await expect(
      tradingFacet.connect(trader).buyTokensWithETH(0, buyAmount, { value: buyPrice })
    ).to.emit(tradingFacet, 'TokensPurchased')

    expect(await yesToken.balanceOf(trader.address)).to.equal(buyAmount)

    sellAmount = buyAmount.div(2)
    await yesToken.connect(trader).approve(diamondAddress, sellAmount)
    sellPrice = await tradingFacet.connect(trader).getSellPriceInEth(0, sellAmount)

    await expect(
      tradingFacet.connect(trader).sellTokensForEth(0, sellAmount)
    ).to.emit(tradingFacet, 'TokensSold')

    expect(await yesToken.balanceOf(trader.address)).to.equal(buyAmount.sub(sellAmount))
  })

  it('oracle can report and winner can redeem', async function () {
    await expect(
      lifecycleFacet.connect(owner).report(0)
    ).to.emit(lifecycleFacet, 'MarketReported')

    const remainingTokens = buyAmount.sub(sellAmount)
    const traderBalanceBefore = await ethers.provider.getBalance(trader.address)

    await expect(
      lifecycleFacet.connect(trader).redeemWinningTokens(remainingTokens)
    ).to.emit(lifecycleFacet, 'WinningTokensRedeemed')

    expect(await yesToken.balanceOf(trader.address)).to.equal(0)

    const traderBalanceAfter = await ethers.provider.getBalance(trader.address)
    expect(traderBalanceAfter).to.be.gt(traderBalanceBefore)
  })
})

