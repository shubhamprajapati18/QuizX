/**
 * Comprehensive Automated Test Suite for QuizX Department Normalizer
 * Run with: node frontend/scripts/test-department-normalizer.js
 */

import { detectDepartment, normalizeText } from '../src/utils/departmentNormalizer.js';

const TEST_CASES = [
  // 1. CANONICAL ABBREVIATIONS & CASING/PUNCTUATION
  { input: 'CSE', expected: 'CSE', desc: 'Canonical CSE exact' },
  { input: 'cse', expected: 'CSE', desc: 'Lowercase cse' },
  { input: 'Cse', expected: 'CSE', desc: 'Titlecase Cse' },
  { input: ' CSE ', expected: 'CSE', desc: 'Surrounding spaces CSE' },
  { input: 'C.S.E', expected: 'CSE', desc: 'Dotted C.S.E' },
  { input: 'C.S.E.', expected: 'CSE', desc: 'Dotted C.S.E. trailing dot' },
  { input: 'C-S-E', expected: 'CSE', desc: 'Hyphenated C-S-E' },
  { input: 'C/S/E', expected: 'CSE', desc: 'Slashed C/S/E' },

  { input: 'AIML', expected: 'AIML', desc: 'Canonical AIML exact' },
  { input: 'aiml', expected: 'AIML', desc: 'Lowercase aiml' },
  { input: 'Aiml', expected: 'AIML', desc: 'Titlecase Aiml' },
  { input: 'AI ML', expected: 'AIML', desc: 'AI ML with space' },
  { input: 'AI-ML', expected: 'AIML', desc: 'AI-ML with hyphen' },
  { input: 'AI/ML', expected: 'AIML', desc: 'AI/ML with slash' },
  { input: 'AI.ML', expected: 'AIML', desc: 'AI.ML with dot' },
  { input: 'A.I.M.L', expected: 'AIML', desc: 'A.I.M.L dotted' },
  { input: 'ai ml', expected: 'AIML', desc: 'ai ml lowercase' },

  { input: 'DS', expected: 'DS', desc: 'Canonical DS exact' },
  { input: 'ds', expected: 'DS', desc: 'Lowercase ds' },
  { input: 'Ds', expected: 'DS', desc: 'Titlecase Ds' },
  { input: 'D.S', expected: 'DS', desc: 'Dotted D.S' },
  { input: 'D-S', expected: 'DS', desc: 'Hyphenated D-S' },
  { input: 'D/S', expected: 'DS', desc: 'Slashed D/S' },

  { input: 'IT', expected: 'IT', desc: 'Canonical IT exact' },
  { input: 'it', expected: 'IT', desc: 'Lowercase it' },
  { input: 'It', expected: 'IT', desc: 'Titlecase It' },
  { input: 'I.T', expected: 'IT', desc: 'Dotted I.T' },
  { input: 'I-T', expected: 'IT', desc: 'Hyphenated I-T' },
  { input: 'I/T', expected: 'IT', desc: 'Slashed I/T' },

  { input: 'CS', expected: 'CS', desc: 'Canonical CS exact' },
  { input: 'cs', expected: 'CS', desc: 'Lowercase cs' },
  { input: 'Cs', expected: 'CS', desc: 'Titlecase Cs' },
  { input: 'C.S', expected: 'CS', desc: 'Dotted C.S' },
  { input: 'C-S', expected: 'CS', desc: 'Hyphenated C-S' },
  { input: 'C/S', expected: 'CS', desc: 'Slashed C/S' },

  { input: 'ME', expected: 'ME', desc: 'Canonical ME exact' },
  { input: 'me', expected: 'ME', desc: 'Lowercase me' },
  { input: 'Me', expected: 'ME', desc: 'Titlecase Me' },
  { input: 'M.E', expected: 'ME', desc: 'Dotted M.E' },
  { input: 'M-E', expected: 'ME', desc: 'Hyphenated M-E' },
  { input: 'M/E', expected: 'ME', desc: 'Slashed M/E' },

  { input: 'CIVIL', expected: 'CIVIL', desc: 'Canonical CIVIL exact' },
  { input: 'civil', expected: 'CIVIL', desc: 'Lowercase civil' },
  { input: 'Civil', expected: 'CIVIL', desc: 'Titlecase Civil' },

  { input: 'ECE', expected: 'ECE', desc: 'Canonical ECE exact' },
  { input: 'ece', expected: 'ECE', desc: 'Lowercase ece' },
  { input: 'Ece', expected: 'ECE', desc: 'Titlecase Ece' },
  { input: 'E.C.E', expected: 'ECE', desc: 'Dotted E.C.E' },
  { input: 'E-C-E', expected: 'ECE', desc: 'Hyphenated E-C-E' },
  { input: 'E/C/E', expected: 'ECE', desc: 'Slashed E/C/E' },

  // 2. FULL NAMES & STANDARD ALIASES
  { input: 'Computer Science Engineering', expected: 'CSE', desc: 'CSE Full name' },
  { input: 'computer science engineering', expected: 'CSE', desc: 'CSE Full name lowercase' },
  { input: 'COMPUTER SCIENCE ENGINEERING', expected: 'CSE', desc: 'CSE Full name uppercase' },
  { input: 'Computer Science and Engineering', expected: 'CSE', desc: 'CSE with and' },
  { input: 'computer science & engineering', expected: 'CSE', desc: 'CSE with &' },
  { input: 'Computer Science Engg', expected: 'CSE', desc: 'CSE with Engg' },
  { input: 'Computer Science Eng', expected: 'CSE', desc: 'CSE with Eng' },
  { input: 'CS Engineering', expected: 'CSE', desc: 'CS Engineering' },
  { input: 'CS Engg', expected: 'CSE', desc: 'CS Engg' },
  { input: 'CS Eng', expected: 'CSE', desc: 'CS Eng' },
  { input: 'Comp Science Engineering', expected: 'CSE', desc: 'Comp Science Engineering' },
  { input: 'Comp. Sci. Engineering', expected: 'CSE', desc: 'Comp. Sci. Engineering' },

  { input: 'Artificial Intelligence and Machine Learning', expected: 'AIML', desc: 'AIML full name' },
  { input: 'Artificial Intelligence & Machine Learning', expected: 'AIML', desc: 'AIML with &' },
  { input: 'Artificial Intelligence Machine Learning', expected: 'AIML', desc: 'AIML without and' },
  { input: 'AI and ML', expected: 'AIML', desc: 'AI and ML' },
  { input: 'AI & ML', expected: 'AIML', desc: 'AI & ML' },
  { input: 'AI and Machine Learning', expected: 'AIML', desc: 'AI and Machine Learning' },
  { input: 'AI & Machine Learning', expected: 'AIML', desc: 'AI & Machine Learning' },
  { input: 'AI ML Engineering', expected: 'AIML', desc: 'AI ML Engineering' },
  { input: 'Machine Learning and Artificial Intelligence', expected: 'AIML', desc: 'Reversed ML and AI' },

  { input: 'Data Science', expected: 'DS', desc: 'Data Science full' },
  { input: 'data science', expected: 'DS', desc: 'data science lowercase' },
  { input: 'DATA SCIENCE', expected: 'DS', desc: 'DATA SCIENCE uppercase' },
  { input: 'DataScience', expected: 'DS', desc: 'DataScience no space' },
  { input: 'Data Science Engineering', expected: 'DS', desc: 'Data Science Engineering' },
  { input: 'Data Science Branch', expected: 'DS', desc: 'Data Science Branch' },
  { input: 'Data Sciences', expected: 'DS', desc: 'Data Sciences plural' },
  { input: 'Data Sci', expected: 'DS', desc: 'Data Sci' },

  { input: 'Information Technology', expected: 'IT', desc: 'Information Technology full' },
  { input: 'information technology', expected: 'IT', desc: 'information technology lowercase' },
  { input: 'Information Technology Engineering', expected: 'IT', desc: 'IT Engineering' },
  { input: 'Information Tech', expected: 'IT', desc: 'Information Tech' },
  { input: 'Info Technology', expected: 'IT', desc: 'Info Technology' },
  { input: 'Info Tech', expected: 'IT', desc: 'Info Tech' },
  { input: 'IT Engineering', expected: 'IT', desc: 'IT Engineering' },
  { input: 'IT Engg', expected: 'IT', desc: 'IT Engg' },

  { input: 'Computer Science', expected: 'CS', desc: 'Computer Science full' },
  { input: 'computer science', expected: 'CS', desc: 'computer science lowercase' },
  { input: 'ComputerScience', expected: 'CS', desc: 'ComputerScience no space' },
  { input: 'Computer Science Branch', expected: 'CS', desc: 'Computer Science Branch' },
  { input: 'Computer Science Department', expected: 'CS', desc: 'Computer Science Department' },
  { input: 'Comp Science', expected: 'CS', desc: 'Comp Science' },
  { input: 'Comp. Science', expected: 'CS', desc: 'Comp. Science' },
  { input: 'CS Department', expected: 'CS', desc: 'CS Department' },
  { input: 'CS Dept', expected: 'CS', desc: 'CS Dept' },

  { input: 'Mechanical Engineering', expected: 'ME', desc: 'Mechanical Engineering full' },
  { input: 'mechanical engineering', expected: 'ME', desc: 'mechanical engineering lowercase' },
  { input: 'Mechanical', expected: 'ME', desc: 'Mechanical alone' },
  { input: 'Mechanical Engg', expected: 'ME', desc: 'Mechanical Engg' },
  { input: 'Mechanical Eng', expected: 'ME', desc: 'Mechanical Eng' },
  { input: 'Mech', expected: 'ME', desc: 'Mech' },
  { input: 'Mech Engineering', expected: 'ME', desc: 'Mech Engineering' },
  { input: 'Mech Engg', expected: 'ME', desc: 'Mech Engg' },

  { input: 'Civil Engineering', expected: 'CIVIL', desc: 'Civil Engineering full' },
  { input: 'civil engineering', expected: 'CIVIL', desc: 'civil engineering lowercase' },
  { input: 'Civil Engg', expected: 'CIVIL', desc: 'Civil Engg' },
  { input: 'Civil Eng', expected: 'CIVIL', desc: 'Civil Eng' },
  { input: 'Civil Department', expected: 'CIVIL', desc: 'Civil Department' },

  { input: 'Electronics and Communication Engineering', expected: 'ECE', desc: 'ECE full name' },
  { input: 'Electronics & Communication Engineering', expected: 'ECE', desc: 'ECE with &' },
  { input: 'Electronics Communication Engineering', expected: 'ECE', desc: 'ECE without and' },
  { input: 'Electronics and Communication', expected: 'ECE', desc: 'Electronics and Communication' },
  { input: 'electronics and communication', expected: 'ECE', desc: 'electronics and communication lowercase' },
  { input: 'Electronics & Communication', expected: 'ECE', desc: 'Electronics & Communication' },
  { input: 'EC Engineering', expected: 'ECE', desc: 'EC Engineering' },
  { input: 'EC Engg', expected: 'ECE', desc: 'EC Engg' },
  { input: 'ECE Department', expected: 'ECE', desc: 'ECE Department' },

  // 3. COMPOUND BRANCHES & SPECIALIZATION OVERRIDES (CRITICAL REQUIREMENT)
  { input: 'CSE AIML', expected: 'AIML', desc: 'Compound CSE AIML' },
  { input: 'CSE - AIML', expected: 'AIML', desc: 'Compound CSE - AIML' },
  { input: 'CSE AI ML', expected: 'AIML', desc: 'Compound CSE AI ML' },
  { input: 'CSE - AI/ML', expected: 'AIML', desc: 'Compound CSE - AI/ML' },
  { input: 'CSE - AI ML', expected: 'AIML', desc: 'Compound CSE - AI ML' },
  { input: 'Computer Science Engineering AIML', expected: 'AIML', desc: 'Computer Science Engineering AIML' },
  { input: 'Computer Science Engineering - AIML', expected: 'AIML', desc: 'Computer Science Engineering - AIML' },
  { input: 'Computer Science Engineering Artificial Intelligence and Machine Learning', expected: 'AIML', desc: 'Computer Science Engineering full AIML' },
  { input: 'Computer Science Engineering AI & ML', expected: 'AIML', desc: 'Computer Science Engineering AI & ML' },
  { input: 'CSE DS', expected: 'DS', desc: 'Compound CSE DS' },
  { input: 'CSE - DS', expected: 'DS', desc: 'Compound CSE - DS' },
  { input: 'CSE Data Science', expected: 'DS', desc: 'Compound CSE Data Science' },
  { input: 'CSE - Data Science', expected: 'DS', desc: 'Compound CSE - Data Science' },
  { input: 'Computer Science Engineering DS', expected: 'DS', desc: 'Computer Science Engineering DS' },
  { input: 'Computer Science Engineering Data Science', expected: 'DS', desc: 'Computer Science Engineering Data Science' },
  { input: 'Computer Science Engineering - Data Science', expected: 'DS', desc: 'Computer Science Engineering - Data Science' },

  { input: 'Computer Science - CS', expected: 'CS', desc: 'Trailing CS' },
  { input: 'Computer Science Department - CS', expected: 'CS', desc: 'Trailing CS from dept' },
  { input: 'Mechanical Engineering - ME', expected: 'ME', desc: 'Trailing ME' },
  { input: 'Electronics and Communication Engineering - ECE', expected: 'ECE', desc: 'Trailing ECE' },
  { input: 'Information Technology - IT', expected: 'IT', desc: 'Trailing IT' },
  { input: 'Civil Engineering - CIVIL', expected: 'CIVIL', desc: 'Trailing CIVIL' },
  { input: 'Computer Science Engineering CSE', expected: 'CSE', desc: 'Trailing CSE' },

  // 4. SPELLING MISTAKES & FUZZY MATCHES
  { input: 'Computer Scince Engineering', expected: 'CSE', desc: 'Typo Computer Scince Engineering' },
  { input: 'Computer Sciene Engineering', expected: 'CSE', desc: 'Typo Computer Sciene Engineering' },
  { input: 'Computr Science Engineering', expected: 'CSE', desc: 'Typo Computr Science Engineering' },
  { input: 'Computer Science Enginering', expected: 'CSE', desc: 'Typo Computer Science Enginering' },
  { input: 'Computer Scince Engg', expected: 'CSE', desc: 'Typo Computer Scince Engg' },

  { input: 'Artifical Intelligence and Machine Learning', expected: 'AIML', desc: 'Typo Artifical Intelligence' },
  { input: 'Artificial Inteligence and Machine Learning', expected: 'AIML', desc: 'Typo Artificial Inteligence' },
  { input: 'Artificial Intelligence and Machin Learning', expected: 'AIML', desc: 'Typo Machin Learning' },
  { input: 'Artifical Intelligance Machine Learning', expected: 'AIML', desc: 'Typo Artifical Intelligance' },
  { input: 'Artificial Intelligence Machine Leearning', expected: 'AIML', desc: 'Typo Leearning' },

  { input: 'Data Scince', expected: 'DS', desc: 'Typo Data Scince' },
  { input: 'Data Sciense', expected: 'DS', desc: 'Typo Data Sciense' },
  { input: 'Data Sciene', expected: 'DS', desc: 'Typo Data Sciene' },
  { input: 'Data Sceince', expected: 'DS', desc: 'Typo Data Sceince' },
  { input: 'Data Scince Engineering', expected: 'DS', desc: 'Typo Data Scince Engineering' },
  { input: 'Data Science Enginering', expected: 'DS', desc: 'Typo Data Science Enginering' },

  { input: 'Informtion Technology', expected: 'IT', desc: 'Typo Informtion Technology' },
  { input: 'Information Technlogy', expected: 'IT', desc: 'Typo Information Technlogy' },
  { input: 'Information Technolgy', expected: 'IT', desc: 'Typo Information Technolgy' },

  { input: 'Computer Scince', expected: 'CS', desc: 'Typo Computer Scince (maps to CS)' },
  { input: 'Computer Sciense', expected: 'CS', desc: 'Typo Computer Sciense (maps to CS)' },
  { input: 'Computer Sciene', expected: 'CS', desc: 'Typo Computer Sciene (maps to CS)' },
  { input: 'Computr Science', expected: 'CS', desc: 'Typo Computr Science (maps to CS)' },
  { input: 'Computer Sience', expected: 'CS', desc: 'Typo Computer Sience (maps to CS)' },

  { input: 'Mechanial', expected: 'ME', desc: 'Typo Mechanial' },
  { input: 'Mechanicle', expected: 'ME', desc: 'Typo Mechanicle' },
  { input: 'Mechanicl', expected: 'ME', desc: 'Typo Mechanicl' },
  { input: 'Mechanical Enginering', expected: 'ME', desc: 'Typo Mechanical Enginering' },
  { input: 'Mechanical Engeneering', expected: 'ME', desc: 'Typo Mechanical Engeneering' },

  { input: 'Civl', expected: 'CIVIL', desc: 'Typo Civl' },
  { input: 'Cvil', expected: 'CIVIL', desc: 'Typo Cvil' },
  { input: 'Civil Enginering', expected: 'CIVIL', desc: 'Typo Civil Enginering' },
  { input: 'Civil Engeneering', expected: 'CIVIL', desc: 'Typo Civil Engeneering' },
  { input: 'Civil Enginerring', expected: 'CIVIL', desc: 'Typo Civil Enginerring' },

  { input: 'Electronics and Comunication Engineering', expected: 'ECE', desc: 'Typo Comunication' },
  { input: 'Electronic and Communication Engineering', expected: 'ECE', desc: 'Typo Electronic singluar' },
  { input: 'Electronics and Communicaton Engineering', expected: 'ECE', desc: 'Typo Communicaton' },
  { input: 'Electonics and Communication Engineering', expected: 'ECE', desc: 'Typo Electonics' },
  { input: 'Electronics & Comunication Engg', expected: 'ECE', desc: 'Typo Comunication Engg' },
  { input: 'Electronics Comunication Engineering', expected: 'ECE', desc: 'Typo Electronics Comunication Engineering' },

  // 5. FUZZY SPECIALIZATION COMBINATIONS
  { input: 'Computer Science Engineering Artifical Intelligence Machine Learning', expected: 'AIML', desc: 'Compound with typo Artifical' },
  { input: 'CSE Artifical Intelligence and Machine Learning', expected: 'AIML', desc: 'CSE with typo Artifical' },
  { input: 'Computer Science Engineering Data Scince', expected: 'DS', desc: 'Compound with typo Data Scince' },
  { input: 'CSE Data Scince', expected: 'DS', desc: 'CSE with typo Data Scince' },

  // 6. AMBIGUOUS, RANDOM & INVALID INPUTS (MUST BE NULL / REJECTED)
  { input: '', expected: null, desc: 'Empty string' },
  { input: '   ', expected: null, desc: 'Whitespace string' },
  { input: 'hello', expected: null, desc: 'Random word hello' },
  { input: 'developer', expected: null, desc: 'Random word developer' },
  { input: 'computer', expected: null, desc: 'Ambiguous word computer' },
  { input: 'science', expected: null, desc: 'Ambiguous word science' },
  { input: 'engineering', expected: null, desc: 'Ambiguous word engineering' },
  { input: 'AI', expected: null, desc: 'Ambiguous short form AI' },
  { input: 'machine', expected: null, desc: 'Ambiguous word machine' },
  { input: 'random branch', expected: null, desc: 'Random phrase random branch' },
  { input: '12345', expected: null, desc: 'Numeric string 12345' }
];

console.log('='.repeat(70));
console.log('QUIZX SMART DEPARTMENT NORMALIZER TEST SUITE');
console.log('Testing Canonical Normalization, Aliases, Specializations & Fuzzy Matching');
console.log('='.repeat(70));

let passed = 0;
let failed = 0;
const failures = [];

for (const tc of TEST_CASES) {
  const result = detectDepartment(tc.input);
  const actualCode = result.code;
  const isMatch = actualCode === tc.expected;

  if (isMatch) {
    passed++;
    console.log(`✓ PASS: "${tc.input}" -> ${tc.expected || 'NULL'} [${tc.desc}] (${result.matchedBy || 'none'}, conf: ${result.confidence})`);
  } else {
    failed++;
    const errMsg = `✗ FAIL: "${tc.input}" | Expected: ${tc.expected || 'NULL'} | Got: ${actualCode || 'NULL'} (${result.matchedBy || 'none'}, conf: ${result.confidence}) [${tc.desc}]`;
    console.error(errMsg);
    failures.push(errMsg);
  }
}

console.log('='.repeat(70));
console.log(`TOTAL TESTS: ${TEST_CASES.length} | PASSED: ${passed} | FAILED: ${failed}`);
console.log(`SUCCESS RATE: ${((passed / TEST_CASES.length) * 100).toFixed(1)}%`);
console.log('='.repeat(70));

if (failed > 0) {
  console.error('\nFAILED TESTS SUMMARY:');
  failures.forEach(f => console.error(f));
  process.exit(1);
} else {
  console.log('\nALL 100+ DEPARTMENT DETECTION TESTS PASSED PERFECTLY!');
  process.exit(0);
}
