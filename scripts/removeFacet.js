const {ethers} = require("hardhat")
const {getSelectors, FacetCutAction} = require('./libraries/diamond')

async function removeFacet(facetName) {
    const diamondAddress = process.env.DIAMOND_ADDRESS || "0xa513E6E4b8f2a923D98304ec87F64353C4D5C853"

    const facet = await ethers.getContractAt(facetName, diamondAddress);

    if(!facet){
        throw Error("No Facet found")
    }
    const selectors = getSelectors(facet);

    const cut = [
        {
            facetAddress: ethers.constants.AddressZero,
            action: FacetCutAction.Remove,
            functionSelectors: selectors
        }
    ]

    const diamondCutFacet = await ethers.getContractAt('DiamondCutFacet', diamondAddress);

    const tx = await diamondCutFacet.diamondCut(cut, ethers.constants.AddressZero, '0x')

    const receipt = await tx.wait()

    if(!receipt.status){
        throw Error(`Diamond upgrade failed: ${tx.hash}`)
    }

    const diamondLoupe = await ethers.getContractAt('DiamondLoupeFacet', diamondAddress);
    const facets = await diamondLoupe.facets();
    console.log('facets: ', facets)
}

if (require.main === module) {
    const facetName = process.argv[2] || 'PredictionFeeFacet'
    removeFacet(facetName)
      .then(() => process.exit(0))
      .catch(error => {
        console.error(error)
        process.exit(1)
      })
}  

exports.removeFacet = removeFacet;