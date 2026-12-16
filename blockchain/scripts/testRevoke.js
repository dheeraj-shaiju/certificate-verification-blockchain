import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";

const CONTRACT_ADDRESS = "0xdd0A28E5Ef5f52095A279fD756B95e5095088db9";
const TOKEN_ID = 1n;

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

  const beforeCert = await contract.getCertificate(TOKEN_ID);
  console.log("Before revocation:", {
    cid: beforeCert.cid,
    revoked: beforeCert.revoked,
  });

  const tx = await contract.revokeCertificate(TOKEN_ID);
  console.log("Revoke tx hash:", tx.hash);

  const receipt = await tx.wait();
  console.log("Confirmed in block:", receipt.blockNumber);

  const afterCert = await contract.getCertificate(TOKEN_ID);
  console.log("After revocation:", {
    cid: afterCert.cid,
    revoked: afterCert.revoked,
  });

  const validAfterRevoke = await contract.verifyCid(TOKEN_ID, afterCert.cid);
  console.log("verifyCid after revocation (matching CID):", validAfterRevoke);
}

main().catch((err) => {
  console.error("Revocation test failed:", err);
  process.exitCode = 1;
});