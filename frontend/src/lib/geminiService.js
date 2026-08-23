// ============================================================
// QuizX – Gemini AI Service (Browser-side ES Module)
// Mirrors backend/services/geminiService.js + geminiPrompts.js
// ============================================================
import { GoogleGenAI } from '@google/genai';

// ─── Prompt Builders ──────────────────────────────────────────

const QUESTION_SCHEMA_DESCRIPTION = `
Return ONLY a valid JSON object matching this structure:
{
  "questions": [
    {
      "question_text": "String - clear, concise question statement",
      "question_type": "mcq" | "true_false" | "short_answer",
      "options": [
        { "id": "opt_1", "text": "Option text A" },
        { "id": "opt_2", "text": "Option text B" },
        { "id": "opt_3", "text": "Option text C" },
        { "id": "opt_4", "text": "Option text D" }
      ],
      "correct_answer": "String - option ID ('opt_1') for mcq/true_false, or exact text for short_answer",
      "explanation": "String - brief educational explanation of why the correct answer is right",
      "difficulty": "easy" | "medium" | "hard",
      "marks": 1
    }
  ]
}

Rules for Question Types:
1. "mcq": Exactly 4 options with IDs ("opt_1", "opt_2", "opt_3", "opt_4"). correct_answer MUST match one option ID.
2. "true_false": Exactly 2 options: [{ "id": "opt_1", "text": "True" }, { "id": "opt_2", "text": "False" }]. correct_answer MUST be "opt_1" or "opt_2".
3. "short_answer": options array MUST be empty []. correct_answer MUST be the correct textual answer.
`;

function buildGenerationPrompt({ topic, difficulty = 'medium', numQuestions = 5, questionTypes = ['mcq'], sourceMaterial = '' }) {
  const typesStr = Array.isArray(questionTypes) && questionTypes.length > 0
    ? questionTypes.join(', ')
    : 'mcq';

  let prompt = `You are an expert academic assessment generator for higher education and high school curricula.
Create a high-quality quiz with exactly ${numQuestions} questions.

Generation Parameters:
- Topic / Subject: ${topic || 'General Knowledge'}
- Target Difficulty: ${difficulty}
- Allowed Question Types: ${typesStr}
- Total Questions Count: ${numQuestions}
`;

  if (sourceMaterial && sourceMaterial.trim().length > 0) {
    prompt += `
Source Reference Material:
---
${sourceMaterial.substring(0, 10000)}
---
Generate questions based on and relevant to the source reference material above.
`;
  }

  prompt += `
Requirements:
1. Ensure all questions are academically sound, unambiguous, and formatted clearly.
2. For multiple choice questions, provide 1 correct answer and 3 plausible distractors.
3. Output MUST adhere strictly to the JSON schema format without markdown wrapper code blocks or conversational text.

${QUESTION_SCHEMA_DESCRIPTION}`;

  return prompt;
}

// ─── JSON Cleaning ────────────────────────────────────────────

function cleanJsonString(str) {
  if (!str) return '';
  let cleaned = str.trim();
  if (cleaned.startsWith('```json')) cleaned = cleaned.substring(7);
  else if (cleaned.startsWith('```')) cleaned = cleaned.substring(3);
  if (cleaned.endsWith('```')) cleaned = cleaned.substring(0, cleaned.length - 3);
  return cleaned.trim();
}

// ─── Schema Validation ────────────────────────────────────────

function validateAndNormalizeQuestions(rawQuestions) {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new Error('Gemini API returned empty or non-array questions structure.');
  }

  return rawQuestions.map((q, idx) => {
    const qType = ['mcq', 'true_false', 'short_answer'].includes(q.question_type)
      ? q.question_type
      : 'mcq';

    let options = Array.isArray(q.options) ? q.options : [];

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
    } else {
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

    const isFlagged = Boolean(
      q.is_flagged ||
      confidenceScore < 0.8 ||
      !q.question_text ||
      (qType === 'mcq' && options.length < 2)
    );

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

// ─── Gemini API Call with Retry ───────────────────────────────

async function callGeminiWithRetry(prompt, maxRetries = 2) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'your_gemini_api_key_here') {
    throw new Error('GEMINI_API_KEY is not configured. Please add VITE_GEMINI_API_KEY to your .env file.');
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.3
        }
      });

      const text = response.text;
      if (!text || text.trim() === '') throw new Error('Gemini API returned an empty response.');

      const cleaned = cleanJsonString(text);
      const parsed = JSON.parse(cleaned);
      const rawQuestions = parsed.questions || parsed;
      return validateAndNormalizeQuestions(rawQuestions);
    } catch (err) {
      lastError = err;
      if (attempt <= maxRetries) {
        await new Promise(r => setTimeout(r, 1000 * attempt));
      }
    }
  }

  throw new Error(`Gemini quiz generation failed: ${lastError?.message || 'Unknown error'}`);
}

// ─── Public API ───────────────────────────────────────────────

/**
 * Generate quiz questions from educator parameters via Gemini API.
 * Called directly from the browser — no Express server needed.
 */
export async function generateQuizQuestions({
  topic,
  difficulty = 'medium',
  numQuestions = 5,
  questionTypes = ['mcq'],
  sourceMaterial = ''
}) {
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
  return await callGeminiWithRetry(prompt, 2);
}
