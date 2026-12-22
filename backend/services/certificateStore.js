const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, '../data');
const STORE_PATH = path.join(DATA_DIR, 'certificates.json');

function readAll() {
  try {
    if (!fs.existsSync(STORE_PATH)) return [];
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(entries) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(entries, null, 2), 'utf8');
}

function getAllRecords() {
  return readAll();
}

function saveRecord(entry) {
  const all = readAll();
  const filtered = all.filter(
    (item) =>
      !(entry.tokenId && item.tokenId === String(entry.tokenId)) &&
      !(entry.certificateId && item.certificateId === entry.certificateId)
  );
  filtered.unshift({
    ...entry,
    tokenId: entry.tokenId != null ? String(entry.tokenId) : null,
    savedAt: new Date().toISOString(),
  });
  writeAll(filtered);
}

function findByTokenId(tokenId) {
  return readAll().find((item) => item.tokenId === String(tokenId)) || null;
}

function findBySha256(hash) {
  const normalized = String(hash || '').trim().toLowerCase().replace(/^0x/, '');
  return (
    readAll().find(
      (item) => (item.sha256Fingerprint || '').toLowerCase() === normalized
    ) || null
  );
}

function findByCid(cid) {
  const clean = String(cid || '').trim().replace(/^ipfs:\/\//i, '');
  return readAll().find((item) => item.ipfsCID === clean) || null;
}

function findByCertificateId(certificateId) {
  const target = String(certificateId || '').trim().toUpperCase();
  return (
    readAll().find(
      (item) => (item.certificateId || '').toUpperCase() === target
    ) || null
  );
}

module.exports = {
  getAllRecords,
  saveRecord,
  findByTokenId,
  findBySha256,
  findByCid,
  findByCertificateId,
};