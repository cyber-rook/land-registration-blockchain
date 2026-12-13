const hre = require("hardhat");
const fs = require("fs");

async function main() {
    const [registrar, unauthorizedUser] = await hre.ethers.getSigners();
    const LandRegistry = await hre.ethers.getContractFactory("LandRegistry");
    const registry = await LandRegistry.deploy();
    await registry.waitForDeployment();

    console.log("Benchmarking LandRegistry at:", await registry.getAddress());

    const results = [
        "Operation,SurveyNumber,Vertices,GasUsed,LatencyMs,Status"
    ];

    // 1. Gas & Latency scaling across 3, 4, 6, 8, and 12 polygon vertices
    const vertexCounts = [3, 4, 6, 8, 12];
    for (let i = 0; i < vertexCounts.length; i++) {
        const vCount = vertexCounts[i];
        const surveyNum = 5000 + i;
        const coords = [];
        for (let v = 0; v < vCount; v++) {
            const lat = (10.7870 + v * 0.0005).toFixed(6);
            const lon = (79.1378 + v * 0.0005).toFixed(6);
            coords.push(`${lat},${lon}`);
        }
        const locationStr = coords.join("|");
        const commitment = hre.ethers.solidityPackedKeccak256(
            ["uint256", "string"],
            [surveyNum, `CITIZEN_UID_${surveyNum}`]
        );

        const t0 = performance.now();
        const tx = await registry.connect(registrar).registerLand(
            surveyNum,
            locationStr,
            `Landowner_${i}`,
            commitment,
            0
        );
        const receipt = await tx.wait();
        const latency = (performance.now() - t0).toFixed(2);

        results.push(`registerLand,${surveyNum},${vCount},${receipt.gasUsed.toString()},${latency},Success`);
        console.log(`Registered Survey #${surveyNum} (${vCount} vertices) -> Gas: ${receipt.gasUsed}, Latency: ${latency} ms`);
    }

    // 2. Ownership Mutation / Transfer benchmark
    const newCommitment = hre.ethers.solidityPackedKeccak256(
        ["uint256", "string"],
        [5000, "NEW_BUYER_UID_999"]
    );
    const tTransfer0 = performance.now();
    const txTransfer = await registry.connect(registrar).transferOwnership(
        5000,
        "Buyer_Arjun",
        newCommitment
    );
    const receiptTransfer = await txTransfer.wait();
    const transferLatency = (performance.now() - tTransfer0).toFixed(2);

    results.push(`transferOwnership,5000,3,${receiptTransfer.gasUsed.toString()},${transferLatency},Success`);
    console.log(`Transferred Survey #5000 -> Gas: ${receiptTransfer.gasUsed}, Latency: ${transferLatency} ms`);

    // 3. Public Verification Read Latency (50 calls average)
    const tRead0 = performance.now();
    for (let r = 0; r < 50; r++) {
        await registry.getLand(5000);
    }
    const avgReadMs = ((performance.now() - tRead0) / 50).toFixed(3);
    results.push(`getLand_avg50,5000,3,0,${avgReadMs},Success`);
    console.log(`Average Public Read Latency (50 calls): ${avgReadMs} ms`);

    // 4. Security Verification: Unauthorized write blocked by onlyRegistrar
    try {
        await registry.connect(unauthorizedUser).registerLand(
            9999,
            "10.7870,79.1378|10.7875,79.1383|10.7880,79.1378",
            "Attacker",
            newCommitment,
            0
        );
    } catch (err) {
        results.push(`unauthorizedWriteAttempt,9999,3,0,0,Blocked_By_onlyRegistrar`);
        console.log("Security Check Passed: Unauthorized wallet write blocked by onlyRegistrar.");
    }

    fs.writeFileSync("benchmark_results.csv", results.join("\n"));
    console.log("\nSaved quantitative dataset to benchmark_results.csv");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});