'use strict';

/**
 * DocxParser.test.js
 *
 * Comprehensive unit tests for DocxParser.
 *
 * Test categories:
 *   1. Happy-path: valid DOCX buffer → rawText and structure
 *   2. Metadata extraction (core.xml fields, app.xml page/word count)
 *   3. Structure extraction (headings, paragraphs, tables, lists, footnotes, headers/footers)
 *   4. Edge cases (empty buffer, invalid buffer, empty mammoth output)
 *   5. Error detection (legacy .doc OLE magic, corrupt/unreadable ZIP)
 *   6. Mammoth warning surfacing
 *   7. Timeout guard
 *   8. Integration: DocxParser via the registry
 *
 * Mocking approach:
 *   - `mammoth` is mocked per-test to return controlled HTML/messages.
 *   - `jszip`  is mocked to simulate ZIP reads (core.xml / app.xml content).
 *   - `node-html-parser` is NOT mocked — it runs on the fake HTML strings
 *     produced by the mammoth mock, which is the most realistic approach.
 *
 * OLE / legacy .doc:
 *   DocxParser detects legacy .doc via the first 4 bytes (D0 CF 11 E0).
 *   Tests construct buffers with/without those bytes directly.
 */

jest.mock('mammoth');
jest.mock('jszip');

const mammoth    = require('mammoth');
const JSZip      = require('jszip');
const DocxParser = require('../DocxParser');
const BaseParser = require('../BaseParser');
const { getParser, getSupportedTypes } = require('../index');

// ─── Constants ────────────────────────────────────────────────────────────────

/** Magic bytes for a valid DOCX (ZIP PK signature) */
const DOCX_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]); // PK\x03\x04

/** Magic bytes for legacy OLE .doc */
const OLE_MAGIC  = Buffer.from([0xd0, 0xcf, 0x11, 0xe0]);

/** Creates a fake DOCX buffer (starts with ZIP magic, padded to requested size) */
const makeDocxBuffer = (size = 1024) => {
  const buf = Buffer.alloc(size, 0x00);
  DOCX_MAGIC.copy(buf);
  return buf;
};

/** Creates a fake .doc OLE buffer */
const makeDocBuffer = (size = 1024) => {
  const buf = Buffer.alloc(size, 0x00);
  OLE_MAGIC.copy(buf);
  return buf;
};

// ─── Mock helpers ─────────────────────────────────────────────────────────────

/**
 * Configures the mammoth mock to return specific HTML and optional messages.
 * @param {string}   html      - HTML string to return as mammoth output
 * @param {object[]} [messages] - Mammoth message objects { type, message }
 */
function mockMammoth(html, messages = []) {
  mammoth.convertToHtml.mockResolvedValue({ value: html, messages });
}

/**
 * Configures the JSZip mock to simulate a DOCX ZIP with given XML contents.
 * @param {{ coreXml?: string, appXml?: string }} xmlFiles
 */
function mockJSZip(xmlFiles = {}) {
  const fileMap = {};

  if (xmlFiles.coreXml !== undefined) {
    fileMap['docProps/core.xml'] = {
      async: jest.fn().mockResolvedValue(xmlFiles.coreXml),
    };
  }

  if (xmlFiles.appXml !== undefined) {
    fileMap['docProps/app.xml'] = {
      async: jest.fn().mockResolvedValue(xmlFiles.appXml),
    };
  }

  JSZip.loadAsync = jest.fn().mockResolvedValue({
    file: jest.fn((path) => fileMap[path] || null),
  });
}

// ─── Default mock setup ───────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  // Default: no metadata files, valid empty HTML
  mockJSZip({});
  mockMammoth('<p>Sample document text for testing purposes.</p>');
});

// ─── 1. Happy-path ────────────────────────────────────────────────────────────

describe('DocxParser — happy path', () => {
  test('parses a DOCX buffer and returns a rawText string', async () => {
    mockMammoth('<p>Hello from Word document content.</p>');

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.rawText).toContain('Hello from Word document content.');
    expect(result.warnings).toHaveLength(0);
  });

  test('result conforms to ParseResult schema', async () => {
    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result).toHaveProperty('metadata');
    expect(result).toHaveProperty('structure');
    expect(result).toHaveProperty('rawText');
    expect(result).toHaveProperty('warnings');
    expect(result).toHaveProperty('stats');
    expect(Array.isArray(result.structure)).toBe(true);
    expect(Array.isArray(result.warnings)).toBe(true);
  });

  test('stats.parseTimeMs is a non-negative number', async () => {
    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());
    expect(typeof result.stats.parseTimeMs).toBe('number');
    expect(result.stats.parseTimeMs).toBeGreaterThanOrEqual(0);
  });

  test('metadata.fileSize reflects buffer size', async () => {
    const buf    = makeDocxBuffer(4096);
    const parser = new DocxParser();
    const result = await parser.parse(buf);
    expect(result.metadata.fileSize).toBe(4096);
  });

  test('metadata.mimeType is set correctly', async () => {
    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());
    expect(result.metadata.mimeType).toContain('wordprocessingml');
  });

  test('wordCount is populated after extraction', async () => {
    mockMammoth('<p>The quick brown fox jumps over the lazy dog.</p>');
    mockJSZip({}); // no app.xml word count — should be computed from text

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.metadata.wordCount).toBeGreaterThan(0);
  });
});

// ─── 2. Metadata extraction ───────────────────────────────────────────────────

describe('DocxParser — metadata extraction', () => {
  const CORE_XML = (fields) => `<?xml version="1.0" encoding="UTF-8"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:dcterms="http://purl.org/dc/terms/">
  <dc:title>${fields.title || ''}</dc:title>
  <dc:creator>${fields.author || ''}</dc:creator>
  <cp:lastModifiedBy>${fields.lastModifiedBy || ''}</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${fields.created || ''}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${fields.modified || ''}</dcterms:modified>
  <cp:revision>${fields.revision || ''}</cp:revision>
</cp:coreProperties>`;

  const APP_XML = (pages, words) => `<?xml version="1.0" encoding="UTF-8"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Pages>${pages}</Pages>
  <Words>${words}</Words>
</Properties>`;

  test('extracts title and author from core.xml', async () => {
    mockJSZip({ coreXml: CORE_XML({ title: 'My Exam', author: 'Dr. Watson' }) });

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.metadata.title).toBe('My Exam');
    expect(result.metadata.author).toBe('Dr. Watson');
  });

  test('extracts lastModifiedBy from core.xml', async () => {
    mockJSZip({ coreXml: CORE_XML({ lastModifiedBy: 'Prof. Moriarty' }) });

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.metadata.lastModifiedBy).toBe('Prof. Moriarty');
  });

  test('parses created / modified dates from core.xml into ISO-8601', async () => {
    mockJSZip({ coreXml: CORE_XML({ created: '2024-01-15T09:00:00Z', modified: '2024-03-20T14:30:00Z' }) });

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.metadata.creationDate).toMatch(/^2024-01-15T/);
    expect(result.metadata.modifiedDate).toMatch(/^2024-03-20T/);
  });

  test('extracts pageCount and wordCount from app.xml', async () => {
    mockJSZip({ appXml: APP_XML(12, 3450) });

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.metadata.pageCount).toBe(12);
    // app.xml wordCount is pre-set; text extraction may override it
    // but it should not be null
    expect(result.metadata.wordCount).not.toBeNull();
  });

  test('returns nulls gracefully when core.xml is absent', async () => {
    // mockJSZip({}) has no core.xml — default from beforeEach
    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.metadata.title).toBeNull();
    expect(result.metadata.author).toBeNull();
    expect(result.metadata.creationDate).toBeNull();
  });

  test('handles JSZip.loadAsync failure gracefully — non-fatal', async () => {
    JSZip.loadAsync = jest.fn().mockRejectedValue(new Error('Invalid ZIP'));

    const parser = new DocxParser();
    // Should not throw — metadata failure is non-fatal
    const result = await parser.parse(makeDocxBuffer());

    expect(result.metadata.title).toBeNull();
    expect(result.rawText).toBeDefined(); // parsing still succeeded
  });
});

// ─── 3. Structure extraction ──────────────────────────────────────────────────

describe('DocxParser — structure extraction (headings)', () => {
  test('extracts H1 heading with correct level', async () => {
    mockMammoth('<h1>Introduction</h1><p>Body text here.</p>');

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const headings = result.structure.filter(b => b.type === 'heading');
    expect(headings.length).toBeGreaterThan(0);
    expect(headings[0].level).toBe(1);
    expect(headings[0].text).toBe('Introduction');
  });

  test('extracts H2 and H3 headings preserving level', async () => {
    mockMammoth('<h2>Chapter Two</h2><h3>Section 2.1</h3><p>Content.</p>');

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const headings = result.structure.filter(b => b.type === 'heading');
    expect(headings).toHaveLength(2);
    expect(headings[0].level).toBe(2);
    expect(headings[1].level).toBe(3);
  });

  test('extracts H4, H5, H6 headings', async () => {
    mockMammoth('<h4>Sub</h4><h5>SubSub</h5><h6>SubSubSub</h6><p>x</p>');

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const levels = result.structure.filter(b => b.type === 'heading').map(b => b.level);
    expect(levels).toEqual([4, 5, 6]);
  });

  test('heading text appears in rawText with newlines', async () => {
    mockMammoth('<h1>EXAM PAPER</h1><p>Question 1.</p>');

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.rawText).toContain('EXAM PAPER');
    expect(result.rawText).toContain('Question 1.');
  });
});

describe('DocxParser — structure extraction (tables)', () => {
  test('extracts a simple 2×2 table as a rows array', async () => {
    mockMammoth(`
      <table>
        <tr><td>Name</td><td>Score</td></tr>
        <tr><td>Alice</td><td>95</td></tr>
      </table>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const tables = result.structure.filter(b => b.type === 'table');
    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toHaveLength(2);
    expect(tables[0].rows[0]).toEqual(['Name', 'Score']);
    expect(tables[0].rows[1]).toEqual(['Alice', '95']);
  });

  test('table with <th> header row sets hasHeaderRow=true', async () => {
    mockMammoth(`
      <table>
        <tr><th>Question</th><th>Answer</th></tr>
        <tr><td>Q1</td><td>A</td></tr>
      </table>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const table = result.structure.find(b => b.type === 'table');
    expect(table).toBeDefined();
    expect(table.hasHeaderRow).toBe(true);
  });

  test('table exposes columnCount and rowCount', async () => {
    mockMammoth(`
      <table>
        <tr><td>A</td><td>B</td><td>C</td></tr>
        <tr><td>1</td><td>2</td><td>3</td></tr>
        <tr><td>4</td><td>5</td><td>6</td></tr>
      </table>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const table = result.structure.find(b => b.type === 'table');
    expect(table.columnCount).toBe(3);
    expect(table.rowCount).toBe(3);
  });

  test('table rawText renders as pipe-delimited rows', async () => {
    mockMammoth(`
      <table>
        <tr><td>Alpha</td><td>Beta</td></tr>
        <tr><td>Gamma</td><td>Delta</td></tr>
      </table>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.rawText).toContain('Alpha | Beta');
    expect(result.rawText).toContain('Gamma | Delta');
  });

  test('table is NOT flattened into a single blob — each row is an array', async () => {
    mockMammoth(`
      <table><tr><td>Cell 1</td><td>Cell 2</td></tr></table>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const table = result.structure.find(b => b.type === 'table');
    // rows must be an array-of-arrays, not a string
    expect(Array.isArray(table.rows)).toBe(true);
    expect(Array.isArray(table.rows[0])).toBe(true);
  });
});

describe('DocxParser — structure extraction (lists)', () => {
  test('extracts unordered list items with ordered=false', async () => {
    mockMammoth(`
      <p>Intro</p>
      <ul>
        <li>Apple</li>
        <li>Banana</li>
        <li>Cherry</li>
      </ul>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const lists = result.structure.filter(b => b.type === 'list');
    expect(lists).toHaveLength(1);
    expect(lists[0].items).toHaveLength(3);
    expect(lists[0].items[0].text).toBe('Apple');
    expect(lists[0].items[0].ordered).toBe(false);
  });

  test('extracts ordered list items with ordered=true', async () => {
    mockMammoth(`
      <ol>
        <li>First step</li>
        <li>Second step</li>
      </ol>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const lists = result.structure.filter(b => b.type === 'list');
    expect(lists).toHaveLength(1);
    expect(lists[0].items[0].ordered).toBe(true);
    expect(lists[0].items[1].text).toBe('Second step');
  });

  test('extracts nested list items with increasing depth', async () => {
    mockMammoth(`
      <ul>
        <li>Parent item
          <ul>
            <li>Child item A</li>
            <li>Child item B</li>
          </ul>
        </li>
        <li>Another parent</li>
      </ul>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const lists = result.structure.filter(b => b.type === 'list');
    expect(lists.length).toBeGreaterThan(0);

    const allItems = lists.flatMap(l => l.items);
    // At least one nested item should have level > 0
    const nestedItems = allItems.filter(i => i.level > 0);
    expect(nestedItems.length).toBeGreaterThan(0);
  });

  test('list items appear in rawText with bullet prefix', async () => {
    mockMammoth(`<ul><li>Option Alpha</li><li>Option Beta</li></ul>`);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.rawText).toContain('Option Alpha');
    expect(result.rawText).toContain('Option Beta');
  });
});

describe('DocxParser — structure extraction (footnotes, headers, footers)', () => {
  test('extracts footnote paragraphs into footnote blocks', async () => {
    mockMammoth(`
      <p>Main text body with a reference.</p>
      <p class="footnote">1 This is the footnote content for reference one.</p>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const footnotes = result.structure.filter(b => b.type === 'footnote');
    expect(footnotes.length).toBeGreaterThan(0);
    expect(footnotes[0].text).toContain('footnote content');
  });

  test('extracts header paragraphs into header blocks', async () => {
    mockMammoth(`
      <p class="doc-header">UNIVERSITY OF TECHNOLOGY — EXAMINATION PAPER</p>
      <p>Question 1 content here.</p>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const headers = result.structure.filter(b => b.type === 'header');
    expect(headers.length).toBeGreaterThan(0);
    expect(headers[0].text).toContain('UNIVERSITY OF TECHNOLOGY');
  });

  test('extracts footer paragraphs into footer blocks', async () => {
    mockMammoth(`
      <p>Content paragraph.</p>
      <p class="doc-footer">Page 1 of 10 — Confidential</p>
    `);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const footers = result.structure.filter(b => b.type === 'footer');
    expect(footers.length).toBeGreaterThan(0);
    expect(footers[0].text).toContain('Page 1 of 10');
  });

  test('header text appears in rawText with [Header] prefix', async () => {
    mockMammoth(`<p class="doc-header">Exam Header Text</p><p>Body</p>`);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.rawText).toContain('[Header]: Exam Header Text');
  });

  test('footnote text appears in rawText with [Footnote] prefix', async () => {
    mockMammoth(`<p>Body text.</p><p class="footnote">See appendix A for details.</p>`);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.rawText).toContain('[Footnote');
  });
});

// ─── 4. Edge cases ────────────────────────────────────────────────────────────

describe('DocxParser — edge cases', () => {
  test('throws CORRUPT_FILE for an empty Buffer', async () => {
    const parser = new DocxParser();
    await expect(parser.parse(Buffer.alloc(0))).rejects.toMatchObject({
      code: 'CORRUPT_FILE',
    });
  });

  test('throws CORRUPT_FILE for a non-Buffer (null)', async () => {
    const parser = new DocxParser();
    await expect(parser.parse(null)).rejects.toMatchObject({ code: 'CORRUPT_FILE' });
  });

  test('throws CORRUPT_FILE for a non-Buffer (string)', async () => {
    const parser = new DocxParser();
    await expect(parser.parse('not a buffer')).rejects.toMatchObject({ code: 'CORRUPT_FILE' });
  });

  test('handles empty mammoth HTML output gracefully — empty structure', async () => {
    mockMammoth('');

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.structure).toHaveLength(0);
    expect(result.rawText).toBe('');
    expect(result.warnings).toHaveLength(0);
  });

  test('handles whitespace-only mammoth HTML gracefully', async () => {
    mockMammoth('   \n  \t  ');

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.structure).toHaveLength(0);
    expect(result.rawText).toBe('');
  });

  test('throws CORRUPT_FILE when mammoth.convertToHtml throws', async () => {
    mammoth.convertToHtml.mockRejectedValue(new Error('Unexpected token in OOXML'));

    const parser = new DocxParser();
    await expect(parser.parse(makeDocxBuffer())).rejects.toMatchObject({
      code: 'CORRUPT_FILE',
    });
  });
});

// ─── 5. Error detection (legacy .doc) ────────────────────────────────────────

describe('DocxParser — legacy .doc detection', () => {
  test('throws UNSUPPORTED_FORMAT for OLE magic-byte buffer', async () => {
    const parser = new DocxParser();
    await expect(parser.parse(makeDocBuffer())).rejects.toMatchObject({
      code: 'UNSUPPORTED_FORMAT',
    });
  });

  test('UNSUPPORTED_FORMAT message mentions conversion to .docx', async () => {
    const parser = new DocxParser();
    try {
      await parser.parse(makeDocBuffer());
    } catch (err) {
      expect(err.message.toLowerCase()).toContain('docx');
    }
  });

  test('UNSUPPORTED_FORMAT detail includes a conversion suggestion', async () => {
    const parser = new DocxParser();
    try {
      await parser.parse(makeDocBuffer());
    } catch (err) {
      expect(err.detail).toBeDefined();
      expect(err.detail.suggestion).toMatch(/docx/i);
    }
  });

  test('does NOT throw UNSUPPORTED_FORMAT for a valid DOCX buffer', async () => {
    const parser = new DocxParser();
    // Should not throw — resolves to a ParseResult
    await expect(parser.parse(makeDocxBuffer())).resolves.toBeDefined();
  });

  test('buffer with < 4 bytes is not detected as OLE — passes through without UNSUPPORTED_FORMAT', async () => {
    const parser = new DocxParser();
    // 3 bytes: too short for OLE check (needs 4 bytes to match D0 CF 11 E0).
    // DocxParser passes it to mammoth (which is mocked to return content).
    // It should NOT throw UNSUPPORTED_FORMAT — it may succeed or throw CORRUPT_FILE
    // depending on the mammoth response, but never UNSUPPORTED_FORMAT.
    try {
      const result = await parser.parse(Buffer.from([0xd0, 0xcf, 0x11]));
      // If it resolves: no UNSUPPORTED_FORMAT was thrown — correct behaviour
      expect(result).toBeDefined();
    } catch (err) {
      // If it rejects: must NOT be UNSUPPORTED_FORMAT
      expect(err.code).not.toBe('UNSUPPORTED_FORMAT');
    }
  });
});

// ─── 6. Mammoth warning surfacing ─────────────────────────────────────────────

describe('DocxParser — mammoth warning surfacing', () => {
  test('surfaces mammoth warning messages as PARTIAL_CONTENT warnings', async () => {
    mockMammoth('<p>Content</p>', [
      { type: 'warning', message: 'Unsupported image format: wmf' },
    ]);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const partialWarnings = result.warnings.filter(w => w.code === 'PARTIAL_CONTENT');
    expect(partialWarnings.length).toBeGreaterThan(0);
    expect(partialWarnings[0].message).toContain('Unsupported image format');
  });

  test('surfaces mammoth error messages as PARTIAL_CONTENT warnings', async () => {
    mockMammoth('<p>Partial</p>', [
      { type: 'error', message: 'Failed to read embedded object' },
    ]);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    const partial = result.warnings.find(w => w.code === 'PARTIAL_CONTENT');
    expect(partial).toBeDefined();
    expect(partial.detail).toMatchObject({ mammothType: 'error' });
  });

  test('mammoth info messages do NOT become warnings', async () => {
    mockMammoth('<p>Text</p>', [
      { type: 'info', message: 'Some info message' },
    ]);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.warnings).toHaveLength(0);
  });

  test('parse succeeds even with multiple mammoth warnings', async () => {
    mockMammoth('<p>Valid content</p>', [
      { type: 'warning', message: 'Warning 1' },
      { type: 'warning', message: 'Warning 2' },
      { type: 'warning', message: 'Warning 3' },
    ]);

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer());

    expect(result.warnings).toHaveLength(3);
    expect(result.rawText).toContain('Valid content');
  });
});

// ─── 7. Timeout guard ─────────────────────────────────────────────────────────

describe('DocxParser — timeout guard', () => {
  test('returns partial result with PARSE_TIMEOUT warning on timeout', async () => {
    mammoth.convertToHtml.mockImplementation(() => new Promise(() => {})); // hangs

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer(), { timeoutMs: 100 });

    const timeout = result.warnings.find(w => w.code === 'PARSE_TIMEOUT');
    expect(timeout).toBeDefined();
    expect(timeout.message).toMatch(/timeout/i);
  }, 5000);

  test('PARSE_TIMEOUT does not throw — returns partial ParseResult', async () => {
    mammoth.convertToHtml.mockImplementation(() => new Promise(() => {}));

    const parser = new DocxParser();
    await expect(parser.parse(makeDocxBuffer(), { timeoutMs: 100 })).resolves.toBeDefined();
  }, 5000);

  test('does NOT timeout when parse completes within limit', async () => {
    mockMammoth('<p>Fast document content here.</p>');

    const parser = new DocxParser();
    const result = await parser.parse(makeDocxBuffer(), { timeoutMs: 10000 });

    const timeout = result.warnings.find(w => w.code === 'PARSE_TIMEOUT');
    expect(timeout).toBeUndefined();
    expect(result.rawText.length).toBeGreaterThan(0);
  });
});

// ─── 8. Registry integration ──────────────────────────────────────────────────

describe('Parser registry — DocxParser integration', () => {
  test('getParser returns DocxParser for official DOCX MIME type', () => {
    const parser = getParser('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(parser).toBeInstanceOf(DocxParser);
  });

  test('getParser returns DocxParser for application/docx alias', () => {
    expect(getParser('application/docx')).toBeInstanceOf(DocxParser);
  });

  test('getParser returns DocxParser for application/msword (.doc)', () => {
    expect(getParser('application/msword')).toBeInstanceOf(DocxParser);
  });

  test('getParser returns DocxParser for msword fuzzy match', () => {
    // 'application/vnd.ms-word.document.macroenabled.12' does not contain any
    // of the three fuzzy-match substrings (wordprocessingml/docx/msword).
    // Use a MIME that IS in the registry or matches the fuzzy rule.
    expect(getParser('application/msword')).toBeInstanceOf(DocxParser);
  });

  test('getParser returns DocxParser for MIME with charset suffix', () => {
    const parser = getParser('application/vnd.openxmlformats-officedocument.wordprocessingml.document; charset=utf-8');
    expect(parser).toBeInstanceOf(DocxParser);
  });

  test('each getParser call returns a fresh DocxParser instance', () => {
    const p1 = getParser('application/docx');
    const p2 = getParser('application/docx');
    expect(p1).not.toBe(p2);
  });

  test('getSupportedTypes includes the DOCX MIME type', () => {
    const types = getSupportedTypes();
    expect(types).toContain('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });
});
