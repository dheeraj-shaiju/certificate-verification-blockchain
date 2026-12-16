import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";

async function main() {
  const rpcUrl = process.env.ALCHEMY_SEPOLIA_URL;
  const privateKey = process.env.PRIVATE_KEY;
  const initialOwner = process.env.INITIAL_OWNER_ADDRESS;

  if (!rpcUrl) {
    throw new Error("Missing ALCHEMY_SEPOLIA_URL in .env");
  }
  if (!privateKey) {
    throw new Error("Missing PRIVATE_KEY in .env");
  }
  if (!initialOwner || !ethers.isAddress(initialOwner)) {
    throw new Error("Missing or invalid INITIAL_OWNER_ADDRESS in .env");
  }

  const artifactPath = path.resolve(
    "artifacts/contracts/CertificateNFT.sol/CertificateNFT.json"
  );
  if (!fs.existsSync(artifactPath)) {
    throw new Error(
      "Artifact not found. Run `npx hardhat compile` inside blockchain/ first."
    );
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);

  const balance = await provider.getBalance(wallet.address);
  console.log("Deploying with wallet:", wallet.address);
  console.log("Sepolia balance (ETH):", ethers.formatEther(balance));
  console.log("Initial contract owner:", initialOwner);

  const factory = new ethers.ContractFactory(
    artifact.abi,
    artifact.bytecode,
    wallet
  );

  const contract = await factory.deploy(initialOwner);
  console.log("Deployment tx hash:", contract.deploymentTransaction().hash);

  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();

  console.log("CertificateNFT deployed to Sepolia:", contractAddress);
}

main().catch((err) => {
  console.error("Deployment failed:", err);
  process.exitCode = 1;
});