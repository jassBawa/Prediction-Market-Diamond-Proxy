/* global describe it before ethers */

const {
  getSelectors,
  FacetCutAction,
  removeSelectors,
  findAddressPositionInFacets
} = require('../scripts/libraries/diamond.js')

const { deployDiamond } = require('../scripts/deploy.js')

const { assert } = require('chai')

describe('DiamondTest', async function () {
  let diamondAddress
  let diamondCutFacet
  let diamondLoupeFacet
  let ownershipFacet
  let predictionLiquidityFacet
  let predictionTradingFacet
  let predictionLifecycleFacet
  let tx
  let receipt
  let result
  const addresses = []
  let diamondCutFacetAddress
  let diamondLoupeFacetAddress
  let ownershipFacetAddress
  let predictionLiquidityFacetAddress
  let predictionTradingFacetAddress
  let predictionLifecycleFacetAddress

  before(async function () {
    diamondAddress = await deployDiamond()
    diamondCutFacet = await ethers.getContractAt('DiamondCutFacet', diamondAddress)
    diamondLoupeFacet = await ethers.getContractAt('DiamondLoupeFacet', diamondAddress)
    ownershipFacet = await ethers.getContractAt('OwnershipFacet', diamondAddress)
    predictionLiquidityFacet = await ethers.getContractAt('PredictionLiquidityFacet', diamondAddress)
    predictionTradingFacet = await ethers.getContractAt('PredictionTradingFacet', diamondAddress)
    predictionLifecycleFacet = await ethers.getContractAt('PredictionLifecycleFacet', diamondAddress)

    diamondCutFacetAddress = await diamondLoupeFacet.facetAddress('0x1f931c1c')
    diamondLoupeFacetAddress = await diamondLoupeFacet.facetAddress('0xcdffacc6')
    ownershipFacetAddress = await diamondLoupeFacet.facetAddress('0xf2fde38b')

    const addLiquiditySelector = predictionLiquidityFacet.interface.getSighash('addLiquidity()')
    predictionLiquidityFacetAddress = await diamondLoupeFacet.facetAddress(addLiquiditySelector)

    const buySelector = predictionTradingFacet.interface.getSighash('buyTokensWithETH(uint8,uint256)')
    predictionTradingFacetAddress = await diamondLoupeFacet.facetAddress(buySelector)

    const getPredictionSelector = predictionLifecycleFacet.interface.getSighash('getPrediction()')
    predictionLifecycleFacetAddress = await diamondLoupeFacet.facetAddress(getPredictionSelector)
  })

  it('should have six facets -- call to facetAddresses function', async () => {
    const facetAddresses = await diamondLoupeFacet.facetAddresses()
    for (const address of facetAddresses) {
      addresses.push(address)
    }

    assert.equal(addresses.length, 6)
    const expectedFacets = [
      diamondCutFacetAddress,
      diamondLoupeFacetAddress,
      ownershipFacetAddress,
      predictionLiquidityFacetAddress,
      predictionTradingFacetAddress,
      predictionLifecycleFacetAddress
    ]
    for (const facetAddress of expectedFacets) {
      assert.include(addresses, facetAddress)
    }
  })

  it('facets should have the right function selectors -- call to facetFunctionSelectors function', async () => {
    result = await diamondLoupeFacet.facetFunctionSelectors(diamondCutFacetAddress)
    assert.sameMembers(result, getSelectors(diamondCutFacet))

    result = await diamondLoupeFacet.facetFunctionSelectors(diamondLoupeFacetAddress)
    assert.sameMembers(result, getSelectors(diamondLoupeFacet))

    result = await diamondLoupeFacet.facetFunctionSelectors(ownershipFacetAddress)
    assert.sameMembers(result, getSelectors(ownershipFacet))

    result = await diamondLoupeFacet.facetFunctionSelectors(predictionLiquidityFacetAddress)
    assert.sameMembers(result, getSelectors(predictionLiquidityFacet))

    result = await diamondLoupeFacet.facetFunctionSelectors(predictionTradingFacetAddress)
    assert.sameMembers(result, getSelectors(predictionTradingFacet))

    result = await diamondLoupeFacet.facetFunctionSelectors(predictionLifecycleFacetAddress)
    assert.sameMembers(result, getSelectors(predictionLifecycleFacet))
  })

  it('selectors should be associated to facets correctly -- multiple calls to facetAddress function', async () => {
    assert.equal(
      diamondCutFacetAddress,
      await diamondLoupeFacet.facetAddress('0x1f931c1c')
    )
    assert.equal(
      diamondLoupeFacetAddress,
      await diamondLoupeFacet.facetAddress('0xcdffacc6')
    )
    assert.equal(
      diamondLoupeFacetAddress,
      await diamondLoupeFacet.facetAddress('0x01ffc9a7')
    )
    assert.equal(
      ownershipFacetAddress,
      await diamondLoupeFacet.facetAddress('0xf2fde38b')
    )
    assert.equal(
      predictionLiquidityFacetAddress,
      await diamondLoupeFacet.facetAddress(predictionLiquidityFacet.interface.getSighash('addLiquidity()'))
    )
    assert.equal(
      predictionTradingFacetAddress,
      await diamondLoupeFacet.facetAddress(predictionTradingFacet.interface.getSighash('buyTokensWithETH(uint8,uint256)'))
    )
  })

  it('remove all functions and facets accept \'diamondCut\' and \'facets\'', async () => {
    let selectors = []
    let facets = await diamondLoupeFacet.facets()
    for (let i = 0; i < facets.length; i++) {
      selectors.push(...facets[i].functionSelectors)
    }
    selectors = removeSelectors(selectors, ['facets()', 'diamondCut(tuple(address,uint8,bytes4[])[],address,bytes)'])
    tx = await diamondCutFacet.diamondCut(
      [{
        facetAddress: ethers.constants.AddressZero,
        action: FacetCutAction.Remove,
        functionSelectors: selectors
      }],
      ethers.constants.AddressZero, '0x', { gasLimit: 8000000 })
    receipt = await tx.wait()
    if (!receipt.status) {
      throw Error(`Diamond upgrade failed: ${tx.hash}`)
    }
    facets = await diamondLoupeFacet.facets()
    assert.equal(facets.length, 2)
    const posCut = findAddressPositionInFacets(diamondCutFacetAddress, facets)
    const posLoupe = findAddressPositionInFacets(diamondLoupeFacetAddress, facets)
    assert.sameMembers(facets[posCut][1], ['0x1f931c1c'])
    assert.sameMembers(facets[posLoupe][1], ['0x7a0ed627'])
  })

  it('add most functions and facets', async () => {
    const diamondLoupeFacetSelectors = getSelectors(diamondLoupeFacet).remove(['supportsInterface(bytes4)'])
    const loupeSelectors = diamondLoupeFacetSelectors.remove(['facets()'])
    
    // Any number of functions from any number of facets can be added/replaced/removed in a
    // single transaction
    const cut = [
      {
        facetAddress: diamondLoupeFacetAddress,
        action: FacetCutAction.Add,
        functionSelectors: loupeSelectors
      },
      {
        facetAddress: ownershipFacetAddress,
        action: FacetCutAction.Add,
        functionSelectors: getSelectors(ownershipFacet)
      },
      {
        facetAddress: predictionLiquidityFacetAddress,
        action: FacetCutAction.Add,
        functionSelectors: getSelectors(predictionLiquidityFacet)
      },
      {
        facetAddress: predictionTradingFacetAddress,
        action: FacetCutAction.Add,
        functionSelectors: getSelectors(predictionTradingFacet)
      },
      {
        facetAddress: predictionLifecycleFacetAddress,
        action: FacetCutAction.Add,
        functionSelectors: getSelectors(predictionLifecycleFacet)
      },
    ]
    tx = await diamondCutFacet.diamondCut(cut, ethers.constants.AddressZero, '0x', { gasLimit: 8000000 })
    receipt = await tx.wait()
    if (!receipt.status) {
      throw Error(`Diamond upgrade failed: ${tx.hash}`)
    }
    const facets = await diamondLoupeFacet.facets()
    const facetAddresses = await diamondLoupeFacet.facetAddresses()
    assert.equal(facetAddresses.length, 6)
    assert.equal(facets.length, 6)
    assert.sameMembers(facetAddresses, addresses)
    assert.sameMembers(
      facets[findAddressPositionInFacets(diamondCutFacetAddress, facets)][1],
      getSelectors(diamondCutFacet)
    )

    const loupeFacetSelectors = facets[findAddressPositionInFacets(diamondLoupeFacetAddress, facets)][1]
      .filter(selector => selector !== '0x7a0ed627')
    assert.sameMembers(loupeFacetSelectors, loupeSelectors)

    assert.sameMembers(
      facets[findAddressPositionInFacets(ownershipFacetAddress, facets)][1],
      getSelectors(ownershipFacet)
    )
    assert.sameMembers(
      facets[findAddressPositionInFacets(predictionLiquidityFacetAddress, facets)][1],
      getSelectors(predictionLiquidityFacet)
    )
    assert.sameMembers(
      facets[findAddressPositionInFacets(predictionTradingFacetAddress, facets)][1],
      getSelectors(predictionTradingFacet)
    )
    assert.sameMembers(
      facets[findAddressPositionInFacets(predictionLifecycleFacetAddress, facets)][1],
      getSelectors(predictionLifecycleFacet)
    )
  })
})
