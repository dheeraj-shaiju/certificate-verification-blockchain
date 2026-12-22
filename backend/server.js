require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/status', (_req, res) => {
  res.json({ message: 'Backend is running!' });
});

// Certificate routes (/api/certificates/...)
app.use('/api/certificates', require('./routes/certificateRoutes'));

// Return clean JSON for upload/Multer and unexpected errors
app.use((err, _req, res, _next) => {
  if (!err) {
    return res.status(500).json({ status: 'ERROR', valid: false, message: 'Server error.' });
  }
  const statusCode =
    err.name === 'MulterError' || err.message === 'Only PDF files are allowed.' ? 400 : 500;
  return res.status(statusCode).json({
    status: 'ERROR',
    valid: false,
    error: err.message,
    message: err.message,
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server is successfully running on http://localhost:${PORT}`);
});