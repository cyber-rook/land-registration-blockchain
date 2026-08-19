async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with the account:", deployer.address);

  // Send a dummy transaction to increment the nonce of the deployer
  const tx = await deployer.sendTransaction({
    to: deployer.address,
    value: 0
  });
  await tx.wait(); // This changes the next contract address!

  // Now deploy your contract
  const LandRegistry = await ethers.getContractFactory("LandRegistry");
  const landRegistry = await LandRegistry.deploy();
  await landRegistry.waitForDeployment(); // or .deployed() depending on your ethers version

  console.log("LandRegistry deployed to:", await landRegistry.getAddress());
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });