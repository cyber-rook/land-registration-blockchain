const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    const signers = await hre.ethers.getSigners();
    const tahsildarAccount2 = signers[2]; // 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC

    console.log("Deploying LandRegistry with Tahsildar Account #2:", tahsildarAccount2.address);

    const LandRegistry = await hre.ethers.getContractFactory("LandRegistry", tahsildarAccount2);
    const landRegistry = await LandRegistry.deploy();
    await landRegistry.waitForDeployment();

    const deployedAddress = await landRegistry.getAddress();
    console.log("LandRegistry deployed to:", deployedAddress);
    console.log("Authorized Tahsildar:", tahsildarAccount2.address);

    // Automatically sync contractAddress into frontend/app.js
    const appJsPath = path.join(__dirname, "..", "frontend", "app.js");
    if (fs.existsSync(appJsPath)) {
        let appJsContent = fs.readFileSync(appJsPath, "utf8");
        const updatedContent = appJsContent.replace(
            /let contractAddress\s*=\s*["']0x[a-fA-F0-9]{40}["'];/,
            `let contractAddress = "${deployedAddress}";`
        );
        fs.writeFileSync(appJsPath, updatedContent, "utf8");
        console.log("Synced contractAddress into frontend/app.js");
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});