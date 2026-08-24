'use strict';

/**
 * PdfParser.test.js
 *
 * Comprehensive unit tests for PdfParser.
 *
 * Test categories:
 *   1. Happy-path: normal PDFs (single-page, multi-page)
 *   2. Metadata extraction
 *   3. Structure extraction (headings, lists, paragraphs)
 *   4. Edge cases: empty buffer, very large buffer
 *   5. Error detection: password-protected, corrupted files
 *   6. OCR flagging: image-only / scanned PDFs
 *   7. Multi-column heuristic
 *   8. Timeout guard
 *   9. BaseParser utilities
 *  10. Integration: PdfParser via the registry (parsers/index.js)
 *
 * Approach:
 *   We mock `pdf-parse` so tests run without real PDF files and without
 *   network / disk I/O. Each test configures the mock to simulate a
 *   specific pdf-parse behaviour or output.
 *
 * OCR threshold note:
 *   The default OCR_TEXT_THRESHOLD_PER_PAGE is 50 chars/page (env: PDF_OCR_CHAR_THRESHOLD).
 *   Tests that want text to be extracted must supply ≥50 chars per page.
 *   Tests explicitly checking OCR detection supply <50 chars per page.
 */

jest.mock('pdf-parse');

const pdfParse   = require('pdf-parse');
const PdfParser  = require('../PdfParser');
const BaseParser = require('../BaseParser');
const { getParser, getSupportedTypes } = require('../index');

// ─── Constants ────────────────────────────────────────────────────────────────
// Must exceed OCR_TEXT_THRESHOLD_PER_PAGE (50 chars) to avoid OCR warning
const RICH_LINE  = 'The quick brown fox jumps over the lazy dog and the cat sat on the mat.'; // 72 chars
const RICH_PAGE  = `${RICH_LINE}\n${RICH_LINE}\n${RICH_LINE}`; // 3 × 72 = 216 chars/page

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Creates a minimal valid Buffer that won't fail the empty-buffer guard. */
const makePdfBuffer = (size = 1024) => Buffer.alloc(size, 37); // 37 = '%'

/**
 * Builds a fake pdf-parse result object.
 * @param {object} overrides - Override any field of the default fake result
 */
function fakePdfResult(overrides = {}) {
  return {
    numpages: 1,
    text:     'Default extracted text.',
    info: {
      Title:        'Test Document',
      Author:       'Jane Doe',
      CreationDate: 'D:20230815120000',
      ModDate:      'D:20230815130000',
      Producer:     'Test Producer',
    },
    metadata: null,
    version:  '1.4',
    ...overrides,
  };
}

/**
 * Configures pdfParse mock to invoke the pagerender callback for each page
 * with the given text, then resolve with the given pdf-parse result.
 *
 * @param {string[]} pageTexts - Text to return for each page (one entry per page)
 * @param {object}   [resultOverrides] - Overrides merged into fakePdfResult
 */
function mockPdfParseWithPages(pageTexts, resultOverrides = {}) {
  pdfParse.mockImplementation(async (buffer, opts = {}) => {
    if (opts.pagerender) {
      for (let i = 0; i < pageTexts.length; i++) {
        const lines = pageTexts[i].split('\n');
        // Build fake PDF.js text items — each line becomes one item
        // Y coordinate decrements per line so _itemsToLines groups them correctly
        const items = lines.map((str, idx) => ({
          str,
          transform: [1, 0, 0, 1, 10, 800 - idx * 20],
        }));
        const fakePageData = {
          getTextContent: async () => ({ items }),
        };
        await opts.pagerender(fakePageData);
      }
    }
    return fakePdfResult({ numpages: pageTexts.length, ...resultOverrides });
  });
}

// ─── 1. Happy-path ────────────────────────────────────────────────────────────

describe('PdfParser — happy path', () => {
  beforeEach(() => jest.clearAllMocks());

  test('parses a single-page PDF and returns rawText', async () => {
    // Each line is a full sentence to exceed the 50-char/page OCR threshold
    const pageText = [
      'What is the capital city of France and why is it known as the City of Light?',
      'A) Berlin is the capital of Germany and a major European cultural hub.',
      'B) Paris is the capital of France and is renowned for its art and culture.',
      'C) Madrid is the capital of Spain and is home to the famous Prado museum.',
      'D) Rome is the capital of Italy and is often called the Eternal City.',
    ].join('\n');

    mockPdfParseWithPages([pageText]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    expect(result.rawText).toContain('What is the capital city of France');
    expect(result.rawText).toContain('Paris is the capital of France');
    expect(result.warnings).toHaveLength(0);
    expect(result.stats.pagesProcessed).toBe(1);
  });

  test('parses a 5-page PDF and counts pages correctly', async () => {
    mockPdfParseWithPages([
      `Page 1: ${RICH_LINE}`,
      `Page 2: ${RICH_LINE}`,
      `Page 3: ${RICH_LINE}`,
      `Page 4: ${RICH_LINE}`,
      `Page 5: ${RICH_LINE}`,
    ]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer(), { pageBatchSize: 2 });

    expect(result.stats.pagesProcessed).toBe(5);
    expect(result.rawText).toContain('Page 1:');
    expect(result.rawText).toContain('Page 5:');
  });

  test('result shape conforms to ParseResult schema', async () => {
    mockPdfParseWithPages([RICH_PAGE]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    expect(result).toHaveProperty('metadata');
    expect(result).toHaveProperty('structure');
    expect(result).toHaveProperty('rawText');
    expect(result).toHaveProperty('warnings');
    expect(result).toHaveProperty('stats');
    expect(Array.isArray(result.structure)).toBe(true);
    expect(Array.isArray(result.warnings)).toBe(true);
  });

  test('ContentBlocks appear in structure for non-empty pages', async () => {
    const pageText = [RICH_LINE, RICH_LINE, '• A bullet point item of sufficient length'].join('\n');
    mockPdfParseWithPages([pageText]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    expect(result.structure.length).toBeGreaterThan(0);
    const types = result.structure.map(b => b.type);
    expect(types).toContain('paragraph');
  });
});

// ─── 2. Metadata extraction ───────────────────────────────────────────────────

describe('PdfParser — metadata extraction', () => {
  beforeEach(() => jest.clearAllMocks());

  test('extracts title, author, producer, and pageCount from pdf-parse info', async () => {
    mockPdfParseWithPages([RICH_PAGE, RICH_PAGE, RICH_PAGE], {
      numpages: 3,
      info: {
        Title:        'My Exam Paper',
        Author:       'Prof. Smith',
        CreationDate: 'D:20240101090000',
        ModDate:      'D:20240115093000',
        Producer:     'Acrobat Distiller',
      },
    });

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    expect(result.metadata.title).toBe('My Exam Paper');
    expect(result.metadata.author).toBe('Prof. Smith');
    expect(result.metadata.producer).toBe('Acrobat Distiller');
    expect(result.metadata.pageCount).toBe(3);
  });

  test('parses PDF date format D:YYYYMMDDHHmmss into ISO-8601', async () => {
    mockPdfParseWithPages([RICH_PAGE], {
      info: { CreationDate: 'D:20230815120000', ModDate: 'D:20230901000000' },
    });

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    expect(result.metadata.creationDate).toMatch(/^2023-08-15T/);
    expect(result.metadata.modifiedDate).toMatch(/^2023-09-01T/);
  });

  test('handles missing metadata fields gracefully (returns null)', async () => {
    mockPdfParseWithPages([RICH_PAGE], { info: {} });

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    expect(result.metadata.title).toBeNull();
    expect(result.metadata.author).toBeNull();
    expect(result.metadata.creationDate).toBeNull();
  });

  test('populates wordCount after text extraction', async () => {
    // Use a predictable sentence: 9 words, well above the 50-char threshold
    const nineWords = 'The quick brown fox jumps over the lazy dog and more words here to pass threshold check.';
    mockPdfParseWithPages([nineWords]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    // wordCount should be set (not null) and > 0
    expect(result.metadata.wordCount).not.toBeNull();
    expect(result.metadata.wordCount).toBeGreaterThan(0);
  });

  test('records fileSize in metadata', async () => {
    mockPdfParseWithPages([RICH_PAGE]);

    const buf    = makePdfBuffer(2048);
    const parser = new PdfParser();
    const result = await parser.parse(buf);

    expect(result.metadata.fileSize).toBe(2048);
  });

  test('records mimeType as application/pdf in metadata', async () => {
    mockPdfParseWithPages([RICH_PAGE]);
    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());
    expect(result.metadata.mimeType).toBe('application/pdf');
  });
});

// ─── 3. Structure extraction (headings, lists, paragraphs) ───────────────────

describe('PdfParser — structure extraction', () => {
  beforeEach(() => jest.clearAllMocks());

  test('detects ALL-CAPS short line as a heading', async () => {
    // SECTION ONE is all-caps + short → heading; rich line provides enough chars
    const pageText = `SECTION ONE\n${RICH_LINE}\n${RICH_LINE}`;
    mockPdfParseWithPages([pageText]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const headings = result.structure.filter(b => b.type === 'heading');
    expect(headings.length).toBeGreaterThan(0);
    expect(headings[0].text).toBe('SECTION ONE');
    expect(headings[0].level).toBeLessThanOrEqual(2); // L1 or L2 depending on length
  });

  test('detects bullet-list items', async () => {
    const pageText = [
      RICH_LINE, // paragraph above the list to ensure page passes OCR threshold
      '• First item that is long enough to be detected as a bullet point',
      '• Second item that is also long enough to register in the list',
      '• Third item again long enough to not be dropped by any filter',
    ].join('\n');
    mockPdfParseWithPages([pageText]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const lists = result.structure.filter(b => b.type === 'list');
    expect(lists.length).toBeGreaterThan(0);
    // At least one item should be detected
    expect(lists[0].items.length).toBeGreaterThan(0);
    expect(lists[0].items[0].ordered).toBe(false);
  });

  test('detects numbered-list items', async () => {
    const pageText = [
      RICH_LINE,
      '1. Alpha item that is long enough for the list detector to pick up',
      '2. Beta item that is also long enough to be detected as a list entry',
      '3. Gamma item long enough for detection in the numbered list context',
    ].join('\n');
    mockPdfParseWithPages([pageText]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const lists = result.structure.filter(b => b.type === 'list');
    expect(lists.length).toBeGreaterThan(0);
    expect(lists[0].items[0].ordered).toBe(true);
    expect(lists[0].items[0].index).toBe(1);
  });

  test('assigns page numbers to content blocks', async () => {
    mockPdfParseWithPages([
      `Page one: ${RICH_LINE}`,
      `Page two: ${RICH_LINE}`,
    ]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const page1Blocks = result.structure.filter(b => b.page === 1);
    const page2Blocks = result.structure.filter(b => b.page === 2);
    expect(page1Blocks.length).toBeGreaterThan(0);
    expect(page2Blocks.length).toBeGreaterThan(0);
  });
});

// ─── 4. Edge cases ────────────────────────────────────────────────────────────

describe('PdfParser — edge cases', () => {
  beforeEach(() => jest.clearAllMocks());

  test('throws CORRUPT_FILE for an empty Buffer', async () => {
    const parser = new PdfParser();
    await expect(parser.parse(Buffer.alloc(0))).rejects.toMatchObject({
      code: 'CORRUPT_FILE',
    });
  });

  test('throws CORRUPT_FILE for a non-Buffer argument (null)', async () => {
    const parser = new PdfParser();
    await expect(parser.parse(null)).rejects.toMatchObject({ code: 'CORRUPT_FILE' });
  });

  test('throws CORRUPT_FILE for a non-Buffer argument (string)', async () => {
    const parser = new PdfParser();
    await expect(parser.parse('string')).rejects.toMatchObject({ code: 'CORRUPT_FILE' });
  });

  test('handles a large number of pages without throwing', async () => {
    const pages = Array.from({ length: 200 }, (_, i) => `Page ${i + 1}: ${RICH_LINE}`);
    mockPdfParseWithPages(pages, { numpages: 200 });

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer(1024 * 1024), { pageBatchSize: 20 });

    expect(result.stats.pagesProcessed).toBe(200);
    expect(result.rawText).toContain('Page 200:');
  });

  test('handles a page with no text items — flags REQUIRES_OCR', async () => {
    // Empty items → 0 chars per page → below threshold
    pdfParse.mockImplementation(async (buffer, opts = {}) => {
      if (opts.pagerender) {
        await opts.pagerender({ getTextContent: async () => ({ items: [] }) });
      }
      return fakePdfResult({ numpages: 1 });
    });

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());
    const hasOcr = result.warnings.some(w => w.code === 'REQUIRES_OCR');
    expect(hasOcr).toBe(true);
  });

  test('returns fileSize and mimeType in metadata for any buffer', async () => {
    mockPdfParseWithPages([RICH_PAGE]);
    const parser = new PdfParser();
    const buf    = makePdfBuffer(4096);
    const result = await parser.parse(buf);

    expect(result.metadata.fileSize).toBe(4096);
    expect(result.metadata.mimeType).toBe('application/pdf');
  });

  test('stats.parseTimeMs is a non-negative number', async () => {
    mockPdfParseWithPages([RICH_PAGE]);
    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());
    expect(typeof result.stats.parseTimeMs).toBe('number');
    expect(result.stats.parseTimeMs).toBeGreaterThanOrEqual(0);
  });
});

// ─── 5. Error detection ───────────────────────────────────────────────────────

describe('PdfParser — error detection', () => {
  beforeEach(() => jest.clearAllMocks());

  const passwordMessages = [
    'No password given',
    'bad decrypt',
    'Incorrect password',
    'This PDF is encrypted',
    'Password required',
  ];

  test.each(passwordMessages)(
    'throws PASSWORD_PROTECTED when pdf-parse says: "%s"',
    async (msg) => {
      pdfParse.mockRejectedValue(new Error(msg));
      const parser = new PdfParser();
      await expect(parser.parse(makePdfBuffer())).rejects.toMatchObject({
        code: 'PASSWORD_PROTECTED',
      });
    }
  );

  const corruptMessages = [
    'Invalid PDF structure',
    'pdf header not found',
    'unexpected end of file',
    'Unknown compression method',
    'is not a PDF file',
  ];

  test.each(corruptMessages)(
    'throws CORRUPT_FILE when pdf-parse says: "%s"',
    async (msg) => {
      pdfParse.mockRejectedValue(new Error(msg));
      const parser = new PdfParser();
      await expect(parser.parse(makePdfBuffer())).rejects.toMatchObject({
        code: 'CORRUPT_FILE',
      });
    }
  );

  test('throws CORRUPT_FILE for any unexpected parse error', async () => {
    pdfParse.mockRejectedValue(new Error('Some completely unexpected error 12345'));
    const parser = new PdfParser();
    await expect(parser.parse(makePdfBuffer())).rejects.toMatchObject({
      code: 'CORRUPT_FILE',
    });
  });

  test('thrown error includes originalError detail', async () => {
    const originalMsg = 'Bad decrypt';
    pdfParse.mockRejectedValue(new Error(originalMsg));
    const parser = new PdfParser();

    try {
      await parser.parse(makePdfBuffer());
      throw new Error('Expected an error to be thrown but none was.');
    } catch (err) {
      expect(err.detail).toBeDefined();
      expect(err.detail.originalError).toBe(originalMsg);
    }
  });
});

// ─── 6. OCR / scanned PDF detection ──────────────────────────────────────────

describe('PdfParser — OCR flagging', () => {
  beforeEach(() => jest.clearAllMocks());

  test('sets REQUIRES_OCR warning when text yield is below threshold', async () => {
    // Each "page" has far fewer than 50 chars → OCR flag
    mockPdfParseWithPages([
      '',    // empty
      '  ',  // whitespace only
      '',
      '',
      '',
    ], { numpages: 5 });

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const ocrWarning = result.warnings.find(w => w.code === 'REQUIRES_OCR');
    expect(ocrWarning).toBeDefined();
    expect(ocrWarning.message).toMatch(/ocr/i);
  });

  test('does NOT set REQUIRES_OCR for a text-rich PDF', async () => {
    mockPdfParseWithPages([RICH_PAGE, RICH_PAGE]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const ocrWarning = result.warnings.find(w => w.code === 'REQUIRES_OCR');
    expect(ocrWarning).toBeUndefined();
  });

  test('REQUIRES_OCR warning includes pageCount and totalChars detail', async () => {
    mockPdfParseWithPages(['', '', ''], { numpages: 3 });

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const ocrWarning = result.warnings.find(w => w.code === 'REQUIRES_OCR');
    expect(ocrWarning).toBeDefined();
    expect(ocrWarning.detail).toHaveProperty('pageCount');
    expect(ocrWarning.detail).toHaveProperty('totalChars');
  });

  test('rawText is empty string when REQUIRES_OCR fires', async () => {
    mockPdfParseWithPages(['', '']);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    expect(result.rawText).toBe('');
  });
});

// ─── 7. Multi-column heuristic ────────────────────────────────────────────────

describe('PdfParser — multi-column detection', () => {
  beforeEach(() => jest.clearAllMocks());

  test('sets MULTI_COLUMN warning when average line length is very short', async () => {
    // Many very short lines (3–4 chars) simulating multi-column fragments,
    // but total chars must be >= 50 to bypass the OCR threshold.
    // 80 lines × 3 chars = 240 chars total → avgPerPage = 240 → well above OCR threshold
    // avgLineLen = 3 → well below MULTI_COLUMN_LINE_LENGTH_THRESHOLD (40)
    const shortLines = Array.from({ length: 80 }, () => 'Col').join('\n');
    mockPdfParseWithPages([shortLines]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const mcWarning = result.warnings.find(w => w.code === 'MULTI_COLUMN');
    expect(mcWarning).toBeDefined();
  });

  test('does NOT set MULTI_COLUMN for normal paragraph text', async () => {
    const normalText = Array.from({ length: 10 }, () => RICH_LINE).join('\n');
    mockPdfParseWithPages([normalText]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer());

    const mcWarning = result.warnings.find(w => w.code === 'MULTI_COLUMN');
    expect(mcWarning).toBeUndefined();
  });
});

// ─── 8. Timeout guard ─────────────────────────────────────────────────────────

describe('PdfParser — timeout guard', () => {
  beforeEach(() => jest.clearAllMocks());

  test('returns partial result with PARSE_TIMEOUT warning on timeout', async () => {
    // Make pdf-parse hang indefinitely
    pdfParse.mockImplementation(() => new Promise(() => {}));

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer(), { timeoutMs: 100 });

    const timeoutWarning = result.warnings.find(w => w.code === 'PARSE_TIMEOUT');
    expect(timeoutWarning).toBeDefined();
    expect(timeoutWarning.message).toMatch(/timeout/i);
  }, 5000);

  test('PARSE_TIMEOUT does not throw — returns a partial ParseResult', async () => {
    pdfParse.mockImplementation(() => new Promise(() => {}));

    const parser = new PdfParser();
    await expect(parser.parse(makePdfBuffer(), { timeoutMs: 100 })).resolves.toBeDefined();
  }, 5000);

  test('does NOT timeout when parse completes within limit', async () => {
    mockPdfParseWithPages([RICH_PAGE]);

    const parser = new PdfParser();
    const result = await parser.parse(makePdfBuffer(), { timeoutMs: 10000 });

    const timeoutWarning = result.warnings.find(w => w.code === 'PARSE_TIMEOUT');
    expect(timeoutWarning).toBeUndefined();
    // rawText should contain content from RICH_PAGE
    expect(result.rawText.length).toBeGreaterThan(0);
  });
});

// ─── 9. BaseParser utilities ──────────────────────────────────────────────────

describe('BaseParser — shared utilities', () => {
  test('makeError creates Error with .code and .detail', () => {
    const err = BaseParser.makeError('TEST_CODE', 'Test message', { foo: 'bar' });
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe('TEST_CODE');
    expect(err.message).toBe('Test message');
    expect(err.detail).toEqual({ foo: 'bar' });
  });

  test('makeWarning creates warning object with code and message', () => {
    const w = BaseParser.makeWarning('TEST_WARN', 'Test warning', 'extra');
    expect(w.code).toBe('TEST_WARN');
    expect(w.message).toBe('Test warning');
    expect(w.detail).toBe('extra');
  });

  test('withTimeout resolves when promise settles before timeout', async () => {
    const result = await BaseParser.withTimeout(Promise.resolve('ok'), 5000);
    expect(result).toBe('ok');
  });

  test('withTimeout rejects with PARSE_TIMEOUT code when promise hangs', async () => {
    const hanging = new Promise(() => {});
    await expect(BaseParser.withTimeout(hanging, 50)).rejects.toMatchObject({
      code: 'PARSE_TIMEOUT',
    });
  }, 3000);

  test('countWords returns correct word count', () => {
    expect(BaseParser.countWords('hello world foo')).toBe(3);
    expect(BaseParser.countWords('')).toBe(0);
    expect(BaseParser.countWords(null)).toBe(0);
    expect(BaseParser.countWords('  multiple   spaces  here  ')).toBe(3);
  });

  test('emptyResult returns correct schema', () => {
    const r = BaseParser.emptyResult('application/pdf', 1024);
    expect(r.metadata.fileSize).toBe(1024);
    expect(r.metadata.mimeType).toBe('application/pdf');
    expect(r.structure).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.rawText).toBe('');
  });

  test('BaseParser cannot be instantiated directly', () => {
    expect(() => new BaseParser('text/plain')).toThrow(TypeError);
  });

  test('BaseParser.parse() throws NotImplemented if called via subclass that did not override', async () => {
    class BrokenParser extends BaseParser {
      constructor() { super('test/type'); }
    }
    const p = new BrokenParser();
    await expect(p.parse(Buffer.alloc(1))).rejects.toThrow('must implement parse');
  });
});

// ─── 10. Parser registry ──────────────────────────────────────────────────────

describe('Parser registry (parsers/index.js)', () => {
  test('getParser returns PdfParser for application/pdf', () => {
    const parser = getParser('application/pdf');
    expect(parser).toBeInstanceOf(PdfParser);
  });

  test('getParser returns PdfParser for MIME with pdf substring', () => {
    const parser = getParser('application/x-pdf');
    expect(parser).toBeInstanceOf(PdfParser);
  });

  test('getParser returns null for unsupported MIME type', () => {
    expect(getParser('image/png')).toBeNull();
    expect(getParser('text/csv')).toBeNull();
  });

  test('getParser returns null for empty / invalid input', () => {
    expect(getParser(null)).toBeNull();
    expect(getParser('')).toBeNull();
    expect(getParser(undefined)).toBeNull();
  });

  test('getSupportedTypes returns an array containing application/pdf', () => {
    const types = getSupportedTypes();
    expect(Array.isArray(types)).toBe(true);
    expect(types).toContain('application/pdf');
  });

  test('getParser handles MIME with charset suffix', () => {
    const parser = getParser('application/pdf; charset=utf-8');
    expect(parser).toBeInstanceOf(PdfParser);
  });

  test('each getParser call returns a fresh parser instance', () => {
    const p1 = getParser('application/pdf');
    const p2 = getParser('application/pdf');
    expect(p1).not.toBe(p2); // different references — no shared state between requests
  });
});
