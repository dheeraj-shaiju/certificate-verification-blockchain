const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const CONTRACT_ADDRESS =
  process.env.CONTRACT_ADDRESS || '0xdd0A28E5Ef5f52095A279fD756B95e5095088db9';

function loadContractAbi() {
  const abiPath = path.resolve(__dirname, '../../blockchain/CertificateNFT.abi.json');
  if (fs.existsSync(abiPath)) {
    const raw = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
    return Array.isArray(raw) ? raw : raw.abi;
  }
  return [
    'function mintCertificate(address recipient, string cid) external returns (uint256)',
    'function revokeCertificate(uint256 tokenId) external',
    'function getCertificate(uint256 tokenId) external view returns (address currentOwner, string cid, uint64 issuedAt, bool revoked, string uri)',
    'function verifyCid(uint256 tokenId, string candidateCid) external view returns (bool isValid)',
    'event CertificateIssued(uint256 indexed tokenId, address indexed recipient, string cid, string tokenURI, uint64 issuedAt)',
    'event CertificateRevoked(uint256 indexed tokenId, uint64 revokedAt)',
  ];
}

const contractAbi = loadContractAbi();

function getProvider() {
  if (!process.env.ALCHEMY_SEPOLIA_URL) {
    throw new Error('ALCHEMY_SEPOLIA_URL is missing in backend/.env');
  }
  return new ethers.JsonRpcProvider(process.env.ALCHEMY_SEPOLIA_URL);
}

function getReadContract() {
  return new ethers.Contract(CONTRACT_ADDRESS, contractAbi, getProvider());
}

function getWriteContract() {
  const privateKey = process.env.PRIVATE_KEY || process.env.ADMIN_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error('PRIVATE_KEY is missing in backend/.env');
  }
  const wallet = new ethers.Wallet(privateKey, getProvider());
  return {
    wallet,
    contract: new ethers.Contract(CONTRACT_ADDRESS, contractAbi, wallet),
  };
}

async function mintOnChain(cid, recipientAddress) {
  const { wallet, contract } = getWriteContract();
  const recipient =
    recipientAddress && ethers.isAddress(recipientAddress)
      ? recipientAddress
      : wallet.address;

  const tx = await contract.mintCertificate(recipient, cid);
  const receipt = await tx.wait();

  let tokenId = null;
  let issuedAt = null;
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed && parsed.name === 'CertificateIssued') {
        tokenId = parsed.args.tokenId.toString();
        issuedAt = Number(parsed.args.issuedAt);
        break;
      }
    } catch {
      // Ignore unrelated logs
    }
  }

  return {
    tokenId,
    transactionHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    recipient,
    issuedAt,
    contractAddress: CONTRACT_ADDRESS,
  };
}

async function getCertificateOnChain(tokenId) {
  const contract = getReadContract();
  try {
    const cert = await contract.getCertificate(BigInt(tokenId));
    return {
      tokenId: String(tokenId),
      currentOwner: cert.currentOwner,
      cid: cert.cid,
      issuedAt: Number(cert.issuedAt),
      issuedAtIso: new Date(Number(cert.issuedAt) * 1000).toISOString(),
      revoked: Boolean(cert.revoked),
      uri: cert.uri,
      contractAddress: CONTRACT_ADDRESS,
    };
  } catch (err) {
    const msg = `${err?.shortMessage || ''} ${err?.message || ''}`;
    if (
      msg.includes('ERC721NonexistentToken') ||
      msg.includes('execution reverted') ||
      err?.code === 'CALL_EXCEPTION'
    ) {
      return null;
    }
    throw err;
  }
}

async function verifyCidOnChain(tokenId, candidateCid) {
  const contract = getReadContract();
  try {
    return Boolean(await contract.verifyCid(BigInt(tokenId), candidateCid));
  } catch {
    return false;
  }
}

async function findTokenIdByCidOnChain(targetCid) {
  const contract = getReadContract();
  const events = await contract.queryFilter(contract.filters.CertificateIssued());
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].args?.cid === targetCid) {
      return events[i].args.tokenId.toString();
    }
  }
  return null;
}

async function revokeOnChain(tokenId) {
  const { contract } = getWriteContract();
  const tx = await contract.revokeCertificate(BigInt(tokenId));
  const receipt = await tx.wait();
  return {
    tokenId: String(tokenId),
    transactionHash: receipt.hash,
  };
}

module.exports = {
  CONTRACT_ADDRESS,
  mintOnChain,
  getCertificateOnChain,
  verifyCidOnChain,
  findTokenIdByCidOnChain,
  revokeOnChain,
};