const { ethers } = require("hardhat");
const { getSelectors, FacetCutAction } = require("./libraries/diamond");

async function upgradeFacet(facetName) {
  const diamondAddress =
    process.env.DIAMOND_ADDRESS || "0xa513E6E4b8f2a923D98304ec87F64353C4D5C853";

  console.log(`\n🔷 Upgrading ${facetName} in diamond: ${diamondAddress}`);


  const diamondLoupe = await ethers.getContractAt('DiamondLoupeFacet', diamondAddress);
  const existingFacets = await diamondLoupe.facets();
  

  let oldFacetAddress = null;
  let oldSelectors = [];
  
  const Facet = await ethers.getContractFactory(facetName);
  const newFacet = await Facet.deploy();
  await newFacet.deployed();
  console.log(`New ${facetName} deployed to: ${newFacet.address}`);

  const allNewSelectors = getSelectors(newFacet);
  console.log(`\n New facet has ${allNewSelectors.length} functions`);

  const allExistingSelectors = [];
  for (const facet of existingFacets) {
    allExistingSelectors.push(...facet.functionSelectors);
  }

  const selectorsToReplace = [];
  const selectorsToAdd = [];

  for (const selector of allNewSelectors) {
    if (allExistingSelectors.includes(selector)) {
      selectorsToReplace.push(selector);
    } else {
      selectorsToAdd.push(selector);
    }
  }

  selectorsToReplace.forEach(sel => console.log(`   - ${sel}`));
  selectorsToAdd.forEach(sel => console.log(`   - ${sel}`));

  const cut = [];

  if (selectorsToReplace.length > 0) {
    cut.push({
      facetAddress: newFacet.address,
      action: FacetCutAction.Replace,
      functionSelectors: selectorsToReplace,
    });
  }

  if (selectorsToAdd.length > 0) {
    cut.push({
      facetAddress: newFacet.address,
      action: FacetCutAction.Add,
      functionSelectors: selectorsToAdd,
    });
  }

  if (cut.length === 0) {
    console.log(`\n No changes needed - all selectors already exist at the same address`);
    return newFacet.address;
  }

  console.log(`\n Executing diamond cut...`);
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

  console.log(`\nSuccessfully upgraded ${facetName}!`);
  console.log(`Transaction hash: ${tx.hash}`);
  console.log(` Summary:`);
  console.log(`   - Replaced: ${selectorsToReplace.length} function(s)`);
  console.log(`   - Added: ${selectorsToAdd.length} new function(s)`);
  console.log(`   - New facet address: ${newFacet.address}`);

  return newFacet.address;
}

if (require.main == module) {
  const facetName = process.argv[2] || "PredictionFeeFacet";
  
  upgradeFacet(facetName)
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });``
}

exports.upgradeFacet = upgradeFacet;

