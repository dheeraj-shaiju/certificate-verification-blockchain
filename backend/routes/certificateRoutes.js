const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const router = express.Router();
const {
  issueCertificate,
  verifyQrCertificate,
  verifyPdfCertificate,
  revokeCertificate,
} = require('../controllers/certificateController');

const uploadsDir = path.resolve(__dirname, '../uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const pdfFileFilter = (_req, file, cb) => {
  if (
    file.mimetype === 'application/pdf' ||
    file.originalname.toLowerCase().endsWith('.pdf')
  ) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed.'));
  }
};

const issueUpload = multer({
  dest: uploadsDir,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: pdfFileFilter,
});

const verifyUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: pdfFileFilter,
});

router.post('/issue', issueUpload.single('certificatePDF'), issueCertificate);
router.post('/verify-qr', verifyQrCertificate);
router.post('/verify-pdf', verifyUpload.single('certificatePDF'), verifyPdfCertificate);
router.post('/revoke', revokeCertificate);

module.exports = router;