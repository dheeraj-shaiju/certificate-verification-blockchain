const fs = require('fs');
const { pinPdfToIpfs } = require('../services/ipfsService');
const { mintOnChain, revokeOnChain } = require('../services/blockchainService');
const store = require('../services/certificateStore');
const { analyzePdfBuffer } = require('../services/pdfAnalyzer');
const { verifyQrPayload, verifyPdfBuffer } = require('../services/verificationService');
const { sha256Buffer } = require('../utils/hashUtils');

const issueCertificate = async (req, res) => {
  const filePath = req.file?.path;
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file provided.' });
    }

    const {
      studentRegNo,
      certificateId,
      studentName,
      course,
      graduationYear,
      institutionName,
      recipientAddress,
    } = req.body;

    const fileBuffer = fs.readFileSync(filePath);
    const sha256Fingerprint = sha256Buffer(fileBuffer);
    const pdfProfile = await analyzePdfBuffer(fileBuffer);

    const ipfsCID = await pinPdfToIpfs(filePath, req.file.originalname);
    const mintResult = await mintOnChain(ipfsCID, recipientAddress);

    store.saveRecord({
      tokenId: mintResult.tokenId,
      certificateId: certificateId || null,
      studentName: studentName || null,
      studentRegNo: studentRegNo || null,
      extractedRegNo: pdfProfile.extractedRegNo,
      course: course || null,
      graduationYear: graduationYear ? Number(graduationYear) : null,
      institutionName: institutionName || null,
      fileName: req.file.originalname,
      sha256Fingerprint,
      textTokens: pdfProfile.textTokens,
      chunkFingerprints: pdfProfile.chunkFingerprints,
      ipfsCID,
      transactionHash: mintResult.transactionHash,
      contractAddress: mintResult.contractAddress,
      issuedAt: mintResult.issuedAt,
    });

    return res.json({
      message: 'Certificate pinned to IPFS and minted on Ethereum Sepolia!',
      sha256Fingerprint,
      ipfsCID,
      tokenId: mintResult.tokenId,
      transactionHash: mintResult.transactionHash,
      contractAddress: mintResult.contractAddress,
      issuedAt: mintResult.issuedAt,
    });
  } catch (error) {
    console.error('Issuance Error:', error);
    return res.status(500).json({
      error: error.shortMessage || error.message || 'Failed to process certificate.',
    });
  } finally {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
};

const verifyQrCertificate = async (req, res) => {
  try {
    const raw = req.body?.payload !== undefined ? req.body.payload : req.body;
    const { httpStatus, body } = await verifyQrPayload(raw);
    return res.status(httpStatus).json(body);
  } catch (error) {
    console.error('QR Verification Error:', error);
    return res.status(500).json({
      status: 'ERROR',
      valid: false,
      message: error.shortMessage || error.message || 'Failed to verify QR code on blockchain.',
    });
  }
};

const verifyPdfCertificate = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        status: 'ERROR',
        valid: false,
        message: 'No PDF file uploaded.',
      });
    }

    const { httpStatus, body } = await verifyPdfBuffer(req.file.buffer);
    return res.status(httpStatus).json(body);
  } catch (error) {
    console.error('PDF Verification Error:', error);
    return res.status(500).json({
      status: 'ERROR',
      valid: false,
      message: error.shortMessage || error.message || 'Failed to verify PDF on blockchain.',
    });
  }
};

const revokeCertificate = async (req, res) => {
  try {
    const { tokenId } = req.body;
    if (!tokenId) {
      return res.status(400).json({ error: 'tokenId is required.' });
    }
    const result = await revokeOnChain(tokenId);
    return res.json({
      message: `Certificate #${tokenId} revoked on Sepolia.`,
      ...result,
    });
  } catch (error) {
    console.error('Revocation Error:', error);
    return res.status(500).json({
      error: error.shortMessage || error.message || 'Failed to revoke certificate.',
    });
  }
};

module.exports = {
  issueCertificate,
  verifyQrCertificate,
  verifyPdfCertificate,
  revokeCertificate,
};