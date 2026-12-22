const crypto = require('crypto');

function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function cleanCid(cid) {
  return cid ? String(cid).trim().replace(/^ipfs:\/\//i, '') : null;
}

function formatCertificateMetadata(record) {
  if (!record) return null;
  return {
    certificateId: record.certificateId || null,
    studentName: record.studentName || null,
    studentRegNo: record.studentRegNo || null,
    course: record.course || null,
    graduationYear: record.graduationYear || null,
    institutionName: record.institutionName || null,
    fileName: record.fileName || null,
    sha256Fingerprint: record.sha256Fingerprint || null,
    transactionHash: record.transactionHash || null,
  };
}

module.exports = {
  sha256Buffer,
  cleanCid,
  formatCertificateMetadata,
};