/**
 * Talks to the Node.js backend in the backend/ folder.
 *
 *   GET  /api/status              -> { message }
 *   POST /api/certificates/issue       -> form-data: certificatePDF (the file) + certificate details
 *                                         returns the fingerprint, IPFS CID, token ID and transaction
 *   POST /api/certificates/verify-qr   -> JSON: { payload } (the text inside the QR code)
 *   POST /api/certificates/verify-pdf  -> form-data: certificatePDF
 *                                         both return { status, message, certificate, blockchain }
 *
 * The backend address can be changed with VITE_API_URL in frontend/.env
 * (default: http://localhost:5000).
 */

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

// Public Pinata gateway: opens a file on IPFS from its CID.
const IPFS_GATEWAY = 'https://gateway.pinata.cloud/ipfs/';

export function ipfsUrl(cid) {
  return `${IPFS_GATEWAY}${cid}`;
}

// fetch() that gives up after "ms" milliseconds instead of waiting forever.
async function fetchWithTimeout(url, options = {}, ms = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// true if the backend answers on /api/status
export async function isBackendOnline() {
  try {
    const response = await fetchWithTimeout(`${API_URL}/api/status`, {}, 2500);
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Sends the PDF and its details to the backend, which stores the file on IPFS
 * and records the certificate on the Sepolia blockchain.
 * @param {File} file
 * @param {object} details - certificateId, studentName, studentId, course, graduationYear, institutionName
 * @returns {{ cid, hash, tokenId, transactionHash, contractAddress }}
 * Throws an Error with a readable message if anything goes wrong.
 */
export async function issueOnBlockchain(file, details) {
  const formData = new FormData();
  formData.append('certificateId', details.certificateId);
  formData.append('studentName', details.studentName);
  formData.append('studentRegNo', details.studentId); // the backend calls it "register number"
  formData.append('course', details.course);
  formData.append('graduationYear', details.graduationYear);
  formData.append('institutionName', details.institutionName);
  formData.append('certificatePDF', file, file.name);

  let response;
  try {
    // IPFS and then the blockchain both take time, so allow up to 2 minutes.
    response = await fetchWithTimeout(
      `${API_URL}/api/certificates/issue`,
      { method: 'POST', body: formData },
      120000,
    );
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('The server took too long. Check Etherscan before issuing it again.');
    }
    throw new Error('The server is not reachable.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `The server returned error ${response.status}.`);
  if (!data.ipfsCID) throw new Error('The server did not return an IPFS CID.');

  return {
    cid: data.ipfsCID,
    hash: data.sha256Fingerprint,
    tokenId: data.tokenId || null,
    transactionHash: data.transactionHash || null,
    contractAddress: data.contractAddress || null,
  };
}

// ---------- Employer verification ----------

async function askVerifier(path, options) {
  let response;
  try {
    response = await fetchWithTimeout(
      `${API_URL}/api/certificates/${path}`,
      { method: 'POST', ...options },
      45000,
    );
  } catch (error) {
    throw new Error(
      error.name === 'AbortError'
        ? 'The check took too long. Please try again.'
        : 'The server is not reachable. Please try again later.',
    );
  }
  const data = await response.json().catch(() => null);
  if (!data?.status) throw new Error(data?.message || 'The server sent an unexpected answer.');
  return data;
}

// text = whatever was inside the QR code
export function verifyQr(text) {
  return askVerifier('verify-qr', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload: text }),
  });
}

export function verifyPdf(file) {
  const formData = new FormData();
  formData.append('certificatePDF', file, file.name);
  return askVerifier('verify-pdf', { body: formData });
}
