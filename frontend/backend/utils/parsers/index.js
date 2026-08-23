'use strict';

/**
 * Parser Registry — maps MIME type strings to parser instances.
 *
 * Adding a new format:
 *   1. Create a class in this directory extending BaseParser
 *   2. Add one line to REGISTRY below
 *   3. Done — no other files need to change
 *
 * Usage:
 *   const { getParser } = require('./parsers');
 *   const parser = getParser('application/pdf');
 *   const result = await parser.parse(buffer, options);
 */

const PdfParser  = require('./PdfParser');
const DocxParser = require('./DocxParser');

/**
 * Maps known MIME types (and common aliases) to their parser constructor.
 * Values are constructor functions, not instances — parsers are stateless
 * so we create a fresh instance per call to avoid any state leakage between requests.
 */
const REGISTRY = {
  // ── PDF ───────────────────────────────────────────────────────────────────
  'application/pdf': PdfParser,

  // ── DOCX (Open XML) ───────────────────────────────────────────────────────
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': DocxParser,
  'application/docx': DocxParser,

  // ── Legacy .doc — DocxParser handles it and throws UNSUPPORTED_FORMAT ─────
  'application/msword': DocxParser,
  'application/doc':    DocxParser,
};

/**
 * Returns a fresh parser instance for the given MIME type, or null if unsupported.
 *
 * @param {string} mimeType
 * @returns {BaseParser|null}
 */
function getParser(mimeType) {
  if (!mimeType || typeof mimeType !== 'string') return null;

  // Normalise to lowercase and strip charset/boundary suffixes
  const normalised = mimeType.toLowerCase().split(';')[0].trim();

  // Direct lookup first
  const ParserClass = REGISTRY[normalised];
  if (ParserClass) return new ParserClass();

  // Fuzzy matching for common MIME aliases not in the registry
  if (normalised.includes('pdf')) return new PdfParser();
  if (
    normalised.includes('wordprocessingml') ||
    normalised.includes('docx') ||
    normalised.includes('msword')
  ) return new DocxParser();

  return null;
}

/**
 * Returns an array of all supported MIME types.
 * @returns {string[]}
 */
function getSupportedTypes() {
  return Object.keys(REGISTRY);
}

module.exports = { getParser, getSupportedTypes };
