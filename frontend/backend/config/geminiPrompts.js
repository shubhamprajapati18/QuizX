'use strict';

/**
 * Centralized Gemini API Prompts & Schema Specifications for QuizX
 */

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

/**
 * Builds prompt for interactive AI quiz generation based on educator parameters.
 */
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

/**
 * Builds prompt for normalizing raw PDF/Word document text and pairing questions with answer keys.
 */
function buildFileNormalizationPrompt({ rawText, filename = 'document' }) {
  return `You are an intelligent test-paper parser and normalization engine.
Analyze the following extracted document text from file "${filename}".

Task:
1. Extract all questions, multiple-choice options, short answer stems, and answer keys present in the raw text.
2. Pair every question with its correct answer even if the answer key is formatted separately, located at the end of the document, or in a table.
3. For questions where the answer key is missing, ambiguous, options are corrupted, or formatting is uncertain, set "is_flagged": true, "confidence_score": 0.5 (or lower), and provide a human-readable "flag_reason".
4. For clear and confident parses, set "is_flagged": false, "confidence_score": 0.95, and "flag_reason": "".

Raw Extracted Text:
---
${rawText.substring(0, 15000)}
---

JSON Output Contract:
Return ONLY a valid JSON object:
{
  "questions": [
    {
      "question_text": "Extracted question stem",
      "question_type": "mcq" | "true_false" | "short_answer",
      "options": [
        { "id": "opt_1", "text": "Option text A" },
        { "id": "opt_2", "text": "Option text B" },
        { "id": "opt_3", "text": "Option text C" },
        { "id": "opt_4", "text": "Option text D" }
      ],
      "correct_answer": "Option ID or correct text",
      "explanation": "Extracted explanation or auto-generated brief context",
      "difficulty": "easy" | "medium" | "hard",
      "marks": 1,
      "is_flagged": false,
      "confidence_score": 0.95,
      "flag_reason": ""
    }
  ]
}
`;
}

module.exports = {
  QUESTION_SCHEMA_DESCRIPTION,
  buildGenerationPrompt,
  buildFileNormalizationPrompt,
};
