-- ================================================================
-- PHARMAVIA DATABASE SETUP - SCRIPT 3 of 3
-- ONBOARDING SETUP AND VERIFICATION
-- ================================================================
-- Run this THIRD in Supabase SQL Editor (after 02_ENABLE_RLS_POLICIES.sql)
-- ================================================================

-- ================================================================
-- ADD ONBOARDING COLUMNS TO PROFILES
-- ================================================================
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS show_intro BOOLEAN DEFAULT true;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS viewed_sections TEXT[] DEFAULT '{}';

-- Update existing profiles to have default values
UPDATE public.profiles SET viewed_sections = '{}' WHERE viewed_sections IS NULL;
UPDATE public.profiles SET show_intro = true WHERE show_intro IS NULL;

-- ================================================================
-- VERIFICATION QUERIES
-- ================================================================

-- 1. Verify all tables exist
SELECT
  COUNT(*) as total_tables,
  STRING_AGG(tablename, ', ' ORDER BY tablename) as tables
FROM pg_tables
WHERE schemaname = 'public'
AND tablename NOT IN ('schema_migrations');

-- 2. Verify RLS is enabled on all tables
SELECT
  tablename,
  rowsecurity as "RLS Enabled"
FROM pg_tables
WHERE schemaname = 'public'
AND tablename NOT IN ('schema_migrations')
ORDER BY tablename;

-- 3. Verify all CASCADE constraints are set
SELECT
  tc.table_name,
  kcu.column_name,
  ccu.table_name as foreign_table,
  rc.delete_rule
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
JOIN information_schema.referential_constraints rc ON tc.constraint_name = rc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'public'
ORDER BY tc.table_name, kcu.column_name;

-- 4. Count RLS policies
SELECT
  COUNT(*) as total_policies,
  tablename,
  COUNT(*) as policies_per_table
FROM pg_policies
WHERE schemaname = 'public'
GROUP BY tablename
ORDER BY tablename;

-- ================================================================
-- SETUP COMPLETE ✓
-- ================================================================
-- Database is now ready for testing and production deployment!
--
-- Next steps:
-- 1. Set environment variables in Vercel:
--    - VITE_SUPABASE_URL
--    - VITE_SUPABASE_ANON_KEY
--
-- 2. Test locally:
--    npm install && npm run dev
--
-- 3. Deploy to Vercel:
--    git push origin main
--
-- ================================================================
