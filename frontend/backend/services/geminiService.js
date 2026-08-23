'use strict';

const { GoogleGenAI } = require('@google/genai');
const { buildGenerationPrompt, buildFileNormalizationPrompt } = require('../config/geminiPrompts');
const logger = require('../utils/logger');

// Initialize Gemini Client safely
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'your_gemini_api_key_here') {
    return null;
  }
  try {
    return new GoogleGenAI({ apiKey: apiKey.trim() });
  } catch (err) {
    logger.error('Failed to initialize GoogleGenAI client:', err);
    return null;
  }
}

/**
 * Clean JSON output by removing markdown code block syntax if present
 */
function cleanJsonString(str) {
  if (!str) return '';
  let cleaned = str.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.substring(7);
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.substring(3);
  }
  if (cleaned.endsWith('```')) {
    cleaned = cleaned.substring(0, cleaned.length - 3);
  }
  return cleaned.trim();
}

/**
 * Validate and normalize question objects against QuizX schema
 */
function validateAndNormalizeQuestions(rawQuestions) {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new Error('Gemini API returned empty or non-array questions structure.');
  }

  return rawQuestions.map((q, idx) => {
    const qType = ['mcq', 'true_false', 'short_answer'].includes(q.question_type)
      ? q.question_type
      : 'mcq';

    let options = Array.isArray(q.options) ? q.options : [];

    // Ensure MCQ has valid option IDs
    if (qType === 'mcq') {
      if (options.length === 0) {
        options = [
          { id: 'opt_1', text: 'Option A' },
          { id: 'opt_2', text: 'Option B' },
          { id: 'opt_3', text: 'Option C' },
          { id: 'opt_4', text: 'Option D' }
        ];
      } else {
        options = options.map((opt, optIdx) => ({
          id: opt.id || `opt_${optIdx + 1}`,
          text: opt.text ? String(opt.text).trim() : `Option ${String.fromCharCode(65 + optIdx)}`
        }));
      }
    } else if (qType === 'true_false') {
      options = [
        { id: 'opt_1', text: 'True' },
        { id: 'opt_2', text: 'False' }
      ];
    } else if (qType === 'short_answer') {
      options = [];
    }

    let correctAnswer = q.correct_answer ? String(q.correct_answer).trim() : 'opt_1';
    if (qType === 'mcq' && !options.some(o => o.id === correctAnswer)) {
      correctAnswer = options[0] ? options[0].id : 'opt_1';
    } else if (qType === 'true_false' && !['opt_1', 'opt_2'].includes(correctAnswer)) {
      correctAnswer = 'opt_1';
    }

    const confidenceScore = typeof q.confidence_score === 'number'
      ? Math.max(0, Math.min(1, q.confidence_score))
      : 0.95;

    const isFlagged = Boolean(q.is_flagged || confidenceScore < 0.8 || !q.question_text || (qType === 'mcq' && options.length < 2));

    return {
      id: `q_${Date.now()}_${idx + 1}`,
      question_text: q.question_text ? String(q.question_text).trim() : `Untitled Question #${idx + 1}`,
      question_type: qType,
      options,
      correct_answer: correctAnswer,
      explanation: q.explanation ? String(q.explanation).trim() : '',
      difficulty: ['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium',
      marks: Number(q.marks) || 1,
      is_flagged: isFlagged,
      confidence_score: confidenceScore,
      flag_reason: q.flag_reason || (isFlagged ? 'Low parsing confidence or formatting mismatch' : '')
    };
  });
}

/**
 * Call Gemini API with automated retries on malformed JSON
 */
async function callGeminiApiWithRetry(prompt, maxRetries = 2) {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the backend server. Please set GEMINI_API_KEY in your server environment.');
  }

  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      logger.info(`Calling Gemini API (Attempt ${attempt}/${maxRetries + 1})...`);

      const response = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.3,
        }
      });

      const text = response.text;
      if (!text || text.trim() === '') {
        throw new Error('Gemini API returned an empty response.');
      }

      const cleanedText = cleanJsonString(text);
      const parsed = JSON.parse(cleanedText);

      const rawQuestions = parsed.questions || parsed;
      const normalized = validateAndNormalizeQuestions(rawQuestions);

      logger.info(`Successfully parsed ${normalized.length} questions from Gemini response.`);
      return normalized;
    } catch (err) {
      lastError = err;
      logger.warn(`Gemini API call attempt ${attempt} failed: ${err.message}`);
      if (attempt <= maxRetries) {
        await new Promise(r => setTimeout(r, 1000 * attempt));
      }
    }
  }

  throw new Error(`Gemini API Quiz Generation failed: ${lastError ? lastError.message : 'Unknown error'}`);
}

/**
 * Service 1: Generate Quiz Questions from educator parameters
 */
async function generateQuizQuestions({ topic, difficulty = 'medium', numQuestions = 5, questionTypes = ['mcq'], sourceMaterial = '' }) {
  if (!topic || !topic.trim()) {
    throw new Error('Topic or Subject is required for quiz generation.');
  }

  const count = Math.max(1, Math.min(50, Number(numQuestions) || 5));
  const prompt = buildGenerationPrompt({
    topic: topic.trim(),
    difficulty,
    numQuestions: count,
    questionTypes,
    sourceMaterial
  });

  return await callGeminiApiWithRetry(prompt, 2);
}

/**
 * Service 2: Normalize Document Text & Pair Questions with Answer Key via Gemini
 */
async function normalizeDocumentText(rawText, filename = 'document') {
  if (!rawText || rawText.trim().length < 10) {
    throw new Error('Insufficient document text provided for AI normalization.');
  }

  const prompt = buildFileNormalizationPrompt({ rawText, filename });
  const questions = await callGeminiApiWithRetry(prompt, 2);

  // Log low-confidence parses for auditing
  const flagged = questions.filter(q => q.is_flagged || q.confidence_score < 0.8);
  if (flagged.length > 0) {
    logger.warn(`Document AI Normalization: ${flagged.length}/${questions.length} questions flagged with low confidence`, {
      filename,
      flaggedQuestions: flagged.map(f => ({ question: f.question_text.substring(0, 40), reason: f.flag_reason, score: f.confidence_score }))
    });
  }

  return { questions, flaggedCount: flagged.length };
}

module.exports = {
  getGeminiClient,
  generateQuizQuestions,
  normalizeDocumentText,
  validateAndNormalizeQuestions
};
