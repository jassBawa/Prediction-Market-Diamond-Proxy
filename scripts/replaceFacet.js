const { ethers } = require("hardhat");
const { getSelectors, FacetCutAction } = require("./libraries/diamond");

async function replaceFacet(facetName) {
  const diamondAddress =
    process.env.DIAMOND_ADDRESS || "0xa513E6E4b8f2a923D98304ec87F64353C4D5C853";

  console.log(`Replacing ${facetName} in diamond: `, diamondAddress);

  const Facet = await ethers.getContractFactory(facetName);
  const newFacet = await Facet.deploy();
  await newFacet.deployed();

  const selectors = getSelectors(newFacet);

  const cut = [
    {
      facetAddress: newFacet.address,
      action: FacetCutAction.Replace,
      functionSelectors: selectors,
    },
  ];

  const diamondCutFacet = await ethers.getContractAt(
    "DiamondCutFacet",
    diamondAddress
  );
  const tx = await diamondCutFacet.diamondCut(
    cut,
    ethers.constants.AddressZero,
    "0x"
  );

  const receipt = await tx.wait();

  if (!receipt.status) {
    throw Error(`Diamond upgrade failed: ${tx.hash}`);
  }

  return newFacet.address;
}

if (require.main == module) {
  const facetName = process.argv[2] || "PredictionFeeFacet";
  replaceFacet(facetName)
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

exports.replaceFacet = replaceFacet;
