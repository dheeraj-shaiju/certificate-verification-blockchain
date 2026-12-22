const {
  getCertificateOnChain,
  verifyCidOnChain,
  findTokenIdByCidOnChain,
} = require('./blockchainService');
const store = require('./certificateStore');
const { fetchIpfsSha256 } = require('./ipfsService');
const { findTamperedMatch } = require('./pdfAnalyzer');
const { sha256Buffer, formatCertificateMetadata } = require('../utils/hashUtils');
const { parseQrPayload } = require('../utils/qrParser');

async function resolveExpectedPdfHash(onChain, record) {
  const ipfsHash = await fetchIpfsSha256(onChain.cid);
  if (ipfsHash) return ipfsHash;
  if (record && record.ipfsCID === onChain.cid) {
    return record.sha256Fingerprint || null;
  }
  return null;
}

async function verifyQrPayload(rawPayload) {
  const parsed = parseQrPayload(rawPayload);

  if (!parsed.tokenId && !parsed.cid && !parsed.hash && !parsed.certificateId) {
    return {
      httpStatus: 400,
      body: {
        status: 'INVALID_QR',
        valid: false,
        message: 'Unrecognized QR code. Please scan an official CertVerify QR code.',
      },
    };
  }

  let resolvedTokenId = parsed.tokenId;
  let indexed =
    (resolvedTokenId && store.findByTokenId(resolvedTokenId)) ||
    (parsed.cid && store.findByCid(parsed.cid)) ||
    (parsed.hash && store.findBySha256(parsed.hash)) ||
    (parsed.certificateId && store.findByCertificateId(parsed.certificateId)) ||
    null;

  if (!resolvedTokenId && indexed?.tokenId) {
    resolvedTokenId = indexed.tokenId;
  }
  if (!resolvedTokenId && parsed.cid) {
    resolvedTokenId = await findTokenIdByCidOnChain(parsed.cid);
  }

  if (!resolvedTokenId) {
    return {
      httpStatus: 200,
      body: {
        status: 'NOT_FOUND',
        valid: false,
        message: 'No blockchain certificate matches this QR code.',
      },
    };
  }

  const onChain = await getCertificateOnChain(resolvedTokenId);
  if (!onChain) {
    return {
      httpStatus: 200,
      body: {
        status: 'NOT_FOUND',
        valid: false,
        message: 'This certificate was not found on the Ethereum Sepolia blockchain.',
      },
    };
  }

  indexed = indexed || store.findByTokenId(resolvedTokenId);

  let cidMatches = true;
  if (parsed.cid) {
    const onChainCheck = await verifyCidOnChain(resolvedTokenId, parsed.cid);
    cidMatches = onChain.revoked ? onChain.cid === parsed.cid : onChainCheck;
  }

  let hashMatches = true;
  if (parsed.hash) {
    const expectedHash = await resolveExpectedPdfHash(onChain, indexed);
    if (expectedHash) {
      hashMatches = expectedHash.toLowerCase() === parsed.hash.toLowerCase();
    }
  }

  let status = 'VALID';
  let message = 'Certificate is authentic and active on the Ethereum Sepolia blockchain.';

  if (!cidMatches || !hashMatches) {
    status = 'TAMPERED';
    message = 'Warning: QR code data does not match the immutable blockchain record.';
  } else if (onChain.revoked) {
    status = 'REVOKED';
    message = 'This certificate has been revoked by the issuing institution.';
  }

  return {
    httpStatus: 200,
    body: {
      status,
      valid: status === 'VALID',
      revoked: onChain.revoked,
      tampered: status === 'TAMPERED',
      blockchain: onChain,
      certificate: formatCertificateMetadata(indexed),
      message,
    },
  };
}

async function verifyPdfBuffer(pdfBuffer) {
  const uploadedSha256 = sha256Buffer(pdfBuffer);
  const exactMatch = store.findBySha256(uploadedSha256);

  if (!exactMatch?.tokenId) {
    const tamperedMatch = await findTamperedMatch(pdfBuffer, store.getAllRecords());

    if (tamperedMatch?.record?.tokenId) {
      const candidate = tamperedMatch.record;
      const onChain = await getCertificateOnChain(candidate.tokenId);

      if (onChain) {
        const onChainPdfSha256 = await resolveExpectedPdfHash(onChain, candidate);
        return {
          httpStatus: 200,
          body: {
            status: 'TAMPERED',
            valid: false,
            revoked: onChain.revoked,
            tampered: true,
            tamperReason: tamperedMatch.reason,
            uploadedSha256,
            onChainPdfSha256,
            blockchain: onChain,
            certificate: formatCertificateMetadata(candidate),
            message:
              'Tampered PDF detected: this file has been modified and does not match the original certificate anchored on Ethereum Sepolia.',
          },
        };
      }
    }

    return {
      httpStatus: 200,
      body: {
        status: 'NOT_FOUND',
        valid: false,
        tampered: false,
        uploadedSha256,
        message: 'No matching certificate was found on the Ethereum Sepolia blockchain.',
      },
    };
  }

  const onChain = await getCertificateOnChain(exactMatch.tokenId);
  if (!onChain) {
    return {
      httpStatus: 200,
      body: {
        status: 'NOT_FOUND',
        valid: false,
        tampered: false,
        uploadedSha256,
        message: 'No matching certificate record exists on the Ethereum Sepolia blockchain.',
      },
    };
  }

  const onChainPdfSha256 = await resolveExpectedPdfHash(onChain, exactMatch);
  if (!onChainPdfSha256) {
    return {
      httpStatus: 502,
      body: {
        status: 'ERROR',
        valid: false,
        uploadedSha256,
        blockchain: onChain,
        message: 'Could not download the anchored PDF from IPFS to complete verification.',
      },
    };
  }

  const hashMatches = uploadedSha256.toLowerCase() === onChainPdfSha256.toLowerCase();

  let status = 'VALID';
  let message =
    'Authentic PDF: cryptographic fingerprint matches the immutable record on Ethereum Sepolia.';

  if (!hashMatches) {
    status = 'TAMPERED';
    message =
      'Tampered PDF detected: this file does not match the original certificate anchored on Ethereum Sepolia.';
  } else if (onChain.revoked) {
    status = 'REVOKED';
    message =
      'PDF matches the original file, but this certificate has been revoked on-chain.';
  }

  return {
    httpStatus: 200,
    body: {
      status,
      valid: status === 'VALID',
      revoked: onChain.revoked,
      tampered: !hashMatches,
      uploadedSha256,
      onChainPdfSha256,
      blockchain: onChain,
      certificate: formatCertificateMetadata(exactMatch),
      message,
    },
  };
}

module.exports = {
  verifyQrPayload,
  verifyPdfBuffer,
};