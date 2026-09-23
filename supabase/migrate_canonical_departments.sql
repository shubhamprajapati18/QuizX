-- QuizX Database Migration: Migrate Legacy Department Records to 8 Canonical Codes
-- Canonical Codes: CSE, AIML, DS, IT, CS, ME, CIVIL, ECE
-- Run this script in the Supabase SQL Editor.

-- ====================================================================
-- 1. MIGRATE ATTEMPTS TABLE TO CANONICAL DEPARTMENT CODES
-- ====================================================================

-- 1.1 Specialization AIML overrides parent branches
UPDATE attempts
SET department = 'AIML',
    department_id = 'AIML'
WHERE (
    LOWER(COALESCE(department, '')) LIKE '%aiml%' OR
    LOWER(COALESCE(department, '')) LIKE '%ai%ml%' OR
    LOWER(COALESCE(department, '')) LIKE '%artificial intelligence%' OR
    LOWER(COALESCE(department, '')) LIKE '%machine learning%' OR
    LOWER(COALESCE(department_id, '')) = 'aiml'
);

-- 1.2 Specialization DS overrides parent branches
UPDATE attempts
SET department = 'DS',
    department_id = 'DS'
WHERE (
    LOWER(COALESCE(department, '')) LIKE '%data science%' OR
    LOWER(COALESCE(department, '')) LIKE '%data scince%' OR
    LOWER(COALESCE(department, '')) LIKE '%data analytics%' OR
    LOWER(COALESCE(department, '')) LIKE '%- ds%' OR
    LOWER(COALESCE(department, '')) LIKE '% ds%' OR
    LOWER(COALESCE(department, '')) = 'ds' OR
    LOWER(COALESCE(department_id, '')) = 'data_science' OR
    LOWER(COALESCE(department_id, '')) = 'ds'
);

-- 1.3 CSE: Computer Science Engineering (with engineering/engg)
UPDATE attempts
SET department = 'CSE',
    department_id = 'CSE'
WHERE (
    (
      LOWER(COALESCE(department, '')) LIKE '%cse%' OR
      LOWER(COALESCE(department, '')) LIKE '%computer science%eng%' OR
      LOWER(COALESCE(department, '')) LIKE '%cs eng%' OR
      LOWER(COALESCE(department, '')) LIKE '%comp sci%eng%' OR
      LOWER(COALESCE(department, '')) LIKE '%comp%eng%' OR
      LOWER(COALESCE(department_id, '')) = 'computer_science' OR
      LOWER(COALESCE(department_id, '')) = 'cse'
    )
    AND department != 'AIML'
    AND department != 'DS'
);

-- 1.4 CS: Pure Computer Science
UPDATE attempts
SET department = 'CS',
    department_id = 'CS'
WHERE (
    (
      LOWER(COALESCE(department, '')) = 'cs' OR
      LOWER(COALESCE(department, '')) = 'c.s' OR
      LOWER(COALESCE(department, '')) = 'c-s' OR
      LOWER(COALESCE(department, '')) LIKE 'computer science%' OR
      LOWER(COALESCE(department, '')) LIKE 'comp science%' OR
      LOWER(COALESCE(department_id, '')) = 'cyber_security' OR
      LOWER(COALESCE(department_id, '')) = 'cs'
    )
    AND department NOT IN ('CSE', 'AIML', 'DS')
);

-- 1.5 IT: Information Technology
UPDATE attempts
SET department = 'IT',
    department_id = 'IT'
WHERE (
    LOWER(COALESCE(department, '')) = 'it' OR
    LOWER(COALESCE(department, '')) = 'i.t' OR
    LOWER(COALESCE(department, '')) LIKE '%information technology%' OR
    LOWER(COALESCE(department, '')) LIKE '%info tech%' OR
    LOWER(COALESCE(department_id, '')) = 'information_technology' OR
    LOWER(COALESCE(department_id, '')) = 'it'
);

-- 1.6 ME: Mechanical Engineering
UPDATE attempts
SET department = 'ME',
    department_id = 'ME'
WHERE (
    LOWER(COALESCE(department, '')) = 'me' OR
    LOWER(COALESCE(department, '')) = 'm.e' OR
    LOWER(COALESCE(department, '')) LIKE '%mechanical%' OR
    LOWER(COALESCE(department, '')) LIKE '%mech%' OR
    LOWER(COALESCE(department_id, '')) = 'mechanical_engineering' OR
    LOWER(COALESCE(department_id, '')) = 'me'
);

-- 1.7 CIVIL: Civil Engineering
UPDATE attempts
SET department = 'CIVIL',
    department_id = 'CIVIL'
WHERE (
    LOWER(COALESCE(department, '')) = 'civil' OR
    LOWER(COALESCE(department, '')) = 'ce' OR
    LOWER(COALESCE(department, '')) LIKE '%civil%' OR
    LOWER(COALESCE(department_id, '')) = 'civil_engineering' OR
    LOWER(COALESCE(department_id, '')) = 'civil'
);

-- 1.8 ECE: Electronics & Communication Engineering
UPDATE attempts
SET department = 'ECE',
    department_id = 'ECE'
WHERE (
    LOWER(COALESCE(department, '')) = 'ece' OR
    LOWER(COALESCE(department, '')) = 'e.c.e' OR
    LOWER(COALESCE(department, '')) LIKE '%electronic%' OR
    LOWER(COALESCE(department_id, '')) = 'electronics_communication' OR
    LOWER(COALESCE(department_id, '')) = 'ece'
);

-- ====================================================================
-- 2. MIGRATE QUIZZES TARGET DEPARTMENTS TO CANONICAL CODES
-- ====================================================================

-- 2.1 Update target_department column if legacy slug used
UPDATE quizzes
SET target_department = CASE 
    WHEN target_department = 'computer_science' THEN 'CSE'
    WHEN target_department = 'aiml' THEN 'AIML'
    WHEN target_department = 'data_science' THEN 'DS'
    WHEN target_department = 'information_technology' THEN 'IT'
    WHEN target_department = 'cyber_security' THEN 'CS'
    WHEN target_department = 'mechanical_engineering' THEN 'ME'
    WHEN target_department = 'civil_engineering' THEN 'CIVIL'
    WHEN target_department = 'electronics_communication' THEN 'ECE'
    ELSE target_department
END
WHERE target_department IS NOT NULL;

-- 2.2 Update JSONB target_departments arrays
UPDATE quizzes
SET target_departments = (
  SELECT jsonb_agg(
    CASE elem::text
      WHEN '"computer_science"' THEN '"CSE"'::jsonb
      WHEN '"aiml"' THEN '"AIML"'::jsonb
      WHEN '"data_science"' THEN '"DS"'::jsonb
      WHEN '"information_technology"' THEN '"IT"'::jsonb
      WHEN '"cyber_security"' THEN '"CS"'::jsonb
      WHEN '"mechanical_engineering"' THEN '"ME"'::jsonb
      WHEN '"civil_engineering"' THEN '"CIVIL"'::jsonb
      WHEN '"electronics_communication"' THEN '"ECE"'::jsonb
      ELSE elem
    END
  )
  FROM jsonb_array_elements(target_departments) AS elem
)
WHERE target_departments IS NOT NULL AND target_departments != '[]'::jsonb;
