'use strict';

/**
 * BaseParser — Abstract base class for all document parsers.
 *
 * Contract
 * --------
 * Every format-specific parser MUST extend this class and implement `parse()`.
 *
 * ParseResult schema (returned by every parser):
 * {
 *   // Extracted document metadata
 *   metadata: {
 *     title:        string | null,
 *     author:       string | null,
 *     creationDate: string | null,   // ISO-8601 or raw string from doc
 *     modifiedDate: string | null,
 *     producer:     string | null,   // PDF: producer app; DOCX: lastModifiedBy
 *     pageCount:    number | null,
 *     wordCount:    number | null,
 *     fileSize:     number,          // bytes
 *     mimeType:     string,
 *   },
 *
 *   // Structured content (preserves reading order)
 *   structure: Array<ContentBlock>,
 *
 *   // Flat plain-text rendition derived from structure (used by quiz parser)
 *   rawText: string,
 *
 *   // Non-fatal warnings about the document
 *   warnings: Array<{ code: string, message: string, detail?: any }>,
 *
 *   // Parse performance stats
 *   stats: {
 *     parseTimeMs:   number,
 *     pagesProcessed: number,
 *   },
 * }
 *
 * ContentBlock schema:
 * {
 *   type:    'heading' | 'paragraph' | 'table' | 'list' | 'image' | 'footnote' | 'header' | 'footer' | 'page_break',
 *   // type-specific fields:
 *   level:   number,          // headings: 1–6
 *   text:    string,          // headings, paragraphs, list items, footnotes, header/footer
 *   rows:    string[][],      // tables: [ [cell, cell, ...], ... ]
 *   items:   ListItem[],      // lists: [ { text, level, ordered, index } ]
 *   src:     string,          // images: base64 data-URI or placeholder tag
 *   page:    number,          // 1-based page number where this block appeared (PDF)
 * }
 *
 * Warning codes:
 *   PASSWORD_PROTECTED  — file is encrypted; cannot be parsed without password
 *   CORRUPT_FILE        — file structure is damaged / unreadable
 *   REQUIRES_OCR        — file appears to be image-only (scanned); text extraction skipped
 *   MULTI_COLUMN        — detected multi-column layout; reading order may be imperfect
 *   PARSE_TIMEOUT       — parse exceeded allowed duration; result may be partial
 *   UNSUPPORTED_FORMAT  — file type is known but not parsable by this handler
 *   PARTIAL_CONTENT     — some pages/sections could not be read and were skipped
 *   ENCODING_ISSUE      — mixed/unknown encoding detected; some text may be garbled
 *
 * Fatal errors (thrown as Error instances with .code property set to one of the above):
 *   Parsers THROW for PASSWORD_PROTECTED, CORRUPT_FILE, and UNSUPPORTED_FORMAT
 *   because those states mean no useful output can be returned at all.
 *   All other issues are surfaced as warnings so partial results can still be used.
 */
class BaseParser {
  /**
   * @param {string} mimeType - The MIME type this parser handles (for logging)
   */
  constructor(mimeType) {
    if (new.target === BaseParser) {
      throw new TypeError('BaseParser is abstract and cannot be instantiated directly.');
    }
    this.mimeType = mimeType;
  }

  /**
   * Parse a document buffer and return a structured ParseResult.
   *
   * @param {Buffer} buffer - Raw file bytes
   * @param {ParseOptions} [options]
   * @param {number}  [options.pageBatchSize]   - Pages to process per batch (PDF)
   * @param {number}  [options.timeoutMs]       - Max parse duration in milliseconds
   * @param {boolean} [options.extractImages]   - Whether to extract embedded images
   * @param {object}  [options.logger]          - Child logger instance (from logger.js)
   * @returns {Promise<ParseResult>}
   * @throws {Error} with .code for fatal parse errors
   */
  // eslint-disable-next-line no-unused-vars
  async parse(buffer, options = {}) {
    throw new Error(`${this.constructor.name} must implement parse(buffer, options).`);
  }

  // ─── Shared Utilities ──────────────────────────────────────────────────────

  /**
   * Creates a typed fatal error that controllers can catch and map to HTTP responses.
   * @param {string} code - One of the warning/error codes above
   * @param {string} message
   * @param {any} [detail]
   * @returns {Error}
   */
  static makeError(code, message, detail) {
    const err = new Error(message);
    err.code = code;
    if (detail !== undefined) err.detail = detail;
    return err;
  }

  /**
   * Creates a warning object.
   * @param {string} code
   * @param {string} message
   * @param {any} [detail]
   * @returns {{ code: string, message: string, detail?: any }}
   */
  static makeWarning(code, message, detail) {
    const w = { code, message };
    if (detail !== undefined) w.detail = detail;
    return w;
  }

  /**
   * Wraps a promise with a timeout. Rejects with PARSE_TIMEOUT error on expiry.
   * @param {Promise<any>} promise
   * @param {number} ms
   * @returns {Promise<any>}
   */
  static withTimeout(promise, ms) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(BaseParser.makeError(
          'PARSE_TIMEOUT',
          `Parse exceeded the allowed timeout of ${ms}ms.`
        ));
      }, ms);

      promise
        .then((result) => { clearTimeout(timer); resolve(result); })
        .catch((err)   => { clearTimeout(timer); reject(err); });
    });
  }

  /**
   * Counts words in a string.
   * @param {string} text
   * @returns {number}
   */
  static countWords(text) {
    if (!text || typeof text !== 'string') return 0;
    return text.trim().split(/\s+/).filter(Boolean).length;
  }

  /**
   * Builds a blank ParseResult skeleton that parsers fill in.
   * @param {string} mimeType
   * @param {number} fileSize
   * @returns {ParseResult}
   */
  static emptyResult(mimeType, fileSize) {
    return {
      metadata:  { title: null, author: null, creationDate: null, modifiedDate: null, producer: null, pageCount: null, wordCount: null, fileSize, mimeType },
      structure: [],
      rawText:   '',
      warnings:  [],
      stats:     { parseTimeMs: 0, pagesProcessed: 0 },
    };
  }
}

module.exports = BaseParser;
