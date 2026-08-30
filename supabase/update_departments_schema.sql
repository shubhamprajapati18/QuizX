-- QuizX Migration: Advanced Department / Field of Study Selection System
-- Run this script in the Supabase SQL Editor to support program & multi-department selection.

-- 1. ADD PROGRAM & TARGET DEPARTMENTS TO QUIZZES TABLE
ALTER TABLE quizzes 
ADD COLUMN IF NOT EXISTS program_id VARCHAR(50) DEFAULT 'btech',
ADD COLUMN IF NOT EXISTS target_departments JSONB DEFAULT '["ALL"]'::jsonb;

-- 2. ADD STANDARDIZED DEPARTMENT ID TO ATTEMPTS TABLE
ALTER TABLE attempts 
ADD COLUMN IF NOT EXISTS department_id VARCHAR(100);

-- 3. ADD PROGRAM & DEPARTMENT ID TO FACULTIES TABLE (PROFILE)
ALTER TABLE faculties 
ADD COLUMN IF NOT EXISTS program_id VARCHAR(50) DEFAULT 'btech',
ADD COLUMN IF NOT EXISTS department_id VARCHAR(100);

-- 4. CREATE INDEXES FOR HIGH-PERFORMANCE FILTERING
CREATE INDEX IF NOT EXISTS idx_quizzes_target_departments ON quizzes USING GIN (target_departments);
CREATE INDEX IF NOT EXISTS idx_attempts_department_id ON attempts (department_id);

-- 5. BACKFILL EXISTING LEGACY DATA TO STANDARDIZED DEPARTMENT IDs
-- Map existing string values in attempts.department to standardized department_id
UPDATE attempts 
SET department_id = 'computer_science' 
WHERE department_id IS NULL AND (
    LOWER(department) LIKE '%cse%' OR 
    LOWER(department) LIKE '%comp%' OR 
    LOWER(department) = 'cs'
);

UPDATE attempts 
SET department_id = 'aiml' 
WHERE department_id IS NULL AND (
    LOWER(department) LIKE '%ai%' OR 
    LOWER(department) LIKE '%machine learning%'
);

UPDATE attempts 
SET department_id = 'data_science' 
WHERE department_id IS NULL AND (
    LOWER(department) LIKE '%ds%' OR 
    LOWER(department) LIKE '%data science%'
);

UPDATE attempts 
SET department_id = 'information_technology' 
WHERE department_id IS NULL AND (
    LOWER(department) LIKE '%it%' OR 
    LOWER(department) LIKE '%info tech%'
);

UPDATE attempts 
SET department_id = 'electronics_communication' 
WHERE department_id IS NULL AND (
    LOWER(department) LIKE '%ece%' OR 
    LOWER(department) LIKE '%electronics%'
);

-- Fallback for remaining unmapped attempts: set department_id to lowercase slug of department text
UPDATE attempts 
SET department_id = COALESCE(
    department_id, 
    LOWER(REGEXP_REPLACE(department, '[^a-zA-Z0-9]+', '_', 'g')), 
    'ALL'
)
WHERE department_id IS NULL;
