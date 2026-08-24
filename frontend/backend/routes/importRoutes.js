'use strict';

const express        = require('express');
const router         = express.Router();
const multer         = require('multer');
const importController = require('../controllers/importController');
const authMiddleware = require('../middleware/auth');

// ── Configurable file size limit (env-driven, default 50 MB) ──────────────────
// Set MAX_UPLOAD_MB in your .env to override. No restart needed if using dotenv.
const MAX_UPLOAD_MB   = parseFloat(process.env.MAX_UPLOAD_MB || '50');
const MAX_UPLOAD_BYTES = Math.round(MAX_UPLOAD_MB * 1024 * 1024);

// ── Accepted MIME types — fail fast before the file hits the parser ────────────
const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  // Legacy .doc is accepted here so we can return a meaningful error instead of a Multer 415
  'application/msword',
  'application/doc',
]);

const fileFilter = (req, file, cb) => {
  if (ACCEPTED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error(
      `Unsupported file type: "${file.mimetype}". ` +
      'Only PDF (.pdf) and Word (.docx) files are accepted.'
    );
    err.code   = 'UNSUPPORTED_MIME_TYPE';
    err.status = 415;
    cb(err, false);
  }
};

const upload = multer({
  storage:    multer.memoryStorage(),
  limits:     { fileSize: MAX_UPLOAD_BYTES },
  fileFilter,
});

// ── Multer error handler ───────────────────────────────────────────────────────
function handleMulterError(err, req, res, next) {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      code:    'FILE_TOO_LARGE',
      message: `File exceeds the maximum allowed size of ${MAX_UPLOAD_MB} MB. ` +
               'Please split the document or contact your administrator to increase the limit.',
      limitMb: MAX_UPLOAD_MB,
    });
  }
  if (err.code === 'UNSUPPORTED_MIME_TYPE') {
    return res.status(415).json({
      success: false,
      code:    'UNSUPPORTED_FORMAT',
      message: err.message,
    });
  }
  // Pass unknown errors to the global error handler
  next(err);
}

router.use(authMiddleware);

router.post(
  '/upload',
  (req, res, next) => upload.single('file')(req, res, (err) => {
    if (err) return handleMulterError(err, req, res, next);
    next();
  }),
  importController.parseDocumentFile
);

module.exports = router;
