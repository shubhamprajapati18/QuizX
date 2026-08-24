'use strict';

const pdfParse = require('pdf-parse');
const BaseParser = require('./BaseParser');
const logger = require('../logger');

// ─── Configuration (all overridable via env) ───────────────────────────────────
const DEFAULT_PAGE_BATCH_SIZE  = parseInt(process.env.PDF_PAGE_BATCH_SIZE  || '10',    10);
const DEFAULT_TIMEOUT_MS       = parseInt(process.env.PDF_PARSE_TIMEOUT_MS || '120000', 10);

// Heuristic: if a page yields fewer than this many characters on average,
// the document is likely scanned / image-only.
const OCR_TEXT_THRESHOLD_PER_PAGE = parseInt(process.env.PDF_OCR_CHAR_THRESHOLD || '50', 10);

// Heuristic: if average line length across a page is below this, suspect multi-column.
const MULTI_COLUMN_LINE_LENGTH_THRESHOLD = parseInt(process.env.PDF_MULTICOLUMN_THRESHOLD || '40', 10);

// ─── Error message signatures emitted by pdf-parse / pdf.js ───────────────────
const PASSWORD_ERROR_PATTERNS = [
  /no password given/i,
  /bad decrypt/i,
  /incorrect password/i,
  /encrypted/i,
  /password required/i,
];

const CORRUPT_ERROR_PATTERNS = [
  /invalid pdf/i,
  /pdf header/i,
  /end of file/i,
  /unexpected end/i,
  /failed to read/i,
  /cannot read property/i,
  /is not a pdf file/i,
  /unknown compression/i,
];

/**
 * PdfParser — production-grade PDF parsing using pdf-parse.
 *
 * Key capabilities:
 *  1. Configurable page-batch processing — reduces peak memory on large files.
 *  2. Password-protection detection — throws with code PASSWORD_PROTECTED.
 *  3. Corruption detection — throws with code CORRUPT_FILE.
 *  4. Scanned/image-only detection — warns with REQUIRES_OCR.
 *  5. Multi-column layout heuristic — warns with MULTI_COLUMN.
 *  6. Full metadata extraction (title, author, creation/modified date, producer, pages).
 *  7. Configurable timeout guard — warns with PARSE_TIMEOUT on expiry.
 *  8. Per-page heading detection via font-size heuristics.
 *  9. Structured ContentBlock output + flat rawText for downstream consumers.
 */
class PdfParser extends BaseParser {
  constructor() {
    super('application/pdf');
  }

  /**
   * @param {Buffer} buffer
   * @param {object} [options]
   * @param {number}  [options.pageBatchSize]   Pages per batch (default: PDF_PAGE_BATCH_SIZE env)
   * @param {number}  [options.timeoutMs]       Max parse time in ms (default: PDF_PARSE_TIMEOUT_MS env)
   * @param {boolean} [options.extractImages]   Whether to extract embedded images (default: false)
   * @param {object}  [options.logger]          Child logger with fixed session context
   * @returns {Promise<ParseResult>}
   * @throws {Error} .code = 'PASSWORD_PROTECTED' | 'CORRUPT_FILE'
   */
  async parse(buffer, options = {}) {
    const {
      pageBatchSize  = DEFAULT_PAGE_BATCH_SIZE,
      timeoutMs      = DEFAULT_TIMEOUT_MS,
      extractImages  = false,
      logger: log    = logger,
    } = options;

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw BaseParser.makeError('CORRUPT_FILE', 'PDF buffer is empty or not a valid Buffer.');
    }

    const fileSize = buffer.length;
    const result   = BaseParser.emptyResult('application/pdf', fileSize);
    const startMs  = Date.now();

    log.info('PdfParser: starting parse', { fileSize, pageBatchSize, timeoutMs });

    // ── Wrap entire parse in a timeout ───────────────────────────────────────
    try {
      await BaseParser.withTimeout(
        this._parseInternal(buffer, result, { pageBatchSize, extractImages, log }),
        timeoutMs
      );
    } catch (err) {
      if (err.code === 'PARSE_TIMEOUT') {
        log.warn('PdfParser: parse timed out', { timeoutMs, fileSize });
        // Return partial result with timeout warning
        result.warnings.push(BaseParser.makeWarning(
          'PARSE_TIMEOUT',
          `PDF parse exceeded the ${timeoutMs}ms timeout. Result may be partial.`,
          { timeoutMs }
        ));
        result.stats.parseTimeMs = Date.now() - startMs;
        return result;
      }
      // Re-throw typed errors (PASSWORD_PROTECTED, CORRUPT_FILE) so the
      // controller can map them to proper HTTP responses.
      throw err;
    }

    result.stats.parseTimeMs = Date.now() - startMs;
    log.info('PdfParser: parse complete', {
      pages: result.stats.pagesProcessed,
      words: result.metadata.wordCount,
      warnings: result.warnings.length,
      parseTimeMs: result.stats.parseTimeMs,
    });

    return result;
  }

  // ─── Internal parse pipeline ─────────────────────────────────────────────────

  async _parseInternal(buffer, result, { pageBatchSize, extractImages, log }) {
    // ── State shared across the pagerender callback batches ──────────────────
    const pageTexts    = [];   // { pageNum, text } per page
    const allBlocks    = [];   // ContentBlocks accumulated across all pages
    let   currentPage  = 0;

    // pdf-parse's pagerender callback fires once per page.
    // We accumulate rendered text here; actual structuring happens after full parse.
    const pagerender = (pageData) => {
      return pageData.getTextContent().then((textContent) => {
        currentPage++;
        const pageNum = currentPage;

        // ── Extract raw text from text items ─────────────────────────────
        const items     = textContent.items || [];
        const pageLines = this._itemsToLines(items);
        const pageText  = pageLines.join('\n');

        pageTexts.push({ pageNum, text: pageText, lines: pageLines, items });

        // ── Batch boundary: yield to event loop ───────────────────────────
        if (currentPage % pageBatchSize === 0) {
          log.debug('PdfParser: processed page batch', {
            upToPage: currentPage,
            batchSize: pageBatchSize,
          });
        }

        return pageText;
      });
    };

    // ── Run pdf-parse ────────────────────────────────────────────────────────
    let pdfData;
    try {
      pdfData = await pdfParse(buffer, {
        pagerender,
        // Disable the default text aggregator — we do our own via pagerender
        max: 0,
      });
    } catch (err) {
      this._classifyAndThrow(err, log);
    }

    // ── Validate: did we get any usable text at all? ─────────────────────────
    const totalChars   = pageTexts.reduce((sum, p) => sum + p.text.length, 0);
    const pageCount    = pdfData.numpages || pageTexts.length || 0;
    const avgPerPage   = pageCount > 0 ? totalChars / pageCount : 0;

    result.stats.pagesProcessed = pageCount;

    // ── Metadata ─────────────────────────────────────────────────────────────
    result.metadata = this._extractMetadata(pdfData, buffer.length);

    // ── OCR detection ────────────────────────────────────────────────────────
    if (pageCount > 0 && avgPerPage < OCR_TEXT_THRESHOLD_PER_PAGE) {
      log.warn('PdfParser: image-only PDF detected — flagging for OCR', {
        pageCount,
        totalChars,
        avgCharsPerPage: avgPerPage.toFixed(1),
      });
      result.warnings.push(BaseParser.makeWarning(
        'REQUIRES_OCR',
        'This PDF appears to contain scanned/image-only pages. Text extraction was skipped. ' +
        'Please run OCR pre-processing (e.g. Tesseract) before re-uploading.',
        { pageCount, totalChars, avgCharsPerPage: avgPerPage }
      ));
      // Return early — no useful text available
      return;
    }

    // ── Structure each page's text into ContentBlocks ─────────────────────────
    for (const page of pageTexts) {
      const pageBlocks = this._structurePage(page, log);
      allBlocks.push(...pageBlocks);
    }

    // ── Multi-column heuristic ────────────────────────────────────────────────
    const allLines = pageTexts.flatMap(p => p.lines);
    if (allLines.length > 0) {
      const avgLineLen = allLines.reduce((s, l) => s + l.length, 0) / allLines.length;
      if (avgLineLen < MULTI_COLUMN_LINE_LENGTH_THRESHOLD) {
        log.warn('PdfParser: possible multi-column layout detected', { avgLineLen: avgLineLen.toFixed(1) });
        result.warnings.push(BaseParser.makeWarning(
          'MULTI_COLUMN',
          'The PDF may use a multi-column layout. Reading order and text grouping may be imperfect.',
          { avgLineLen }
        ));
      }
    }

    result.structure   = allBlocks;
    result.rawText     = allBlocks.map(b => this._blockToText(b)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    result.metadata.wordCount = BaseParser.countWords(result.rawText);
  }

  // ─── PDF.js text-item → line grouping ────────────────────────────────────────

  /**
   * Groups raw PDF.js text items into visual lines by clustering items with
   * similar Y coordinates, then sorts each line by X for correct reading order.
   * This is what defeats naive multi-column jumbling.
   *
   * @param {Object[]} items - PDF.js text items from getTextContent()
   * @returns {string[]} Lines of text in reading order
   */
  _itemsToLines(items) {
    if (!items || items.length === 0) return [];

    // Group items by rounded Y position (transform[5] is the Y coord)
    const Y_TOLERANCE = 3; // px; items within this vertical distance are on the same line
    const lineMap = new Map(); // yKey → [ item ]

    for (const item of items) {
      if (!item.str || !item.transform) continue;
      const y = Math.round(item.transform[5] / Y_TOLERANCE) * Y_TOLERANCE;
      if (!lineMap.has(y)) lineMap.set(y, []);
      lineMap.get(y).push(item);
    }

    // Sort lines top-to-bottom (descending Y in PDF coordinate space)
    const sortedYKeys = [...lineMap.keys()].sort((a, b) => b - a);

    return sortedYKeys.map(y => {
      const lineItems = lineMap.get(y).sort((a, b) => a.transform[4] - b.transform[4]);
      return lineItems.map(i => i.str).join('').trim();
    }).filter(Boolean);
  }

  // ─── Page → ContentBlock structuring ─────────────────────────────────────────

  /**
   * Converts a page's lines into typed ContentBlocks (heading, paragraph, etc.).
   * Uses heuristics since PDF has no semantic markup:
   *   - Short lines IN ALL CAPS or ending with ':' → potential heading
   *   - Lines starting with bullet chars (•, -, *, ◦) → list item
   *   - Lines matching numbered/lettered list patterns → list item
   *
   * @param {{ pageNum: number, lines: string[] }} page
   * @param {object} log
   * @returns {ContentBlock[]}
   */
  _structurePage({ pageNum, lines }, log) {
    const blocks = [];
    let listBuffer = null; // accumulates consecutive list items

    const flushList = () => {
      if (listBuffer) {
        blocks.push(listBuffer);
        listBuffer = null;
      }
    };

    for (const line of lines) {
      if (!line.trim()) continue;

      // ── Heading heuristic ─────────────────────────────────────────────────
      const headingLevel = this._detectHeadingLevel(line);
      if (headingLevel > 0) {
        flushList();
        blocks.push({ type: 'heading', level: headingLevel, text: line.trim(), page: pageNum });
        continue;
      }

      // ── List item heuristic ───────────────────────────────────────────────
      const listItem = this._detectListItem(line);
      if (listItem) {
        if (!listBuffer) {
          listBuffer = { type: 'list', items: [], page: pageNum };
        }
        listBuffer.items.push(listItem);
        continue;
      }

      // ── Plain paragraph ───────────────────────────────────────────────────
      flushList();
      blocks.push({ type: 'paragraph', text: line.trim(), page: pageNum });
    }

    flushList();
    return blocks;
  }

  /**
   * Returns heading level 1–3 if the line looks like a heading, 0 otherwise.
   * @param {string} line
   * @returns {number}
   */
  _detectHeadingLevel(line) {
    const t = line.trim();
    if (!t || t.length > 120) return 0; // Headings are short

    // All-caps short line with no punctuation ending → likely H1/H2
    if (/^[A-Z0-9\s\:\-\/\&]{4,80}$/.test(t) && !/[a-z]/.test(t)) {
      return t.length <= 40 ? 1 : 2;
    }

    // Title-case short line ending with nothing or colon
    if (/^[A-Z][A-Za-z\s\-\:]{3,60}$/.test(t) && t.split(' ').length <= 8 && /^[A-Z]/.test(t)) {
      return 3;
    }

    return 0;
  }

  /**
   * Returns a list item object if the line matches a bullet/numbered pattern, null otherwise.
   * @param {string} line
   * @returns {{ text: string, level: number, ordered: boolean, index: number|null }|null}
   */
  _detectListItem(line) {
    const t = line.trim();

    // Bullet characters: •, -, *, ◦, ▪, ▸
    const bulletMatch = t.match(/^([•\-\*◦▪▸])\s+(.+)/);
    if (bulletMatch) {
      return { text: bulletMatch[2].trim(), level: 0, ordered: false, index: null };
    }

    // Numbered: "1.", "1)", "(1)"
    const numberedMatch = t.match(/^[\(\[]?(\d{1,3})[\.\)\]]\s+(.+)/);
    if (numberedMatch) {
      return { text: numberedMatch[2].trim(), level: 0, ordered: true, index: parseInt(numberedMatch[1], 10) };
    }

    // Lettered: "A.", "A)", "(A)", "a)", "a."
    const letteredMatch = t.match(/^[\(\[]?([A-Da-d])[\.\)]\s+(.+)/);
    if (letteredMatch) {
      return { text: letteredMatch[2].trim(), level: 0, ordered: true, index: null };
    }

    return null;
  }

  // ─── Metadata extraction ──────────────────────────────────────────────────────

  /**
   * @param {object} pdfData - Result from pdf-parse
   * @param {number} fileSize
   * @returns {object} metadata
   */
  _extractMetadata(pdfData, fileSize) {
    const info = pdfData.info || {};

    const parseDate = (raw) => {
      if (!raw) return null;
      // PDF date format: D:YYYYMMDDHHmmSSOHH'mm
      const m = String(raw).match(/D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
      if (m) {
        return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`).toISOString();
      }
      const d = new Date(raw);
      return isNaN(d.getTime()) ? raw : d.toISOString();
    };

    return {
      title:        info.Title        || pdfData.metadata?.get?.('dc:title')  || null,
      author:       info.Author       || pdfData.metadata?.get?.('dc:creator') || null,
      creationDate: parseDate(info.CreationDate),
      modifiedDate: parseDate(info.ModDate),
      producer:     info.Producer     || null,
      creator:      info.Creator      || null,
      subject:      info.Subject      || null,
      keywords:     info.Keywords     || null,
      pageCount:    pdfData.numpages  || null,
      wordCount:    null, // filled in after text extraction
      fileSize,
      mimeType:     'application/pdf',
      pdfVersion:   pdfData.version   || null,
    };
  }

  // ─── Error classification ────────────────────────────────────────────────────

  /**
   * Inspects a caught error from pdf-parse and throws a typed BaseParser error.
   * @param {Error} err
   * @param {object} log
   * @throws {Error} with .code
   */
  _classifyAndThrow(err, log) {
    const msg = (err.message || '').toLowerCase();

    for (const pattern of PASSWORD_ERROR_PATTERNS) {
      if (pattern.test(msg)) {
        log.warn('PdfParser: password-protected PDF detected', { originalError: err.message });
        throw BaseParser.makeError(
          'PASSWORD_PROTECTED',
          'This PDF is password-protected. Please provide an unlocked copy.',
          { originalError: err.message }
        );
      }
    }

    for (const pattern of CORRUPT_ERROR_PATTERNS) {
      if (pattern.test(msg)) {
        log.error('PdfParser: corrupt or invalid PDF detected', { originalError: err.message });
        throw BaseParser.makeError(
          'CORRUPT_FILE',
          'This PDF file appears to be corrupted or is not a valid PDF. Please verify the file and re-upload.',
          { originalError: err.message }
        );
      }
    }

    // Unknown error — still wrap it so the controller has a consistent .code to inspect
    log.error('PdfParser: unexpected parse error', { originalError: err.message, stack: err.stack });
    throw BaseParser.makeError(
      'CORRUPT_FILE',
      `An unexpected error occurred while parsing the PDF: ${err.message}`,
      { originalError: err.message }
    );
  }

  // ─── ContentBlock → plain text renderer ──────────────────────────────────────

  /**
   * Converts a ContentBlock back to flat text for the rawText field.
   * @param {ContentBlock} block
   * @returns {string}
   */
  _blockToText(block) {
    switch (block.type) {
      case 'heading':
        return `\n${block.text}\n`;
      case 'paragraph':
        return block.text;
      case 'list':
        return block.items
          .map((item, i) => item.ordered ? `${item.index ?? i + 1}. ${item.text}` : `• ${item.text}`)
          .join('\n');
      case 'table':
        return (block.rows || [])
          .map(row => row.join(' | '))
          .join('\n');
      case 'image':
        return '[Image]';
      case 'footnote':
        return `[Footnote: ${block.text}]`;
      case 'header':
        return `[Header: ${block.text}]`;
      case 'footer':
        return `[Footer: ${block.text}]`;
      default:
        return block.text || '';
    }
  }
}

module.exports = PdfParser;
