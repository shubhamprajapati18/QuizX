// Standardized Academic Programs & Department Taxonomy Registry for QuizX
import { detectDepartment, CANONICAL_DEPARTMENTS } from '../utils/departmentNormalizer';

export const ACADEMIC_PROGRAMS = [
  { id: 'btech', name: 'B.Tech / B.E. (Bachelor of Technology / Engineering)', shortName: 'B.Tech', category: 'Engineering' },
  { id: 'bca', name: 'BCA (Bachelor of Computer Applications)', shortName: 'BCA', category: 'Computer Applications' },
  { id: 'bpharm', name: 'B.Pharm (Bachelor of Pharmacy)', shortName: 'B.Pharm', category: 'Pharmacy' },
  { id: 'bba', name: 'BBA (Bachelor of Business Administration)', shortName: 'BBA', category: 'Management' },
  { id: 'mba', name: 'MBA (Master of Business Administration)', shortName: 'MBA', category: 'Management' },
  { id: 'ba', name: 'BA (Bachelor of Arts)', shortName: 'BA', category: 'Humanities' },
  { id: 'bsc', name: 'B.Sc (Bachelor of Science)', shortName: 'B.Sc', category: 'Sciences' },
  { id: 'mca', name: 'MCA (Master of Computer Applications)', shortName: 'MCA', category: 'Computer Applications' },
  { id: 'mtech', name: 'M.Tech / M.E. (Master of Technology / Engineering)', shortName: 'M.Tech', category: 'Engineering' },
  { id: 'msc', name: 'M.Sc (Master of Science)', shortName: 'M.Sc', category: 'Sciences' },
  { id: 'bcom', name: 'B.Com (Bachelor of Commerce)', shortName: 'B.Com', category: 'Commerce' },
  { id: 'mcom', name: 'M.Com (Master of Commerce)', shortName: 'M.Com', category: 'Commerce' },
  { id: 'custom', name: 'Other / Custom Program', shortName: 'Custom', category: 'General' }
];

export const DEFAULT_DEPARTMENTS = [
  // Special Universal Option
  {
    id: 'ALL',
    name: 'All Departments / Open to All',
    shortName: 'ALL',
    programs: ['btech', 'bca', 'bpharm', 'bba', 'mba', 'ba', 'bsc', 'mca', 'mtech', 'msc', 'bcom', 'mcom', 'custom'],
    aliases: ['all', 'any', 'all departments', 'open to all', 'universal']
  },

  // The 8 Canonical Engineering & Technology Departments
  {
    id: 'CSE',
    name: 'Computer Science Engineering',
    shortName: 'CSE',
    programs: ['btech', 'mtech'],
    aliases: ['cse', 'computer science engineering', 'computer science and engineering', 'cs engineering']
  },
  {
    id: 'AIML',
    name: 'Artificial Intelligence and Machine Learning',
    shortName: 'AIML',
    programs: ['btech', 'mtech', 'bca', 'mca'],
    aliases: ['aiml', 'ai-ml', 'ai/ml', 'ai & ml', 'artificial intelligence and machine learning', 'ai machine learning']
  },
  {
    id: 'DS',
    name: 'Data Science',
    shortName: 'DS',
    programs: ['btech', 'mtech', 'bca', 'mca', 'bsc', 'msc', 'mba'],
    aliases: ['ds', 'data science', 'data science engineering', 'data analytics']
  },
  {
    id: 'IT',
    name: 'Information Technology',
    shortName: 'IT',
    programs: ['btech', 'mtech', 'bca', 'mca'],
    aliases: ['it', 'information technology', 'info tech', 'it engineering']
  },
  {
    id: 'CS',
    name: 'Computer Science',
    shortName: 'CS',
    programs: ['btech', 'mtech', 'bca', 'mca', 'bsc'],
    aliases: ['cs', 'computer science', 'comp science', 'computer sci']
  },
  {
    id: 'ME',
    name: 'Mechanical Engineering',
    shortName: 'ME',
    programs: ['btech', 'mtech'],
    aliases: ['me', 'mech', 'mechanical', 'mechanical engineering']
  },
  {
    id: 'CIVIL',
    name: 'Civil Engineering',
    shortName: 'CIVIL',
    programs: ['btech', 'mtech'],
    aliases: ['civil', 'civil engineering', 'ce', 'civil eng']
  },
  {
    id: 'ECE',
    name: 'Electronics and Communication Engineering',
    shortName: 'ECE',
    programs: ['btech', 'mtech'],
    aliases: ['ece', 'electronics', 'electronics & communication', 'electronics and communication engineering']
  },

  // Additional Specializations & Allied Branches
  {
    id: 'computer_science', // backward compatibility alias for legacy DB records
    name: 'Computer Science Engineering',
    shortName: 'CSE',
    isLegacy: true,
    programs: ['btech', 'mtech'],
    aliases: ['computer_science']
  },
  {
    id: 'cyber_security',
    name: 'Cyber Security & Information Assurance',
    shortName: 'CSEC',
    programs: ['btech', 'mtech', 'bca', 'mca'],
    aliases: ['cyber security', 'cybersecurity', 'information security', 'infosec']
  },
  {
    id: 'electrical_engineering',
    name: 'Electrical Engineering',
    shortName: 'EE',
    programs: ['btech', 'mtech'],
    aliases: ['ee', 'electrical', 'electrical engineering']
  },
  {
    id: 'biotechnology_eng',
    name: 'Biotechnology Engineering',
    shortName: 'BT',
    programs: ['btech', 'mtech', 'bsc', 'msc'],
    aliases: ['biotech', 'biotechnology', 'bt', 'bio tech']
  },

  // Computer Applications
  {
    id: 'computer_applications',
    name: 'Computer Applications',
    shortName: 'CA',
    programs: ['bca', 'mca', 'bsc'],
    aliases: ['ca', 'bca', 'mca', 'computer applications', 'comp app']
  },
  {
    id: 'software_systems',
    name: 'Software Systems & Development',
    shortName: 'SSD',
    programs: ['bca', 'mca', 'btech'],
    aliases: ['software engineering', 'software systems', 'software development']
  },

  // Pharmacy & Medical Sciences
  {
    id: 'pharmaceutics',
    name: 'Pharmaceutics',
    shortName: 'PHARM-P',
    programs: ['bpharm', 'mpharm'],
    aliases: ['pharmaceutics', 'pharmacy', 'b.pharm', 'bpharm', 'pharmaceutic']
  },
  {
    id: 'pharmacology',
    name: 'Pharmacology',
    shortName: 'PHARM-CL',
    programs: ['bpharm', 'mpharm'],
    aliases: ['pharmacology', 'pharmaco', 'clinical pharmacology']
  },
  {
    id: 'pharmaceutical_chemistry',
    name: 'Pharmaceutical Chemistry',
    shortName: 'PHARM-CH',
    programs: ['bpharm', 'mpharm'],
    aliases: ['pharmaceutical chemistry', 'pharma chemistry', 'medicinal chemistry']
  },
  {
    id: 'pharmacognosy',
    name: 'Pharmacognosy',
    shortName: 'PHARM-COG',
    programs: ['bpharm', 'mpharm'],
    aliases: ['pharmacognosy', 'herbal drug technology']
  },

  // Management & Business Administration
  {
    id: 'finance',
    name: 'Finance & Financial Management',
    shortName: 'FIN',
    programs: ['mba', 'bba', 'bcom', 'mcom'],
    aliases: ['fin', 'finance', 'financial management', 'corporate finance']
  },
  {
    id: 'marketing',
    name: 'Marketing & Brand Management',
    shortName: 'MKT',
    programs: ['mba', 'bba'],
    aliases: ['mkt', 'marketing', 'digital marketing', 'brand management']
  },
  {
    id: 'human_resources',
    name: 'Human Resources Management',
    shortName: 'HR',
    programs: ['mba', 'bba'],
    aliases: ['hr', 'hrm', 'human resources', 'personnel management']
  },
  {
    id: 'operations_management',
    name: 'Operations & Supply Chain Management',
    shortName: 'OPS',
    programs: ['mba', 'bba'],
    aliases: ['ops', 'operations', 'supply chain', 'logistics']
  },
  {
    id: 'business_analytics',
    name: 'Business Analytics & Intelligence',
    shortName: 'BA-BI',
    programs: ['mba', 'bba', 'mca', 'btech'],
    aliases: ['business analytics', 'ba', 'business intelligence', 'bi']
  },

  // Arts, Humanities & Social Sciences
  {
    id: 'english_literature',
    name: 'English & Literature',
    shortName: 'ENG',
    programs: ['ba', 'ma'],
    aliases: ['eng', 'english', 'english literature', 'literature']
  },
  {
    id: 'economics',
    name: 'Economics & Public Policy',
    shortName: 'ECO',
    programs: ['ba', 'bsc', 'bcom', 'mba'],
    aliases: ['eco', 'econ', 'economics', 'applied economics']
  },
  {
    id: 'psychology',
    name: 'Psychology & Behavioral Science',
    shortName: 'PSY',
    programs: ['ba', 'bsc', 'ma', 'msc'],
    aliases: ['psy', 'psychology', 'behavioral science', 'clinical psychology']
  },
  {
    id: 'political_science',
    name: 'Political Science & International Relations',
    shortName: 'POL',
    programs: ['ba', 'ma'],
    aliases: ['pol', 'political science', 'pol sci', 'international relations']
  },

  // Natural Sciences & Mathematics
  {
    id: 'physics',
    name: 'Physics & Physical Sciences',
    shortName: 'PHY',
    programs: ['bsc', 'msc'],
    aliases: ['phy', 'physics', 'applied physics']
  },
  {
    id: 'chemistry',
    name: 'Chemistry & Chemical Sciences',
    shortName: 'CHEM',
    programs: ['bsc', 'msc', 'bpharm'],
    aliases: ['chem', 'chemistry', 'organic chemistry']
  },
  {
    id: 'mathematics',
    name: 'Mathematics & Statistics',
    shortName: 'MATH',
    programs: ['bsc', 'msc', 'btech', 'ba'],
    aliases: ['math', 'mathematics', 'stats', 'statistics', 'applied math']
  },

  // Commerce & Accounting
  {
    id: 'accounting_finance',
    name: 'Accounting & Commercial Studies',
    shortName: 'ACCT',
    programs: ['bcom', 'mcom', 'bba', 'mba'],
    aliases: ['accounting', 'acct', 'commerce', 'accountancy', 'b.com', 'bcom']
  }
];

/**
 * Normalizes any department string input (legacy free text or alias) into a standardized internal ID.
 * Returns standardized ID string (e.g. 'computer_science', 'aiml', 'pharmaceutics').
 */
export function normalizeDepartmentId(inputStr) {
  if (!inputStr || typeof inputStr !== 'string') return 'ALL';

  const clean = inputStr.trim().toLowerCase();
  if (!clean || clean === 'all' || clean === 'all departments' || clean === 'any') return 'ALL';

  // Use smart detector for canonical codes
  const detected = detectDepartment(inputStr);
  if (detected && detected.code) {
    return detected.code;
  }

  // Check exact ID match in DEFAULT_DEPARTMENTS
  const exactIdMatch = DEFAULT_DEPARTMENTS.find(d => d.id.toLowerCase() === clean);
  if (exactIdMatch) return exactIdMatch.id;

  // Check shortName match (case-insensitive)
  const shortNameMatch = DEFAULT_DEPARTMENTS.find(d => d.shortName.toLowerCase() === clean);
  if (shortNameMatch) return shortNameMatch.id;

  // Check aliases array match
  const aliasMatch = DEFAULT_DEPARTMENTS.find(d => d.aliases && d.aliases.some(a => a.toLowerCase() === clean));
  if (aliasMatch) return aliasMatch.id;

  // Partial search match in name or shortName
  const partialMatch = DEFAULT_DEPARTMENTS.find(d => 
    d.name.toLowerCase().includes(clean) || clean.includes(d.shortName.toLowerCase())
  );
  if (partialMatch) return partialMatch.id;

  // Fallback for custom or unrecognized department string: Slugify input
  const slugified = 'custom_' + clean.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return slugified || clean;
}

/**
 * Returns complete department metadata object for a given ID.
 * Checks default list + optional dynamic custom departments list.
 */
export function getDepartmentDetails(deptId, customDepartments = []) {
  if (!deptId || deptId === 'ALL') {
    return { id: 'ALL', name: 'All Departments / Open to All', shortName: 'ALL' };
  }

  const allDepts = [...DEFAULT_DEPARTMENTS, ...customDepartments];
  const found = allDepts.find(d => d.id === deptId || d.id === normalizeDepartmentId(deptId));

  if (found) {
    return { id: found.id, name: found.name, shortName: found.shortName };
  }

  // Format custom slugified ID into title case
  const rawText = deptId.replace(/^custom_/, '').replace(/_/g, ' ');
  const formattedName = rawText.charAt(0).toUpperCase() + rawText.slice(1);
  const words = rawText.split(' ');
  const generatedShort = words.map(w => w.charAt(0).toUpperCase()).join('').slice(0, 5) || 'CUST';

  return {
    id: deptId,
    name: formattedName,
    shortName: generatedShort
  };
}

/**
 * Helper to dynamically create a new custom department object with standardized ID.
 */
export function createCustomDepartment(displayName, shortName) {
  const cleanName = displayName.trim();
  const cleanShort = (shortName || cleanName.slice(0, 4)).trim().toUpperCase();
  const id = 'custom_' + cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

  return {
    id,
    name: cleanName,
    shortName: cleanShort,
    isCustom: true,
    programs: ['custom']
  };
}

/**
 * Filters default + custom departments by program filter and search query.
 */
export function filterDepartments(programId, searchQuery = '', customDepartments = []) {
  const query = searchQuery.trim().toLowerCase();
  const combined = [...DEFAULT_DEPARTMENTS, ...customDepartments];

  return combined.filter(dept => {
    // Filter out universal 'ALL' from standard pick list
    if (dept.id === 'ALL') return false;

    // Filter by program context if provided (and not 'custom' or empty)
    if (programId && programId !== 'custom' && dept.programs && dept.programs.length > 0) {
      if (!dept.programs.includes(programId) && !dept.isCustom) {
        // Keep in search results if user specifically typed search query
        if (!query) return false;
      }
    }

    if (!query) return true;

    return (
      dept.name.toLowerCase().includes(query) ||
      dept.shortName.toLowerCase().includes(query) ||
      (dept.aliases && dept.aliases.some(a => a.toLowerCase().includes(query)))
    );
  });
}
