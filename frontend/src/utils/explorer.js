// Links to Etherscan, a public website that shows everything on the Sepolia test network.
const EXPLORER = 'https://sepolia.etherscan.io';

export function transactionUrl(transactionHash) {
  return `${EXPLORER}/tx/${transactionHash}`;
}

export function tokenUrl(contractAddress, tokenId) {
  return `${EXPLORER}/token/${contractAddress}?a=${tokenId}`;
}
