const {ethers}  = require('hardhat');

const { getSelectors, FacetCutAction} = require('./libraries/diamond.js');

async function addFeeFacet(){

    const diamondAddress = process.env.DIAMOND_ADDRESS || "0xa513E6E4b8f2a923D98304ec87F64353C4D5C853"

    console.log("Adding PredictionFeeFacet to diamond: ", diamondAddress)

    const PredictionFeeFacet = await ethers.getContractFactory("PredictionFeeFacet");
    const feeFacet = await PredictionFeeFacet.deploy();
    await feeFacet.deployed()
    console.log('PredictionFeeFacet deployed: ', feeFacet.address);

    // updating the diamondcut facets
    const diamondCutFacet = await ethers.getContractAt('DiamondCutFacet', diamondAddress)

    const selectors = getSelectors(feeFacet);
    // console.log("function selectors: ", selectors);

    const cut = [
        {
            facetAddress: feeFacet.address,
            action: FacetCutAction.Add,
            functionSelectors: selectors

        }
    ]

    const tx = await diamondCutFacet.diamondCut(cut, ethers.constants.AddressZero, '0x')

    console.log("Diamond cut tx: ", tx.hash)
    const receipt = await tx.wait();

    if(!receipt.status){
        throw Error(`Diamond upgrade failed:  ${tx.hash}`)
    }

    console.log("PredctionFeeFacet addded successfully!")

    
    const diamondLoupe = await ethers.getContractAt("DiamondLoupeFacet", diamondAddress)
    const facets = await diamondLoupe.facets()
    console.log("Current facets: ", facets.length)

    return feeFacet.address;
    
}

if(require.main === module){
    addFeeFacet()
    .then(() => process.exit(0))
    .catch(error => {
        console.error(error)
        process.exit(1)
    })
}

exports.addFeeFacet = addFeeFacet