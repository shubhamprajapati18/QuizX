'use strict';

const geminiService = require('../services/geminiService');
const logger = require('../utils/logger');

/**
 * Controller: Generate Quiz Questions via Gemini AI
 */
exports.generateQuiz = async (req, res, next) => {
  try {
    const {
      topic,
      difficulty = 'medium',
      num_questions = 5,
      numQuestions = 5,
      question_types = ['mcq'],
      questionTypes = ['mcq'],
      source_material = '',
      sourceMaterial = ''
    } = req.body;

    const selectedTopic = topic || req.body.subject || '';
    if (!selectedTopic || !selectedTopic.trim()) {
      return res.status(400).json({
        success: false,
        code: 'MISSING_TOPIC',
        message: 'Topic or subject parameter is required for AI quiz generation.'
      });
    }

    const count = Math.max(1, Math.min(50, Number(num_questions || numQuestions) || 5));
    const types = Array.isArray(question_types) && question_types.length > 0
      ? question_types
      : (Array.isArray(questionTypes) ? questionTypes : ['mcq']);
    const material = source_material || sourceMaterial || '';

    logger.info(`AI Quiz Generation requested: topic="${selectedTopic}", count=${count}, difficulty=${difficulty}, types=${types.join(',')}`);

    const questions = await geminiService.generateQuizQuestions({
      topic: selectedTopic,
      difficulty,
      numQuestions: count,
      questionTypes: types,
      sourceMaterial: material
    });

    const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);

    return res.status(200).json({
      success: true,
      message: `Successfully generated ${questions.length} quiz questions using Gemini AI!`,
      quiz: {
        title: `${selectedTopic.trim()} Quiz`,
        description: `AI-generated quiz on ${selectedTopic.trim()} (${difficulty} difficulty).`,
        instructions: '1. Answer all questions within the allowed time.\n2. Progressive answers are saved automatically.',
        duration_minutes: Math.max(10, count * 2),
        target_department: 'ALL',
        total_marks: totalMarks,
        questions
      }
    });
  } catch (error) {
    logger.error('AI Quiz Generation Error:', error);
    return res.status(500).json({
      success: false,
      code: 'AI_GENERATION_FAILED',
      message: error.message || 'Failed to generate quiz using Gemini AI.',
      suggestion: 'Please verify your GEMINI_API_KEY environment variable or try again with a refined prompt.'
    });
  }
};
