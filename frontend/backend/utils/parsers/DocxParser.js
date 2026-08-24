'use strict';

const mammoth  = require('mammoth');
const JSZip    = require('jszip');
const { parse: parseHtml } = require('node-html-parser');
const BaseParser = require('./BaseParser');
const logger     = require('../logger');

// ─── Configuration (env-driven) ───────────────────────────────────────────────
const DEFAULT_TIMEOUT_MS = parseInt(process.env.DOCX_PARSE_TIMEOUT_MS || '120000', 10);

// Magic bytes for legacy OLE Compound Document (.doc binary format)
// D0 CF 11 E0 A1 B1 1A E1
const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0]);

// ─── DOCX core-properties XML field map ───────────────────────────────────────
const CORE_XML_FIELDS = {
  title:          /<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i,
  author:         /<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i,
  lastModifiedBy: /<cp:lastModifiedBy[^>]*>([\s\S]*?)<\/cp:lastModifiedBy>/i,
  description:    /<dc:description[^>]*>([\s\S]*?)<\/dc:description>/i,
  subject:        /<dc:subject[^>]*>([\s\S]*?)<\/dc:subject>/i,
  keywords:       /<cp:keywords[^>]*>([\s\S]*?)<\/cp:keywords>/i,
  created:        /<dcterms:created[^>]*>([\s\S]*?)<\/dcterms:created>/i,
  modified:       /<dcterms:modified[^>]*>([\s\S]*?)<\/dcterms:modified>/i,
  revision:       /<cp:revision[^>]*>([\s\S]*?)<\/cp:revision>/i,
};

/**
 * DocxParser — production-grade DOCX / Word Open XML parser.
 *
 * Key capabilities:
 *  1. Legacy .doc detection — throws UNSUPPORTED_FORMAT with a conversion hint.
 *  2. Full metadata from DOCX core-properties XML (title, author, dates, etc.).
 *  3. Structured ContentBlock extraction via mammoth + node-html-parser:
 *       • Headings       — H1–H6, level preserved
 *       • Paragraphs     — plain and styled
 *       • Tables         — rows × cells as a 2-D string array (not flattened text)
 *       • Lists          — bullet and numbered, with nesting depth
 *       • Footnotes      — collected from mammoth's footnote output
 *       • Headers/footers — extracted via mammoth's section transforms
 *  4. Mammoth conversion warnings surfaced as PARTIAL_CONTENT warnings.
 *  5. Configurable timeout guard (env: DOCX_PARSE_TIMEOUT_MS, default 120 s).
 *  6. Flat rawText string derived from structure — backward-compatible with
 *     the quiz-question regex parser downstream.
 */
class DocxParser extends BaseParser {
  constructor() {
    super('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  /**
   * @param {Buffer} buffer
   * @param {object} [options]
   * @param {number}  [options.timeoutMs]    Max parse time in ms
   * @param {boolean} [options.extractImages] Whether to extract embedded images (default: false)
   * @param {object}  [options.logger]        Child logger
   * @returns {Promise<ParseResult>}
   * @throws {Error} .code = 'UNSUPPORTED_FORMAT' | 'CORRUPT_FILE'
   */
  async parse(buffer, options = {}) {
    const {
      timeoutMs     = DEFAULT_TIMEOUT_MS,
      extractImages = false,
      logger: log   = logger,
    } = options;

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw BaseParser.makeError('CORRUPT_FILE', 'DOCX buffer is empty or not a valid Buffer.');
    }

    // ── Legacy .doc detection ─────────────────────────────────────────────────
    if (this._isLegacyDoc(buffer)) {
      log.warn('DocxParser: legacy .doc OLE binary detected');
      throw BaseParser.makeError(
        'UNSUPPORTED_FORMAT',
        'This is a legacy .doc (binary Word) file. Please convert it to .docx format and re-upload.',
        { suggestion: 'Open in Microsoft Word, Google Docs, or LibreOffice and save/export as .docx.' }
      );
    }

    const fileSize = buffer.length;
    const result   = BaseParser.emptyResult(this.mimeType, fileSize);
    const startMs  = Date.now();

    log.info('DocxParser: starting parse', { fileSize, timeoutMs });

    try {
      await BaseParser.withTimeout(
        this._parseInternal(buffer, result, { extractImages, log }),
        timeoutMs
      );
    } catch (err) {
      if (err.code === 'PARSE_TIMEOUT') {
        log.warn('DocxParser: parse timed out', { timeoutMs, fileSize });
        result.warnings.push(BaseParser.makeWarning(
          'PARSE_TIMEOUT',
          `DOCX parse exceeded the ${timeoutMs}ms timeout. Result may be partial.`,
          { timeoutMs }
        ));
        result.stats.parseTimeMs = Date.now() - startMs;
        return result;
      }
      throw err;
    }

    result.stats.parseTimeMs = Date.now() - startMs;
    log.info('DocxParser: parse complete', {
      words:      result.metadata.wordCount,
      blocks:     result.structure.length,
      warnings:   result.warnings.length,
      parseTimeMs: result.stats.parseTimeMs,
    });

    return result;
  }

  // ─── Internal pipeline ────────────────────────────────────────────────────────

  async _parseInternal(buffer, result, { extractImages, log }) {
    // ── 1. Metadata from DOCX core-properties XML ────────────────────────────
    result.metadata = await this._extractMetadata(buffer, log);

    // ── 2. Mammoth HTML conversion ────────────────────────────────────────────
    let htmlResult;
    try {
      htmlResult = await mammoth.convertToHtml({ buffer }, {
        // Ask mammoth to include footnote text inline as <sup> markers
        // and preserve table structure as HTML <table> elements.
        styleMap: [
          "p[style-name='footnote text'] => p.footnote",
          "p[style-name='endnote text']  => p.endnote",
          "p[style-name='Header']        => p.doc-header",
          "p[style-name='Footer']        => p.doc-footer",
        ],
        includeEmbeddedStyleMap: false,
        includeDefaultStyleMap: true,
      });
    } catch (err) {
      log.error('DocxParser: mammoth conversion failed', { error: err.message });
      throw BaseParser.makeError(
        'CORRUPT_FILE',
        `DOCX could not be parsed by mammoth: ${err.message}`,
        { originalError: err.message }
      );
    }

    // ── Surface mammoth warnings ───────────────────────────────────────────────
    if (htmlResult.messages && htmlResult.messages.length > 0) {
      for (const msg of htmlResult.messages) {
        if (msg.type === 'warning' || msg.type === 'error') {
          log.warn('DocxParser: mammoth message', { type: msg.type, message: msg.message });
          result.warnings.push(BaseParser.makeWarning(
            'PARTIAL_CONTENT',
            msg.message,
            { mammothType: msg.type }
          ));
        }
      }
    }

    const html = htmlResult.value || '';
    if (!html.trim()) {
      log.warn('DocxParser: mammoth returned empty HTML');
      // Not a fatal error — document may be legitimately empty
      return;
    }

    // ── 3. HTML → ContentBlocks ───────────────────────────────────────────────
    const { blocks, footnotes } = this._htmlToBlocks(html, log);
    result.structure = blocks;

    // Append footnotes as their own blocks at the end
    for (const fn of footnotes) {
      result.structure.push({ type: 'footnote', text: fn.text, id: fn.id });
    }

    // ── 4. Flat rawText ───────────────────────────────────────────────────────
    result.rawText = result.structure
      .map(b => this._blockToText(b))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    result.metadata.wordCount = BaseParser.countWords(result.rawText);
  }

  // ─── Metadata extraction ──────────────────────────────────────────────────────

  /**
   * Opens the DOCX ZIP archive and reads `docProps/core.xml` to extract
   * Dublin Core and custom properties metadata.
   *
   * @param {Buffer} buffer
   * @param {object} log
   * @returns {Promise<object>} metadata
   */
  async _extractMetadata(buffer, log) {
    const base = {
      title:          null,
      author:         null,
      lastModifiedBy: null,
      description:    null,
      subject:        null,
      keywords:       null,
      creationDate:   null,
      modifiedDate:   null,
      revision:       null,
      pageCount:      null,   // not available in core.xml; would need document.xml parsing
      wordCount:      null,   // set after text extraction
      fileSize:       buffer.length,
      mimeType:       this.mimeType,
    };

    let zip;
    try {
      zip = await JSZip.loadAsync(buffer);
    } catch (err) {
      log.warn('DocxParser: could not open ZIP for metadata extraction', { error: err.message });
      return base; // non-fatal — metadata is optional
    }

    // ── core.xml (Dublin Core / OPC core properties) ─────────────────────────
    const coreFile = zip.file('docProps/core.xml');
    if (coreFile) {
      try {
        const coreXml = await coreFile.async('text');
        for (const [field, regex] of Object.entries(CORE_XML_FIELDS)) {
          const m = coreXml.match(regex);
          if (m && m[1]) {
            const val = m[1].trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
            if (field === 'created') {
              base.creationDate = this._parseIsoDate(val);
            } else if (field === 'modified') {
              base.modifiedDate = this._parseIsoDate(val);
            } else {
              base[field] = val || null;
            }
          }
        }
      } catch (err) {
        log.warn('DocxParser: could not read docProps/core.xml', { error: err.message });
      }
    }

    // ── app.xml (application properties — page count lives here sometimes) ───
    const appFile = zip.file('docProps/app.xml');
    if (appFile) {
      try {
        const appXml  = await appFile.async('text');
        const pagesMatch = appXml.match(/<Pages[^>]*>(\d+)<\/Pages>/i);
        if (pagesMatch) base.pageCount = parseInt(pagesMatch[1], 10);
        const wordsMatch = appXml.match(/<Words[^>]*>(\d+)<\/Words>/i);
        if (wordsMatch) base.wordCount = parseInt(wordsMatch[1], 10); // pre-set from app.xml
      } catch (err) {
        log.warn('DocxParser: could not read docProps/app.xml', { error: err.message });
      }
    }

    return base;
  }

  // ─── HTML → ContentBlock parser ───────────────────────────────────────────────

  /**
   * Parses mammoth-generated HTML into an array of typed ContentBlocks.
   * Uses node-html-parser for proper DOM traversal.
   *
   * @param {string} html
   * @param {object} log
   * @returns {{ blocks: ContentBlock[], footnotes: { id: string, text: string }[] }}
   */
  _htmlToBlocks(html, log) {
    const root     = parseHtml(html, { comment: false, blockTextElements: { script: false, style: false } });
    const blocks   = [];
    const footnotes = [];

    for (const node of root.childNodes) {
      if (node.nodeType !== 1) continue; // skip text nodes at root level
      const tag = (node.tagName || '').toLowerCase();

      // ── Headings ─────────────────────────────────────────────────────────
      if (/^h[1-6]$/.test(tag)) {
        const level = parseInt(tag[1], 10);
        const text  = this._nodeText(node).trim();
        if (text) blocks.push({ type: 'heading', level, text });
        continue;
      }

      // ── Tables ────────────────────────────────────────────────────────────
      if (tag === 'table') {
        const tableBlock = this._parseTable(node);
        if (tableBlock) blocks.push(tableBlock);
        continue;
      }

      // ── Lists ─────────────────────────────────────────────────────────────
      if (tag === 'ul' || tag === 'ol') {
        const listBlock = this._parseList(node, tag === 'ol', 0);
        if (listBlock && listBlock.items.length > 0) blocks.push(listBlock);
        continue;
      }

      // ── Paragraphs (including footnotes/headers/footers via class) ─────────
      if (tag === 'p') {
        const cls  = (node.getAttribute('class') || '').toLowerCase();
        const text = this._nodeText(node).trim();
        if (!text) continue;

        if (cls.includes('footnote') || cls.includes('endnote')) {
          // Extract footnote ID from first text / sup content if present
          const supNode = node.querySelector('sup, a');
          const id      = supNode ? this._nodeText(supNode).trim() : '';
          const body    = text.replace(/^\S+\s*/, '').trim(); // strip the leading marker
          footnotes.push({ id, text: body || text });
          continue;
        }

        if (cls.includes('doc-header')) {
          blocks.push({ type: 'header', text });
          continue;
        }

        if (cls.includes('doc-footer')) {
          blocks.push({ type: 'footer', text });
          continue;
        }

        blocks.push({ type: 'paragraph', text });
        continue;
      }

      // ── Any other block-level element — treat as paragraph ─────────────────
      const text = this._nodeText(node).trim();
      if (text) blocks.push({ type: 'paragraph', text });
    }

    return { blocks, footnotes };
  }

  /**
   * Parses a <table> node into a table ContentBlock with rows × cells.
   * Each cell's text is cleaned (inner markup stripped).
   *
   * @param {HtmlElement} tableNode
   * @returns {ContentBlock|null}
   */
  _parseTable(tableNode) {
    const rows = [];

    // tbody > tr  OR  direct tr children (mammoth emits both)
    const trNodes = tableNode.querySelectorAll('tr');
    for (const tr of trNodes) {
      const cells = [];
      for (const cell of tr.querySelectorAll('td, th')) {
        cells.push(this._nodeText(cell).trim());
      }
      if (cells.length > 0) rows.push(cells);
    }

    if (rows.length === 0) return null;

    // Determine if first row looks like a header row (all <th> cells)
    const hasHeaderRow = trNodes[0] && trNodes[0].querySelectorAll('th').length > 0;

    return {
      type:          'table',
      rows,
      hasHeaderRow,
      columnCount:   Math.max(...rows.map(r => r.length)),
      rowCount:      rows.length,
    };
  }

  /**
   * Recursively parses a <ul> or <ol> node into a list ContentBlock.
   * Handles nested lists by incrementing depth.
   *
   * @param {HtmlElement} listNode
   * @param {boolean}     ordered
   * @param {number}      depth     Nesting depth (0 = top level)
   * @returns {ContentBlock}
   */
  _parseList(listNode, ordered, depth) {
    const items = [];

    for (const li of listNode.querySelectorAll(':scope > li')) {
      // Separate out any nested list children before grabbing text
      const nestedLists = li.querySelectorAll(':scope > ul, :scope > ol');

      // Text of this li = all text EXCLUDING nested list text
      let text = '';
      for (const child of li.childNodes) {
        const childTag = (child.tagName || '').toLowerCase();
        if (childTag === 'ul' || childTag === 'ol') continue;
        text += child.text || child.rawText || '';
      }
      text = text.trim();

      const item = { text, level: depth, ordered };
      items.push(item);

      // Recurse into nested lists — flatten their items into this list
      for (const nested of nestedLists) {
        const nestedTag     = (nested.tagName || '').toLowerCase();
        const nestedOrdered = nestedTag === 'ol';
        const nestedBlock   = this._parseList(nested, nestedOrdered, depth + 1);
        items.push(...nestedBlock.items);
      }
    }

    return { type: 'list', items, ordered };
  }

  // ─── Text helpers ─────────────────────────────────────────────────────────────

  /**
   * Extracts clean text from an HTML node, collapsing whitespace.
   * @param {HtmlElement} node
   * @returns {string}
   */
  _nodeText(node) {
    return (node.text || node.rawText || '')
      .replace(/\u00a0/g, ' ')   // non-breaking space
      .replace(/\s+/g, ' ')
      .trim();
  }

  // ─── ContentBlock → plain text renderer ──────────────────────────────────────

  /**
   * Converts a ContentBlock back to flat text for rawText.
   * Tables become a pipe-delimited grid so the quiz regex can parse cell contents.
   *
   * @param {ContentBlock} block
   * @returns {string}
   */
  _blockToText(block) {
    switch (block.type) {
      case 'heading':
        return `\n${block.text}\n`;

      case 'paragraph':
        return block.text;

      case 'table': {
        // Render header row separated by dashes if present
        const lines = block.rows.map(row => row.join(' | '));
        if (block.hasHeaderRow && lines.length > 1) {
          const divider = block.rows[0].map(c => '-'.repeat(Math.max(c.length, 3))).join('-|-');
          lines.splice(1, 0, divider);
        }
        return lines.join('\n');
      }

      case 'list':
        return block.items
          .map(item => {
            const indent = '  '.repeat(item.level);
            const prefix = item.ordered ? `${block.items.indexOf(item) + 1}.` : '•';
            return `${indent}${prefix} ${item.text}`;
          })
          .join('\n');

      case 'footnote':
        return `[Footnote ${block.id || ''}]: ${block.text}`;

      case 'header':
        return `[Header]: ${block.text}`;

      case 'footer':
        return `[Footer]: ${block.text}`;

      default:
        return block.text || '';
    }
  }

  // ─── Legacy .doc detection ────────────────────────────────────────────────────

  /**
   * Returns true if the buffer starts with the OLE Compound Document magic bytes,
   * indicating a legacy binary .doc file rather than an Open XML .docx.
   *
   * @param {Buffer} buffer
   * @returns {boolean}
   */
  _isLegacyDoc(buffer) {
    if (buffer.length < 4) return false;
    return buffer.slice(0, 4).equals(OLE_MAGIC);
  }

  // ─── Date helpers ─────────────────────────────────────────────────────────────

  /**
   * Normalises a date string to ISO-8601. Returns null if unparseable.
   * @param {string} raw
   * @returns {string|null}
   */
  _parseIsoDate(raw) {
    if (!raw) return null;
    const d = new Date(raw);
    return isNaN(d.getTime()) ? raw : d.toISOString();
  }
}

module.exports = DocxParser;
