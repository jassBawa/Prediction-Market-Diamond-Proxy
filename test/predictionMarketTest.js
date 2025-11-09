/* global describe it before ethers */

const { expect } = require('chai')
const { deployDiamond } = require('../scripts/deploy.js')

describe('Prediction Market Diamond', function () {
  let diamondAddress
  let owner
  let trader
  let trader2
  let liquidityFacet
  let tradingFacet
  let lifecycleFacet
  let yesToken
  let noToken
  let buyAmount
  let sellAmount

  before(async function () {
    [owner, trader, trader2] = await ethers.getSigners()
    diamondAddress = await deployDiamond()
    liquidityFacet = await ethers.getContractAt('PredictionLiquidityFacet', diamondAddress)
    tradingFacet = await ethers.getContractAt('PredictionTradingFacet', diamondAddress)
    lifecycleFacet = await ethers.getContractAt('PredictionLifecycleFacet', diamondAddress)

    const prediction = await lifecycleFacet.getPrediction()
    yesToken = await ethers.getContractAt('PredictionMarketToken', prediction.yesToken)
    noToken = await ethers.getContractAt('PredictionMarketToken', prediction.noToken)
  })

  describe('Initialization', function () {
    it('should initialize prediction market with correct parameters', async function () {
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
    })

    it('should prevent liquidity provider from transferring locked tokens', async function () {
      await expect(
        yesToken.connect(owner).transfer(trader.address, 1)
      ).to.be.reverted
    })
  })

  describe('Liquidity Management', function () {
    it('should allow owner to add liquidity before market resolution', async function () {
      const additionalLiquidity = ethers.utils.parseEther('1')
      const predictionBefore = await lifecycleFacet.getPrediction()

      await expect(
        liquidityFacet.connect(owner).addLiquidity({ value: additionalLiquidity })
      ).to.emit(liquidityFacet, 'LiquidityAdded')

      const prediction = await lifecycleFacet.getPrediction()
      expect(prediction.ethCollateral).to.equal(predictionBefore.ethCollateral.add(additionalLiquidity))

      const tokensMinted = additionalLiquidity.mul(ethers.utils.parseEther('1')).div(
        predictionBefore.initialTokenValue
      )
      expect(prediction.yesTokenReserve).to.equal(predictionBefore.yesTokenReserve.add(tokensMinted))
      expect(prediction.noTokenReserve).to.equal(predictionBefore.noTokenReserve.add(tokensMinted))
    })

    it('should allow owner to remove liquidity before market resolution', async function () {
      const predictionBefore = await lifecycleFacet.getPrediction()
      const liquidityToRemove = ethers.utils.parseEther('1')

      await expect(
        liquidityFacet.connect(owner).removeLiquidity(liquidityToRemove)
      ).to.emit(liquidityFacet, 'LiquidityRemoved')

      const prediction = await lifecycleFacet.getPrediction()
      expect(prediction.ethCollateral).to.equal(predictionBefore.ethCollateral.sub(liquidityToRemove))
    })

    it('should prevent non-owner from adding liquidity', async function () {
      await expect(
        liquidityFacet.connect(trader).addLiquidity({ value: ethers.utils.parseEther('1') })
      ).to.be.reverted
    })

    it('should prevent non-owner from removing liquidity', async function () {
      await expect(
        liquidityFacet.connect(trader).removeLiquidity(ethers.utils.parseEther('1'))
      ).to.be.reverted
    })
  })

  describe('Trading - Buying Tokens', function () {
    it('should allow trader to buy YES tokens', async function () {
      const predictionState = await lifecycleFacet.getPrediction()
      buyAmount = predictionState.yesTokenReserve.div(2)
      const buyPrice = await tradingFacet.getBuyPriceInEth(0, buyAmount)
      const lpRevenueBefore = predictionState.lpTradingRevenue

      await expect(
        tradingFacet.connect(trader).buyTokensWithETH(0, buyAmount, { value: buyPrice })
      ).to.emit(tradingFacet, 'TokensPurchased')

      expect(await yesToken.balanceOf(trader.address)).to.equal(buyAmount)
      
      const lpRevenueAfter = (await lifecycleFacet.getPrediction()).lpTradingRevenue
      expect(lpRevenueAfter).to.equal(lpRevenueBefore.add(buyPrice))
    })

    it('should allow trader to buy NO tokens', async function () {
      const predictionState = await lifecycleFacet.getPrediction()
      const noBuyAmount = predictionState.noTokenReserve.div(4)
      const noBuyPrice = await tradingFacet.connect(trader2).getBuyPriceInEth(1, noBuyAmount)

      await expect(
        tradingFacet.connect(trader2).buyTokensWithETH(1, noBuyAmount, { value: noBuyPrice })
      ).to.emit(tradingFacet, 'TokensPurchased')

      expect(await noToken.balanceOf(trader2.address)).to.equal(noBuyAmount)
    })

    it('should revert when buying with incorrect ETH amount', async function () {
      const predictionState = await lifecycleFacet.getPrediction()
      const amount = predictionState.yesTokenReserve.div(10)
      const correctPrice = await tradingFacet.getBuyPriceInEth(0, amount)
      const wrongPrice = correctPrice.div(2)

      await expect(
        tradingFacet.connect(trader).buyTokensWithETH(0, amount, { value: wrongPrice })
      ).to.be.reverted
    })

    it('should revert when buying more tokens than available reserve', async function () {
      const predictionState = await lifecycleFacet.getPrediction()
      const excessiveAmount = predictionState.yesTokenReserve.add(1)
      
      await expect(
        tradingFacet.getBuyPriceInEth(0, excessiveAmount)
      ).to.be.reverted
    })

    it('should prevent owner from buying tokens', async function () {
      const amount = ethers.utils.parseEther('1')
      const price = await tradingFacet.getBuyPriceInEth(0, amount)

      await expect(
        tradingFacet.connect(owner).buyTokensWithETH(0, amount, { value: price })
      ).to.be.reverted
    })
  })

  describe('Trading - Selling Tokens', function () {
    it('should allow trader to sell YES tokens', async function () {
      sellAmount = buyAmount.div(2)
      await yesToken.connect(trader).approve(diamondAddress, sellAmount)
      const sellPrice = await tradingFacet.getSellPriceInEth(0, sellAmount)
      const traderBalanceBefore = await ethers.provider.getBalance(trader.address)

      await expect(
        tradingFacet.connect(trader).sellTokensForEth(0, sellAmount)
      ).to.emit(tradingFacet, 'TokensSold')

      expect(await yesToken.balanceOf(trader.address)).to.equal(buyAmount.sub(sellAmount))
      expect(await ethers.provider.getBalance(trader.address)).to.be.gt(traderBalanceBefore)
    })

    it('should revert when selling without sufficient token balance', async function () {
      const excessiveAmount = (await yesToken.balanceOf(trader.address)).add(1)
      await yesToken.connect(trader).approve(diamondAddress, excessiveAmount)

      await expect(
        tradingFacet.connect(trader).sellTokensForEth(0, excessiveAmount)
      ).to.be.reverted
    })

    it('should revert when selling without sufficient allowance', async function () {
      const amount = await yesToken.balanceOf(trader.address)
      await yesToken.connect(trader).approve(diamondAddress, 0)

      await expect(
        tradingFacet.connect(trader).sellTokensForEth(0, amount)
      ).to.be.reverted
    })

    it('should prevent owner from selling tokens', async function () {
      const amount = ethers.utils.parseEther('1')

      await expect(
        tradingFacet.connect(owner).sellTokensForEth(0, amount)
      ).to.be.reverted
    })

    it('should draw from collateral when lpTradingRevenue is insufficient', async function () {
      const balance = await yesToken.balanceOf(trader.address)
      const halfAmount = balance.div(2)
      
      if (halfAmount.gt(0)) {
        await yesToken.connect(trader).approve(diamondAddress, halfAmount)
        
        await expect(
          tradingFacet.connect(trader).sellTokensForEth(0, halfAmount)
        ).to.emit(tradingFacet, 'TokensSold')
      }
    })
  })

  describe('Market Resolution', function () {
    it('should allow oracle to report outcome', async function () {
      await expect(
        lifecycleFacet.connect(owner).report(0)
      ).to.emit(lifecycleFacet, 'MarketReported')

      const prediction = await lifecycleFacet.getPrediction()
      expect(prediction.isReported).to.equal(true)
      expect(prediction.winningToken).to.equal(yesToken.address)
    })

    it('should prevent trading after reporting', async function () {
      const amount = ethers.utils.parseEther('1')
      const price = await tradingFacet.getBuyPriceInEth(0, amount)

      await expect(
        tradingFacet.connect(trader).buyTokensWithETH(0, amount, { value: price })
      ).to.be.reverted
    })

    it('should allow winner to redeem tokens', async function () {
      const traderYesBalance = await yesToken.balanceOf(trader.address)
      const traderBalanceBefore = await ethers.provider.getBalance(trader.address)

      await expect(
        lifecycleFacet.connect(trader).redeemWinningTokens(traderYesBalance)
      ).to.emit(lifecycleFacet, 'WinningTokensRedeemed')

      expect(await yesToken.balanceOf(trader.address)).to.equal(0)
      expect(await ethers.provider.getBalance(trader.address)).to.be.gt(traderBalanceBefore)
    })

    it('should revert when redeeming more tokens than owned', async function () {
      const excessiveAmount = ethers.utils.parseEther('1000000')

      await expect(
        lifecycleFacet.connect(trader).redeemWinningTokens(excessiveAmount)
      ).to.be.reverted
    })

    it('should prevent owner from redeeming tokens', async function () {
      const amount = ethers.utils.parseEther('1')

      await expect(
        lifecycleFacet.connect(owner).redeemWinningTokens(amount)
      ).to.be.reverted
    })

    it('should allow owner to withdraw revenue', async function () {
      const ownerBalanceBefore = await ethers.provider.getBalance(owner.address)

      await expect(
        lifecycleFacet.connect(owner).resolveMarketAndWithdraw()
      ).to.emit(lifecycleFacet, 'MarketResolved')

      expect(await ethers.provider.getBalance(owner.address)).to.be.gt(ownerBalanceBefore)
      expect((await lifecycleFacet.getPrediction()).lpTradingRevenue).to.equal(0)
    })
  })
})

