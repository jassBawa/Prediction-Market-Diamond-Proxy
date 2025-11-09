/* global ethers */
/* eslint prefer-const: "off" */

const { getSelectors, FacetCutAction } = require('./libraries/diamond.js')

async function deployDiamond () {
  const accounts = await ethers.getSigners()
  const contractOwner = accounts[0]

  // Deploy PredictionMarketInit
  // This initializer sets up storage and creates the YES/NO tokens with initial liquidity
  const PredictionMarketInit = await ethers.getContractFactory('PredictionMarketInit')
  const predictionMarketInit = await PredictionMarketInit.deploy()
  await predictionMarketInit.deployed()
  console.log('PredictionMarketInit deployed:', predictionMarketInit.address)

  // Deploy facets and set the `facetCuts` variable
  console.log('')
  console.log('Deploying facets')
  const FacetNames = [
    'DiamondCutFacet',
    'DiamondLoupeFacet',
    'OwnershipFacet',
    'PredictionLiquidityFacet',
    'PredictionTradingFacet',
    'PredictionLifecycleFacet'
  ]
  // The `facetCuts` variable is the FacetCut[] that contains the functions to add during diamond deployment
  const facetCuts = []
  for (const FacetName of FacetNames) {
    const Facet = await ethers.getContractFactory(FacetName)
    const facet = await Facet.deploy()
    await facet.deployed()
    console.log(`${FacetName} deployed: ${facet.address}`)
    facetCuts.push({
      facetAddress: facet.address,
      action: FacetCutAction.Add,
      functionSelectors: getSelectors(facet)
    })
  }

  // Creating a function call
  // This call gets executed during deployment and can also be executed in upgrades
  // It is executed with delegatecall on the DiamondInit address.
  const initArgs = {
    liquidityProvider: contractOwner.address,
    oracle: contractOwner.address,
    question: 'Will ETH close above $3,000 at year end?',
    initialTokenValue: ethers.utils.parseEther('0.01'),
    initialYesProbability: 50,
    percentageToLock: 50
  }

  let functionCall = predictionMarketInit.interface.encodeFunctionData('init', [initArgs])

  // Setting arguments that will be used in the diamond constructor
  const diamondArgs = {
    owner: contractOwner.address,
    init: predictionMarketInit.address,
    initCalldata: functionCall
  }

  // deploy Diamond
  const Diamond = await ethers.getContractFactory('Diamond')
  const initialLiquidity = ethers.utils.parseEther('10')
  const diamond = await Diamond.deploy(facetCuts, diamondArgs, { value: initialLiquidity })
  await diamond.deployed()
  console.log()
  console.log('Diamond deployed:', diamond.address)

  // returning the address of the diamond
  return diamond.address
}

// We recommend this pattern to be able to use async/await everywhere
// and properly handle errors.
if (require.main === module) {
  deployDiamond()
    .then(() => process.exit(0))
    .catch(error => {
      console.error(error)
      process.exit(1)
    })
}

exports.deployDiamond = deployDiamond
