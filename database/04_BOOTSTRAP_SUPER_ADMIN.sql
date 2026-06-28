-- ================================================================
-- PHARMAVIA - SCRIPT 4: BOOTSTRAP SUPER ADMIN
-- ================================================================
-- Run this LAST (after 03_SETUP_FINAL.sql).
--
-- BEFORE running this script you must:
--   1. Create the admin user in Supabase Dashboard:
--      Authentication → Users → Add user
--      • Email:            your-admin@email.com
--      • Password:         (choose a strong password)
--      • Auto Confirm:     YES  ← important
--
--   2. Copy the UUID shown in the user list (looks like
--      xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)
--
--   3. Replace the two placeholders below and run.
-- ================================================================

-- ----------------------------------------------------------------
-- STEP A: Replace these two values, then run the whole script
-- ----------------------------------------------------------------
DO $$
DECLARE
  v_admin_id   UUID := 'e42d69a0-7b8b-4b41-8ac7-b3bab1e2a411';        -- ← paste UUID from Supabase Auth → Users
  v_admin_email TEXT := 'pharmaviaa@gmail.com'; -- ← paste the exact email you used
BEGIN

  -- Insert or repair the super admin profile
  INSERT INTO public.profiles (id, email, name, role, status, registration_status, show_intro)
  VALUES (v_admin_id, v_admin_email, 'Super Admin', 'SUPER_ADMIN', 'active', 'active', false)
  ON CONFLICT (id) DO UPDATE SET
    role               = 'SUPER_ADMIN',
    status             = 'active',
    registration_status = 'active',
    show_intro         = false;

  RAISE NOTICE 'Super admin profile created/updated for %', v_admin_email;
END $$;

-- ----------------------------------------------------------------
-- STEP B: Verify — should return 1 row with role = SUPER_ADMIN
-- ----------------------------------------------------------------
SELECT id, email, name, role, status, registration_status
FROM public.profiles
WHERE role = 'SUPER_ADMIN';

-- ================================================================
-- LOGIN INSTRUCTIONS
-- ================================================================
-- In the app, super admin login is behind a hidden panel:
--   1. On the welcome screen, tap the heart logo 4 times quickly
--   2. A "Master Access" panel appears
--   3. Enter:
--        Email:    your-admin@email.com
--        Password: (the password you set in Supabase)
--        PIN:      <your VITE_ADMIN_SECRET_PIN from Vercel/env>
-- ================================================================
