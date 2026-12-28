/**
 * Builds the text stored inside a certificate's QR code.
 *
 * - If VITE_PUBLIC_URL is set (the address of the hosted website) and the certificate is on
 *   the blockchain, the QR holds a link. A phone camera then opens the employer page directly.
 * - Otherwise it holds readable text. The employer page can scan both kinds.
 */
const PUBLIC_URL = (import.meta.env.VITE_PUBLIC_URL || '').replace(/\/$/, '');

export function buildQrPayload(record) {
  if (PUBLIC_URL && record.tokenId) {
    const params = new URLSearchParams({
      tokenId: record.tokenId,
      cid: record.ipfsCID,
      certId: record.certificateId,
    });
    return `${PUBLIC_URL}/verify?${params}`;
  }

  const lines = [
    'CertVerify certificate',
    `Certificate ID: ${record.certificateId}`,
    `Name: ${record.studentName}`,
    `Student ID: ${record.studentId}`,
    `Course: ${record.course}`,
    `Graduation year: ${record.graduationYear}`,
    `Issuer: ${record.institutionName}`,
    `PDF SHA-256: ${record.fileHash || 'not available'}`,
    `IPFS CID: ${record.ipfsCID || 'not uploaded'}`,
  ];
  if (record.tokenId) lines.push(`Token ID: ${record.tokenId}`);
  return lines.join('\n');
}
