/**
 * QuizX Smart Department Detection & Normalization Engine
 * 
 * Production-grade normalization, centralized aliases, compound/specialization
 * detection, and fuzzy matching with configurable confidence threshold.
 * 
 * Supports the 8 Canonical Departments:
 * CSE, AIML, DS, IT, CS, ME, CIVIL, ECE
 */

export const CANONICAL_DEPARTMENTS = {
  CSE: {
    code: 'CSE',
    name: 'Computer Science Engineering',
    category: 'Engineering'
  },
  AIML: {
    code: 'AIML',
    name: 'Artificial Intelligence and Machine Learning',
    category: 'Engineering'
  },
  DS: {
    code: 'DS',
    name: 'Data Science',
    category: 'Engineering'
  },
  IT: {
    code: 'IT',
    name: 'Information Technology',
    category: 'Engineering'
  },
  CS: {
    code: 'CS',
    name: 'Computer Science',
    category: 'Computer Science'
  },
  ME: {
    code: 'ME',
    name: 'Mechanical Engineering',
    category: 'Engineering'
  },
  CIVIL: {
    code: 'CIVIL',
    name: 'Civil Engineering',
    category: 'Engineering'
  },
  ECE: {
    code: 'ECE',
    name: 'Electronics and Communication Engineering',
    category: 'Engineering'
  }
};

export const CANONICAL_CODES = Object.keys(CANONICAL_DEPARTMENTS);

export const FUZZY_MATCH_THRESHOLD = 0.75;
export const SUGGESTION_THRESHOLD = 0.60;

/**
 * Words that on their own are too ambiguous or generic to assign a department.
 */
const AMBIGUOUS_WORDS = new Set([
  '',
  'hello',
  'developer',
  'computer',
  'science',
  'engineering',
  'ai',
  'machine',
  'random',
  'branch',
  'random branch',
  'dept',
  'department',
  'student',
  'test',
  'btech',
  'degree',
  'general',
  'education',
  'college'
]);

/**
 * Normalizes free-text department input string.
 * Handles casing, extra whitespace, dots, dashes, slashes, and common separators.
 */
export function normalizeText(input) {
  if (!input || typeof input !== 'string') return '';

  let text = input.trim().toLowerCase();
  if (!text) return '';

  // Handle single-letter acronym patterns with dots/dashes/slashes like c.s.e, c-s-e, c/s/e, a.i.m.l
  if (/^[a-z]([./\-][a-z])+[./\-]?$/i.test(text)) {
    return text.replace(/[./\-]/g, '');
  }

  // Replace & and + with ' and '
  text = text.replace(/[&+]/g, ' and ');

  // Replace punctuation characters with spaces
  text = text.replace(/[^a-z0-9]/g, ' ');

  // Collapse multiple spaces
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}

/**
 * Levenshtein distance between two strings
 */
export function levenshteinDistance(s1, s2) {
  if (s1 === s2) return 0;
  if (!s1.length) return s2.length;
  if (!s2.length) return s1.length;

  const m = s1.length;
  const n = s2.length;
  const prevRow = new Array(n + 1);
  const currRow = new Array(n + 1);

  for (let j = 0; j <= n; j++) prevRow[j] = j;

  for (let i = 1; i <= m; i++) {
    currRow[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      currRow[j] = Math.min(
        currRow[j - 1] + 1,       // insertion
        prevRow[j] + 1,           // deletion
        prevRow[j - 1] + cost     // substitution
      );
    }
    for (let j = 0; j <= n; j++) prevRow[j] = currRow[j];
  }

  return prevRow[n];
}

/**
 * Calculates similarity ratio between 0.0 and 1.0 using Levenshtein distance
 */
export function calculateSimilarity(s1, s2) {
  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 1.0;
  const dist = levenshteinDistance(s1, s2);
  return (maxLen - dist) / maxLen;
}

/**
 * Comprehensive centralized department alias dictionary
 */
export const DEPARTMENT_ALIASES = {
  CSE: [
    'cse',
    'computer science engineering',
    'computer science and engineering',
    'computer science engg',
    'computer science eng',
    'computer science engineering branch',
    'computer science engineering dept',
    'computer science engineering department',
    'cs engineering',
    'cs engg',
    'cs eng',
    'comp science engineering',
    'comp sci engineering',
    'computer sci engineering',
    'computer science and engg',
    'computer science and eng',
    // Common misspellings
    'computer scince engineering',
    'computer sciene engineering',
    'computr science engineering',
    'computer science enginering',
    'computer scince engg',
    'computr science and engineering',
    'computer science and enginering',
    'computer science engeneering'
  ],

  AIML: [
    'aiml',
    'ai ml',
    'ai and ml',
    'ai ml engineering',
    'ai and ml engineering',
    'ai and machine learning',
    'ai machine learning',
    'artificial intelligence and machine learning',
    'artificial intelligence machine learning',
    'artificial intelligence and machine learning engineering',
    'artificial intelligence machine learning engineering',
    'artificial intelligence and ml',
    'artificial intelligence machine learning branch',
    'artificial intelligence',
    'machine learning and artificial intelligence',
    'machine learning',
    // Common misspellings
    'artifical intelligence and machine learning',
    'artificial inteligence and machine learning',
    'artificial intelligence and machin learning',
    'artifical intelligance machine learning',
    'artificial intelligence machine leearning',
    'artifical intelligence',
    'artifical intelligence machine learning',
    'artifical intelligence and ml',
    'artificial inteligence'
  ],

  DS: [
    'ds',
    'data science',
    'datascience',
    'data science engineering',
    'data science branch',
    'data sciences',
    'data science dept',
    'data science department',
    'data sci',
    'data science engg',
    'data science eng',
    'data analytics',
    // Common misspellings
    'data scince',
    'data sciense',
    'data sciene',
    'data sceince',
    'data scince engineering',
    'data science enginering',
    'data scince engg'
  ],

  IT: [
    'it',
    'information technology',
    'information technology engineering',
    'information technology branch',
    'information technology dept',
    'information technology department',
    'information tech',
    'info technology',
    'info tech',
    'it engineering',
    'it engg',
    'it eng',
    // Common misspellings
    'informtion technology',
    'information technlogy',
    'information technolgy',
    'informtion technlogy'
  ],

  CS: [
    'cs',
    'computer science',
    'computerscience',
    'computer science branch',
    'computer science department',
    'computer science dept',
    'computer sci',
    'comp science',
    'cs department',
    'cs dept',
    'cs branch',
    // Common misspellings
    'computer scince',
    'computer sciense',
    'computer sciene',
    'computr science',
    'computer sience'
  ],

  ME: [
    'me',
    'mechanical',
    'mechanical engineering',
    'mechanical engg',
    'mechanical eng',
    'mechanical engineering branch',
    'mechanical engineering department',
    'mechanical dept',
    'mechanical department',
    'mech',
    'mech engineering',
    'mech engg',
    'mech eng',
    // Common misspellings
    'mechanial',
    'mechanicle',
    'mechanicl',
    'mechanical enginering',
    'mechanical engeneering',
    'mechanial engineering',
    'mechanic engineering'
  ],

  CIVIL: [
    'civil',
    'civil engineering',
    'civil engg',
    'civil eng',
    'civil engineering branch',
    'civil engineering department',
    'civil dept',
    'civil department',
    // Common misspellings
    'civl',
    'cvil',
    'civil enginering',
    'civil engeneering',
    'civil enginerring',
    'civl engineering',
    'cvil engineering'
  ],

  ECE: [
    'ece',
    'electronics and communication engineering',
    'electronics and communication engg',
    'electronics and communication eng',
    'electronics communication engineering',
    'electronics communication',
    'electronics and communication',
    'ec engineering',
    'ec engg',
    'ec eng',
    'electronics engineering',
    'communication engineering',
    'ece department',
    'ece dept',
    'ece branch',
    // Common misspellings
    'electronics and comunication engineering',
    'electronic and communication engineering',
    'electronics and communicaton engineering',
    'electonics and communication engineering',
    'electronics comunication engineering',
    'electronics comunication engg'
  ]
};

/**
 * Specialization identification definitions.
 * When present alongside a parent branch (e.g. CSE - AIML, Computer Science Engineering Data Science),
 * the specialization takes strict precedence over the parent branch.
 */
const SPECIALIZATION_RULES = [
  {
    code: 'AIML',
    exactPhrases: [
      'aiml',
      'ai ml',
      'ai and ml',
      'artificial intelligence and machine learning',
      'artificial intelligence machine learning',
      'ai and machine learning',
      'ai machine learning',
      'artificial intelligence',
      'machine learning'
    ],
    misspellings: [
      'artifical intelligence and machine learning',
      'artifical intelligence machine learning',
      'artificial inteligence machine learning',
      'artifical intelligence',
      'artifical intelligance'
    ]
  },
  {
    code: 'DS',
    exactPhrases: [
      'ds',
      'data science',
      'data sciences',
      'data science engineering',
      'data sci',
      'data analytics'
    ],
    misspellings: [
      'data scince',
      'data sciense',
      'data sciene',
      'data sceince'
    ]
  }
];

/**
 * Checks for compound parent + specialization or trailing canonical code.
 * Examples:
 *   "Computer Science Engineering - AIML" -> AIML
 *   "CSE DS" -> DS
 *   "CSE - AI ML" -> AIML
 *   "Computer Science Engineering Data Science" -> DS
 *   "Computer Science - CS" -> CS
 *   "Mechanical Engineering - ME" -> ME
 */
function detectCompoundSpecialization(normalized) {
  // Check if string contains parent indicators (e.g. cse, cs, computer science, etc.)
  const hasParentIndicator = (
    normalized.includes('computer science') ||
    normalized.includes('cse') ||
    normalized.includes('cs') ||
    normalized.includes('engineering') ||
    normalized.includes('tech')
  );

  // 1. Check strong specialization rules
  for (const rule of SPECIALIZATION_RULES) {
    // Check if the input ends with or contains the exact specialization phrase as a token/phrase
    for (const phrase of rule.exactPhrases) {
      if (phrase.length <= 4) {
        // Short token like 'aiml', 'ds' must appear as a distinct word or at the end
        const wordRegex = new RegExp(`(^|\\s)${phrase}(\\s|$)`);
        if (wordRegex.test(normalized)) {
          // If combined with parent or on its own
          return {
            code: rule.code,
            name: CANONICAL_DEPARTMENTS[rule.code].name,
            confidence: 0.98,
            matchedBy: 'compound_specialization'
          };
        }
      } else {
        if (normalized.includes(phrase)) {
          return {
            code: rule.code,
            name: CANONICAL_DEPARTMENTS[rule.code].name,
            confidence: 0.98,
            matchedBy: 'compound_specialization'
          };
        }
      }
    }

    // Check misspellings inside compound input
    for (const misspelling of rule.misspellings) {
      if (normalized.includes(misspelling)) {
        return {
          code: rule.code,
          name: CANONICAL_DEPARTMENTS[rule.code].name,
          confidence: 0.95,
          matchedBy: 'compound_specialization'
        };
      }
    }
  }

  // 2. Trailing canonical code indicator, e.g. "Computer Science - CS", "Mechanical Engineering ME"
  if (hasParentIndicator) {
    const tokens = normalized.split(' ');
    const lastToken = tokens[tokens.length - 1].toUpperCase();
    if (CANONICAL_CODES.includes(lastToken) && tokens.length > 1) {
      return {
        code: lastToken,
        name: CANONICAL_DEPARTMENTS[lastToken].name,
        confidence: 0.96,
        matchedBy: 'trailing_canonical'
      };
    }
  }

  return null;
}

/**
 * Checks for exact canonical code match.
 */
function detectExactCanonicalCode(normalized) {
  const upper = normalized.toUpperCase();
  if (CANONICAL_CODES.includes(upper)) {
    return {
      code: upper,
      name: CANONICAL_DEPARTMENTS[upper].name,
      confidence: 1.0,
      matchedBy: 'canonical'
    };
  }

  // Check punctuation-stripped match (e.g. c.s.e -> cse, a.i.m.l -> aiml)
  const compact = normalized.replace(/[^a-z0-9]/g, '').toUpperCase();
  if (CANONICAL_CODES.includes(compact)) {
    return {
      code: compact,
      name: CANONICAL_DEPARTMENTS[compact].name,
      confidence: 1.0,
      matchedBy: 'canonical'
    };
  }

  return null;
}

/**
 * Checks exact alias match from DEPARTMENT_ALIASES dictionary.
 */
function detectExactAlias(normalized) {
  // Specific check to preserve CS vs CSE distinction:
  // If the normalized input contains 'engineering' or 'engg' or 'eng' with 'computer science' or 'cs' word, it maps to CSE
  const hasEngineeringWord = /\b(engineering|engg|eng)\b/.test(normalized);
  const hasCsWord = /\bcs\b/.test(normalized);
  const hasCompSciWord = normalized.includes('computer science') || normalized.includes('comp sci');

  if (hasEngineeringWord && (hasCompSciWord || hasCsWord)) {
    return {
      code: 'CSE',
      name: CANONICAL_DEPARTMENTS.CSE.name,
      confidence: 0.99,
      matchedBy: 'alias'
    };
  }

  // Check alias list for each department
  for (const [code, aliases] of Object.entries(DEPARTMENT_ALIASES)) {
    if (aliases.includes(normalized)) {
      return {
        code,
        name: CANONICAL_DEPARTMENTS[code].name,
        confidence: 0.98,
        matchedBy: 'alias'
      };
    }
  }

  return null;
}

/**
 * Performs fuzzy matching against all department aliases.
 * Respects specialization overrides and guards against short/ambiguous strings.
 */
function detectFuzzyMatch(normalized) {
  // Guard: Do not fuzzy match very short inputs to avoid false positives
  if (normalized.length < 4) {
    return null;
  }

  let bestMatch = null;
  let highestScore = 0;

  // Before matching parent aliases, check if specialization exists via fuzzy substring
  // e.g. "computer science engineering artifical intelligence machine learning"
  for (const rule of SPECIALIZATION_RULES) {
    for (const phrase of [...rule.exactPhrases, ...rule.misspellings]) {
      if (phrase.length >= 6) {
        // Check if normalized contains words that are closely similar to the specialization
        const words = normalized.split(' ');
        const phraseWords = phrase.split(' ');
        if (words.length >= phraseWords.length) {
          // Slide window of length phraseWords.length
          for (let i = 0; i <= words.length - phraseWords.length; i++) {
            const windowText = words.slice(i, i + phraseWords.length).join(' ');
            const sim = calculateSimilarity(windowText, phrase);
            if (sim >= FUZZY_MATCH_THRESHOLD && sim > highestScore) {
              highestScore = sim;
              bestMatch = {
                code: rule.code,
                name: CANONICAL_DEPARTMENTS[rule.code].name,
                confidence: Number(sim.toFixed(2)),
                matchedBy: 'fuzzy_specialization'
              };
            }
          }
        }
      }
    }
  }

  if (bestMatch && highestScore >= FUZZY_MATCH_THRESHOLD) {
    return bestMatch;
  }

  // Full-string fuzzy comparison against all department aliases
  for (const [code, aliases] of Object.entries(DEPARTMENT_ALIASES)) {
    for (const alias of aliases) {
      // Avoid comparing very short aliases to longer strings
      if (alias.length < 4 && normalized.length >= 4) continue;

      const sim = calculateSimilarity(normalized, alias);
      if (sim > highestScore) {
        highestScore = sim;
        bestMatch = {
          code,
          name: CANONICAL_DEPARTMENTS[code].name,
          confidence: Number(sim.toFixed(2)),
          matchedBy: 'fuzzy'
        };
      }
    }
  }

  return { match: bestMatch, score: highestScore };
}

/**
 * Main Detection Function: Converts free-text user input into standardized canonical department code.
 * 
 * Flow:
 * 1. Normalize input
 * 2. Filter ambiguous/blacklisted words
 * 3. Exact Canonical Code Check (e.g. CSE, DS, IT, CS, CIVIL, etc.)
 * 4. Compound / Specialization Override (e.g. CSE AIML -> AIML, CSE DS -> DS)
 * 5. Exact Alias Match from centralized registry
 * 6. Fuzzy Match with Confidence Threshold
 * 7. Return Result or Unknown
 * 
 * @param {string} input - Raw user input from department field
 * @returns {Object} Detection result { code, name, confidence, matchedBy, suggestion }
 */
export function detectDepartment(input) {
  if (!input || typeof input !== 'string') {
    return { code: null, name: null, confidence: 0, matchedBy: null, suggestion: null };
  }

  const normalized = normalizeText(input);

  if (!normalized || AMBIGUOUS_WORDS.has(normalized) || /^\d+$/.test(normalized)) {
    return { code: null, name: null, confidence: 0, matchedBy: null, suggestion: null };
  }

  // 1. Exact Canonical Code
  const exactCode = detectExactCanonicalCode(normalized);
  if (exactCode) return { ...exactCode, suggestion: null };

  // 2. Compound Department + Specialization Detection (Priority override)
  const compoundMatch = detectCompoundSpecialization(normalized);
  if (compoundMatch) return { ...compoundMatch, suggestion: null };

  // 3. Exact Alias Match
  const aliasMatch = detectExactAlias(normalized);
  if (aliasMatch) return { ...aliasMatch, suggestion: null };

  // 4. Fuzzy Match
  const fuzzyResult = detectFuzzyMatch(normalized);
  if (fuzzyResult) {
    if (fuzzyResult.code) {
      // Direct fuzzy specialization hit
      return { ...fuzzyResult, suggestion: null };
    }

    const { match, score } = fuzzyResult;
    if (match && score >= FUZZY_MATCH_THRESHOLD) {
      return { ...match, suggestion: null };
    }

    // Moderate confidence suggestion
    if (match && score >= SUGGESTION_THRESHOLD) {
      return {
        code: null,
        name: null,
        confidence: Number(score.toFixed(2)),
        matchedBy: null,
        suggestion: match
      };
    }
  }

  // 5. Unrecognized
  return {
    code: null,
    name: null,
    confidence: 0,
    matchedBy: null,
    suggestion: null
  };
}
