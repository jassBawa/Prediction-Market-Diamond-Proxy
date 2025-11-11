const { ethers } = require('hardhat');

async function listFacets() {
    const diamondAddress = process.env.DIAMOND_ADDRESS || "0xa513E6E4b8f2a923D98304ec87F64353C4D5C853"

    const diamondLoupe = await ethers.getContractAt('DiamondLoupeFacet', diamondAddress)

    const facets = await diamondLoupe.facets();
    console.log("Total facetes: ", facets.length)

    for(let i=0; i<facets.length; i++){
        const facet = facets[i]
        console.log(`Facet ${i+1}:`)
        console.log("facet Address: ", facet.facetAddress);
        console.log("functions: ", facet.functionSelectors.length)
        console.log('  Selectors:', facet.functionSelectors.join(', '))
    }

    const addresses = await diamondLoupe.facetAddresses();
    console.log("Facet addresses: ", addresses);

    return facets
}


if (require.main === module) {
    listFacets()
      .then(() => process.exit(0))
      .catch(error => {
        console.error(error)
        process.exit(1)
      })
  }
  
  exports.listFacets = listFacets