import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";

const CONTRACT_ADDRESS = "0xdd0A28E5Ef5f52095A279fD756B95e5095088db9";

async function main() {
  const rpcUrl = process.env.ALCHEMY_SEPOLIA_URL;
  const privateKey = process.env.PRIVATE_KEY;

  if (!rpcUrl || !privateKey) {
    throw new Error("Missing ALCHEMY_SEPOLIA_URL or PRIVATE_KEY in .env");
  }

  const artifactPath = path.resolve(
    "artifacts/contracts/CertificateNFT.sol/CertificateNFT.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);
  const contract = new ethers.Contract(CONTRACT_ADDRESS, artifact.abi, wallet);

  // Sample test IPFS CID and recipient (using wallet address for quick smoke test)
  const sampleCid = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
  const recipient = wallet.address;

  console.log("Minting test certificate to:", recipient);
  console.log("Using sample CID:", sampleCid);

  const tx = await contract.mintCertificate(recipient, sampleCid);
  console.log("Mint tx hash:", tx.hash);

  const receipt = await tx.wait();
  console.log("Confirmed in block:", receipt.blockNumber);

  // Extract minted tokenId from CertificateIssued event logs
  let tokenId = null;
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed && parsed.name === "CertificateIssued") {
        tokenId = parsed.args.tokenId;
        break;
      }
    } catch {
      // Ignore logs not belonging to CertificateNFT
    }
  }

  if (tokenId === null) {
    throw new Error("Could not find CertificateIssued event in receipt");
  }

  console.log("Minted tokenId:", tokenId.toString());

  // Read back certificate details
  const cert = await contract.getCertificate(tokenId);
  console.log("getCertificate result:", {
    currentOwner: cert.currentOwner,
    cid: cert.cid,
    issuedAt: cert.issuedAt.toString(),
    revoked: cert.revoked,
    uri: cert.uri,
  });

  // Verify matching CID vs non-matching CID
  const validMatch = await contract.verifyCid(tokenId, sampleCid);
  const wrongMatch = await contract.verifyCid(tokenId, "bafywrongcid123456789");

  console.log("verifyCid (matching CID):", validMatch);
  console.log("verifyCid (wrong CID):", wrongMatch);
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exitCode = 1;
});