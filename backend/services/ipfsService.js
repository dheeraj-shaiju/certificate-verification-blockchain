const fs = require('fs');
const pinataSDK = require('@pinata/sdk');
const { sha256Buffer, cleanCid } = require('../utils/hashUtils');

const pinata = new pinataSDK({ pinataJWTKey: process.env.PINATA_JWT });

const IPFS_GATEWAYS = [
  process.env.IPFS_GATEWAY || 'https://gateway.pinata.cloud/ipfs/',
  'https://ipfs.io/ipfs/',
];

async function pinPdfToIpfs(filePath, originalName) {
  const readableStream = fs.createReadStream(filePath);
  const uploadResult = await pinata.pinFileToIPFS(readableStream, {
    pinataMetadata: { name: originalName },
  });
  return uploadResult.IpfsHash;
}

async function fetchIpfsSha256(cid) {
  const normalized = cleanCid(cid);
  for (const base of IPFS_GATEWAYS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/${normalized}`, {
        signal: controller.signal,
      });
      if (res.ok) {
        const arrayBuf = await res.arrayBuffer();
        return sha256Buffer(Buffer.from(arrayBuf));
      }
    } catch {
      // Try next gateway
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

module.exports = {
  pinPdfToIpfs,
  fetchIpfsSha256,
};