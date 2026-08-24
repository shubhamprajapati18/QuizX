-- Run this SQL in your Supabase SQL Editor to add the target_department column to your quizzes table:

ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS target_department VARCHAR(50) DEFAULT 'ALL';
