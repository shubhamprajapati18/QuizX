'use strict';

const crypto = require('crypto');
const { extractTextFromBuffer, parseQuestionsFromText } = require('../utils/documentParser');
const geminiService = require('../services/geminiService');
const logger = require('../utils/logger');

/**
 * Maps parser error codes to HTTP status codes and user-facing messages.
 */
const PARSER_ERROR_MAP = {
  PASSWORD_PROTECTED: {
    status:  422,
    message: 'This document is password-protected. Please remove the password and re-upload.',
  },
  CORRUPT_FILE: {
    status:  422,
    message: 'The document file appears to be corrupted or is not a valid PDF/DOCX. Please verify the file.',
  },
  UNSUPPORTED_FORMAT: {
    status:  415,
    message: 'This file format is not supported. Supported formats: PDF (.pdf), Word (.docx).',
  },
  PARSE_TIMEOUT: {
    status:  422,
    message: 'The document took too long to parse. Try splitting it into smaller files.',
  },
};

exports.parseDocumentFile = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No document file uploaded.' });
  }

  const { buffer, originalname, mimetype } = req.file;

  // ── Session & logging setup ────────────────────────────────────────────────
  const docHash       = crypto.createHash('sha256').update(buffer).digest('hex');
  const importSessionId = `doc_imp_${Date.now()}_${docHash.substring(0, 10)}`;
  const log           = logger.child({ importSessionId, filename: originalname, mimetype });

  log.info('Document import: started', { fileSize: buffer.length, docHash: docHash.substring(0, 12) });

  // ── Parse ──────────────────────────────────────────────────────────────────
  let parseResult;
  try {
    parseResult = await extractTextFromBuffer(buffer, mimetype, {
      sessionId: importSessionId,
    });
  } catch (err) {
    const mapped = PARSER_ERROR_MAP[err.code];
    if (mapped) {
      log.warn('Document import: parse rejected', { code: err.code, message: err.message });
      return res.status(mapped.status).json({
        success:    false,
        code:       err.code,
        message:    mapped.message,
        detail:     err.detail   || undefined,
        suggestion: err.suggestion || undefined,
      });
    }
    // Unknown / unexpected error
    log.error('Document import: unexpected parse error', { error: err.message, stack: err.stack });
    return res.status(500).json({
      success: false,
      message: 'An unexpected error occurred while parsing the document.',
      error:   err.message,
    });
  }

  const { rawText, warnings, metadata, stats } = parseResult;

  // ── OCR flag — return early with a clear instruction ────────────────────────
  const ocrWarning = warnings.find(w => w.code === 'REQUIRES_OCR');
  if (ocrWarning) {
    log.warn('Document import: OCR required', { pages: metadata.pageCount });
    return res.status(422).json({
      success:  false,
      code:     'REQUIRES_OCR',
      message:  ocrWarning.message,
      metadata: { pageCount: metadata.pageCount },
    });
  }

  // ── Empty text guard ─────────────────────────────────────────────────────────
  if (!rawText || rawText.trim().length < 10) {
    log.warn('Document import: extracted text too short or empty', { textLength: rawText?.length ?? 0 });
    return res.status(422).json({
      success:          false,
      message:          'Could not extract any readable text from this document. Verify the file is not image-only or empty.',
      rawTextPreview:   rawText?.substring(0, 200) || '',
      warnings,
    });
  }

  // ── Question extraction & Gemini AI Normalization ──────────────────────────
  log.info('Document import: extracting & normalizing questions from text', { textLength: rawText.length });

  let extractedQuestions = [];
  let isAiParsed = false;
  let flaggedCount = 0;

  try {
    const aiResult = await geminiService.normalizeDocumentText(rawText, originalname);
    if (aiResult.questions && aiResult.questions.length > 0) {
      extractedQuestions = aiResult.questions;
      flaggedCount = aiResult.flaggedCount;
      isAiParsed = true;
      log.info(`Document import: Gemini AI extracted & paired ${extractedQuestions.length} questions (${flaggedCount} flagged).`);
    }
  } catch (aiErr) {
    log.warn('Document import: Gemini AI normalization failed or unconfigured, falling back to regex parser:', { error: aiErr.message });
  }

  // Fallback to regex parser if Gemini was not available or returned no questions
  if (extractedQuestions.length === 0) {
    extractedQuestions = parseQuestionsFromText(rawText);
    log.info(`Document import: Regex parser fallback extracted ${extractedQuestions.length} questions.`);
  }

  if (extractedQuestions.length === 0) {
    log.warn('Document import: no questions found in document text', { textLength: rawText.length });
    return res.status(422).json({
      success:        false,
      message:        'Could not extract questions automatically from this file. Please verify the file format or create questions manually.',
      rawTextPreview: rawText.substring(0, 300),
      warnings,
    });
  }

  // ── Tag questions with provenance & confidence metadata ──────────────────
  const taggedQuestions = extractedQuestions.map((q, idx) => {
    const isFlagged = Boolean(q.is_flagged || (q.confidence_score !== undefined && q.confidence_score < 0.8));
    if (isFlagged) {
      log.warn(`Low-confidence parse flagged on Question #${idx + 1}:`, {
        importSessionId,
        questionText: q.question_text?.substring(0, 60),
        confidenceScore: q.confidence_score,
        flagReason: q.flag_reason || 'Uncertain answer pairing or option formatting'
      });
    }

    return {
      ...q,
      source_metadata: {
        import_session_id: importSessionId,
        doc_name:          originalname,
        doc_hash:          docHash,
        parsed_at:         new Date().toISOString(),
        question_index:    idx + 1,
        is_ai_parsed:      isAiParsed,
        confidence_score:  q.confidence_score ?? 0.95,
        is_flagged:        isFlagged,
        flag_reason:       q.flag_reason || ''
      },
    };
  });

  log.info('Document import: completed successfully', {
    extractedCount: taggedQuestions.length,
    flaggedCount,
    isAiParsed,
    parseTimeMs:    stats.parseTimeMs,
    warnings:       warnings.map(w => w.code),
  });

  return res.status(200).json({
    success:        true,
    importSessionId,
    docHash,
    filename:       originalname,
    extractedCount: taggedQuestions.length,
    flaggedCount,
    isAiParsed,
    questions:      taggedQuestions,
    metadata,
    warnings,
    stats,
  });
};

