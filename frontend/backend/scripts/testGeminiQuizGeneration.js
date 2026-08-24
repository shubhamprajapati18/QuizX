'use strict';

const geminiService = require('../services/geminiService');
const geminiPrompts = require('../config/geminiPrompts');
const cleanupExpiredQuizzes = require('../utils/cleanupExpiredQuizzes');

async function runTests() {
  console.log('====================================================');
  console.log('  Testing Gemini AI Quiz Backend & Normalization   ');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      passed++;
      console.log(`[PASS] ${message}`);
    } else {
      failed++;
      console.error(`[FAIL] ${message}`);
    }
  }

  // ── Test 1: Prompt Builder Formatting ──────────────────────────────────────
  try {
    const prompt = geminiPrompts.buildGenerationPrompt({
      topic: 'Data Structures',
      difficulty: 'hard',
      numQuestions: 5,
      questionTypes: ['mcq', 'true_false'],
      sourceMaterial: 'Trees and Graphs material'
    });

    assert(prompt.includes('Data Structures'), 'Generation prompt contains topic');
    assert(prompt.includes('hard'), 'Generation prompt contains difficulty');
    assert(prompt.includes('Trees and Graphs material'), 'Generation prompt contains source material');
  } catch (err) {
    assert(false, `Prompt Builder failed: ${err.message}`);
  }

  // ── Test 2: File Normalization Prompt Formatting ───────────────────────────
  try {
    const normPrompt = geminiPrompts.buildFileNormalizationPrompt({
      rawText: 'Q1: What is a Stack? A) FIFO B) LIFO. Answer: B',
      filename: 'test_paper.pdf'
    });

    assert(normPrompt.includes('test_paper.pdf'), 'Normalization prompt contains filename');
    assert(normPrompt.includes('is_flagged'), 'Normalization prompt specifies confidence flagging contract');
  } catch (err) {
    assert(false, `File Normalization Prompt failed: ${err.message}`);
  }

  // ── Test 3: Schema Validation & Normalization Function ─────────────────────
  try {
    const rawAiOutput = [
      {
        question_text: 'What is 2 + 2?',
        question_type: 'mcq',
        options: [{ id: 'opt_1', text: '4' }, { id: 'opt_2', text: '5' }],
        correct_answer: 'opt_1',
        explanation: '2 + 2 = 4',
        difficulty: 'easy',
        marks: 2
      },
      {
        question_text: 'Is Java an object-oriented language?',
        question_type: 'true_false',
        options: [],
        correct_answer: 'opt_1',
        explanation: 'Java is OOP',
        difficulty: 'easy',
        marks: 1
      },
      {
        question_text: 'Explain HTTP protocol',
        question_type: 'short_answer',
        options: [{ text: 'Should be cleared' }],
        correct_answer: 'Hypertext Transfer Protocol',
        explanation: 'Stateless protocol',
        difficulty: 'medium',
        marks: 3,
        is_flagged: true,
        confidence_score: 0.6,
        flag_reason: 'Answer key formatting uncertain'
      }
    ];

    const normalized = geminiService.validateAndNormalizeQuestions(rawAiOutput);

    assert(normalized.length === 3, 'Correctly normalized 3 questions');
    assert(normalized[0].options.length === 2, 'MCQ options preserved');
    assert(normalized[1].options.length === 2, 'True/False options forced to 2 options (True/False)');
    assert(normalized[2].options.length === 0, 'Short Answer options forced to empty array');
    assert(normalized[2].is_flagged === true, 'Low confidence flag preserved on Question #3');
    assert(normalized[2].confidence_score === 0.6, 'Confidence score 0.6 parsed correctly');
  } catch (err) {
    assert(false, `Schema Validation failed: ${err.message}`);
  }

  // ── Test 4: Automated 10-Day Retention Worker Execution ────────────────────
  try {
    const cleanupResult = await cleanupExpiredQuizzes();
    assert(cleanupResult.success === true, 'Automated 10-day retention cleanup worker executed successfully');
  } catch (err) {
    assert(false, `10-day Retention worker failed: ${err.message}`);
  }

  console.log('\n----------------------------------------------------');
  console.log(`Test Summary: ${passed} Passed, ${failed} Failed`);
  console.log('----------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
