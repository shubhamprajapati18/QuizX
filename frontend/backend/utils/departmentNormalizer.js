/**
 * QuizX Smart Department Detection & Normalization Engine (Backend CommonJS)
 * 
 * Supports the 8 Canonical Departments:
 * CSE, AIML, DS, IT, CS, ME, CIVIL, ECE
 */

const CANONICAL_DEPARTMENTS = {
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

const CANONICAL_CODES = Object.keys(CANONICAL_DEPARTMENTS);
const FUZZY_MATCH_THRESHOLD = 0.75;
const SUGGESTION_THRESHOLD = 0.60;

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

function normalizeText(input) {
  if (!input || typeof input !== 'string') return '';

  let text = input.trim().toLowerCase();
  if (!text) return '';

  if (/^[a-z]([./\-][a-z])+[./\-]?$/i.test(text)) {
    return text.replace(/[./\-]/g, '');
  }

  text = text.replace(/[&+]/g, ' and ');
  text = text.replace(/[^a-z0-9]/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}

function levenshteinDistance(s1, s2) {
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
        currRow[j - 1] + 1,
        prevRow[j] + 1,
        prevRow[j - 1] + cost
      );
    }
    for (let j = 0; j <= n; j++) prevRow[j] = currRow[j];
  }

  return prevRow[n];
}

function calculateSimilarity(s1, s2) {
  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 1.0;
  const dist = levenshteinDistance(s1, s2);
  return (maxLen - dist) / maxLen;
}

const DEPARTMENT_ALIASES = {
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
    'electronics & communication engineering',
    'electronics and communication engg',
    'electronics & communication engg',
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
    'electronics and comunication engineering',
    'electronic and communication engineering',
    'electronics and communicaton engineering',
    'electonics and communication engineering',
    'electronics comunication engineering',
    'electronics comunication engg'
  ]
};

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

function detectCompoundSpecialization(normalized) {
  const hasParentIndicator = (
    normalized.includes('computer science') ||
    normalized.includes('cse') ||
    normalized.includes('cs') ||
    normalized.includes('engineering') ||
    normalized.includes('tech')
  );

  for (const rule of SPECIALIZATION_RULES) {
    for (const phrase of rule.exactPhrases) {
      if (phrase.length <= 4) {
        const wordRegex = new RegExp(`(^|\\s)${phrase}(\\s|$)`);
        if (wordRegex.test(normalized)) {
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

function detectExactAlias(normalized) {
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

function detectFuzzyMatch(normalized) {
  if (normalized.length < 4) {
    return null;
  }

  let bestMatch = null;
  let highestScore = 0;

  for (const rule of SPECIALIZATION_RULES) {
    for (const phrase of [...rule.exactPhrases, ...rule.misspellings]) {
      if (phrase.length >= 6) {
        const words = normalized.split(' ');
        const phraseWords = phrase.split(' ');
        if (words.length >= phraseWords.length) {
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

  for (const [code, aliases] of Object.entries(DEPARTMENT_ALIASES)) {
    for (const alias of aliases) {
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

function detectDepartment(input) {
  if (!input || typeof input !== 'string') {
    return { code: null, name: null, confidence: 0, matchedBy: null, suggestion: null };
  }

  const normalized = normalizeText(input);

  if (!normalized || AMBIGUOUS_WORDS.has(normalized) || /^\d+$/.test(normalized)) {
    return { code: null, name: null, confidence: 0, matchedBy: null, suggestion: null };
  }

  const exactCode = detectExactCanonicalCode(normalized);
  if (exactCode) return { ...exactCode, suggestion: null };

  const compoundMatch = detectCompoundSpecialization(normalized);
  if (compoundMatch) return { ...compoundMatch, suggestion: null };

  const aliasMatch = detectExactAlias(normalized);
  if (aliasMatch) return { ...aliasMatch, suggestion: null };

  const fuzzyResult = detectFuzzyMatch(normalized);
  if (fuzzyResult) {
    if (fuzzyResult.code) {
      return { ...fuzzyResult, suggestion: null };
    }

    const { match, score } = fuzzyResult;
    if (match && score >= FUZZY_MATCH_THRESHOLD) {
      return { ...match, suggestion: null };
    }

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

  return {
    code: null,
    name: null,
    confidence: 0,
    matchedBy: null,
    suggestion: null
  };
}

module.exports = {
  CANONICAL_DEPARTMENTS,
  CANONICAL_CODES,
  DEPARTMENT_ALIASES,
  FUZZY_MATCH_THRESHOLD,
  SUGGESTION_THRESHOLD,
  normalizeText,
  levenshteinDistance,
  calculateSimilarity,
  detectDepartment
};
