const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();
require('dotenv').config({ path: path.join(__dirname, '../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../.env') });


const authRoutes = require('./routes/authRoutes');
const quizRoutes = require('./routes/quizRoutes');
const attemptRoutes = require('./routes/attemptRoutes');
const resultRoutes = require('./routes/resultRoutes');
const importRoutes = require('./routes/importRoutes');
const aiRoutes = require('./routes/aiRoutes');
const cleanupExpiredQuizzes = require('./utils/cleanupExpiredQuizzes');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Body size limit: matches the upload limit so Express never rejects a valid multipart before Multer can.
// Controlled by MAX_UPLOAD_MB env variable (default: 50 MB).
const BODY_LIMIT = `${Math.ceil(parseFloat(process.env.MAX_UPLOAD_MB || '50') * 1.05)}mb`; // +5% headroom for multipart overhead
app.use(express.json({ limit: BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));

// Health Check
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'online',
    system: 'QuizX Multi-Faculty Platform Backend',
    timestamp: new Date().toISOString()
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/attempts', attemptRoutes);
app.use('/api/results', resultRoutes);
app.use('/api/import', importRoutes);
app.use('/api/ai', aiRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  console.error(`[ERROR] ${status} ${req.method} ${req.originalUrl} —`, err.message, err.stack ? `\n${err.stack}` : '');
  res.status(status).json({
    success: false,
    code:    err.code    || 'INTERNAL_ERROR',
    message: err.message || 'Internal Server Error',
  });
});

// 404 Route Handler
app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: 'API Route Not Found' });
});

app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`  QuizX Backend Server running on http://localhost:${PORT}`);
  console.log(`  API Base Endpoint: http://localhost:${PORT}/api`);
  console.log(`====================================================`);

  // Run automated 10-day retention cleanup on startup and schedule every 24 hours
  cleanupExpiredQuizzes();
  setInterval(cleanupExpiredQuizzes, 24 * 60 * 60 * 1000);
});

