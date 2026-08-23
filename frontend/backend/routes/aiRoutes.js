'use strict';

const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const authMiddleware = require('../middleware/auth');

// Protected for Faculty authentication
router.use(authMiddleware);

// POST /api/ai/generate-quiz
router.post('/generate-quiz', aiController.generateQuiz);

module.exports = router;
