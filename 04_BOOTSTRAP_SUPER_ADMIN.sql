-- ================================================================
-- PHARMAVIA SUPER ADMIN BOOTSTRAP SCRIPT
-- ================================================================
-- Run this AFTER 03_SETUP_FINAL.sql to create the first super admin.
-- STEP-BY-STEP INSTRUCTIONS BELOW.
-- ================================================================

-- ----------------------------------------------------------------
-- STEP 1: Check if your admin user already exists in the database
-- ----------------------------------------------------------------
-- Run this first to see what's there:
SELECT id, email, name, role, status FROM public.profiles;

-- ----------------------------------------------------------------
-- STEP 2: If your admin auth user exists but has wrong role, fix it:
-- ----------------------------------------------------------------
-- Replace 'admin@ph.it' with YOUR actual admin email:
--
-- UPDATE public.profiles
-- SET role = 'SUPER_ADMIN', status = 'active', registration_status = 'active', show_intro = false
-- WHERE email = 'admin@ph.it';   -- <-- YOUR EMAIL HERE

-- ----------------------------------------------------------------
-- STEP 3: If your admin user does NOT appear in profiles at all,
--         you need to create it. First find the UUID:
-- ----------------------------------------------------------------
-- Go to: Supabase Dashboard → Authentication → Users
-- Find your admin user and copy the UUID (looks like: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)
-- Then uncomment and run the INSERT below:
--
-- INSERT INTO public.profiles (id, email, name, role, status, registration_status, show_intro)
-- VALUES (
--   'YOUR-UUID-HERE',        -- Paste the UUID from Supabase Auth → Users
--   'admin@ph.it',           -- Your admin email (must match exactly)
--   'Super Admin',
--   'SUPER_ADMIN',
--   'active',
--   'active',
--   false
-- )
-- ON CONFLICT (id) DO UPDATE SET
--   role = 'SUPER_ADMIN',
--   status = 'active',
--   registration_status = 'active';

-- ----------------------------------------------------------------
-- STEP 4: Verify super admin exists
-- ----------------------------------------------------------------
SELECT id, email, name, role, status
FROM public.profiles
WHERE role = 'SUPER_ADMIN';
-- Should return 1 row with your admin

-- ----------------------------------------------------------------
-- STEP 5: If the user exists in Auth but is NOT email-confirmed,
--         go to Supabase Dashboard → Authentication → Users,
--         click the user and use "Send confirmation email" or
--         manually confirm via the edit menu.
-- ----------------------------------------------------------------
