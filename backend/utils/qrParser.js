const { cleanCid } = require('./hashUtils');

/**
 * Parses QR payloads across supported formats:
 * - Verification URL: https://.../verify?tokenId=1&cid=...&certId=...
 * - Legacy Phase I multi-line text ("Certificate ID: ...", "IPFS CID: ...", "PDF SHA-256: ...")
 * - JSON object or JSON string
 */
function parseQrPayload(rawPayload) {
  if (!rawPayload) return {};

  if (typeof rawPayload === 'object') {
    return {
      tokenId: rawPayload.tokenId != null ? String(rawPayload.tokenId).trim() : null,
      cid: cleanCid(rawPayload.cid || rawPayload.ipfsCID),
      hash: rawPayload.hash || rawPayload.sha256 || rawPayload.fileHash || null,
      certificateId: rawPayload.certificateId || rawPayload.certId || null,
    };
  }

  const text = String(rawPayload).trim();
  if (!text) return {};

  // 1. JSON string
  if (text.startsWith('{')) {
    try {
      return parseQrPayload(JSON.parse(text));
    } catch {
      // Fall through
    }
  }

  // 2. Verification URL
  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const pathMatch = url.pathname.match(/\/verify\/(\d+)/i);
      return {
        tokenId:
          url.searchParams.get('tokenId') ||
          url.searchParams.get('token') ||
          (pathMatch ? pathMatch[1] : null),
        cid: cleanCid(url.searchParams.get('cid') || url.searchParams.get('ipfsCID')),
        hash: url.searchParams.get('hash') || null,
        certificateId:
          url.searchParams.get('certId') || url.searchParams.get('certificateId') || null,
      };
    } catch {
      // Fall through
    }
  }

  // 3. Phase I multi-line text QR format
  if (
    text.includes('CertVerify') ||
    text.includes('IPFS CID:') ||
    text.includes('PDF SHA-256:')
  ) {
    const extract = (label) => {
      const match = text.match(new RegExp(`${label}:\\s*([^\\n\\r]+)`, 'i'));
      const val = match ? match[1].trim() : null;
      if (!val || /not available|not uploaded/i.test(val)) return null;
      return val;
    };
    return {
      tokenId: extract('Token ID'),
      certificateId: extract('Certificate ID'),
      hash: extract('PDF SHA-256'),
      cid: cleanCid(extract('IPFS CID')),
    };
  }

  return {};
}

module.exports = { parseQrPayload };