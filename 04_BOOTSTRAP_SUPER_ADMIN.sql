-- ================================================================
-- PHARMAVIA SUPER ADMIN BOOTSTRAP SCRIPT
-- ================================================================
-- Run this AFTER 03_SETUP_FINAL.sql to create the first super admin
-- This allows the database to have an initial super admin user
-- ================================================================

-- ================================================================
-- CREATE FIRST SUPER ADMIN USER IN AUTH
-- ================================================================
-- Note: You must do this manually via Supabase dashboard or use supabase-cli
-- This script shows the manual way via SQL Editor

-- Step 1: Create auth user (run in Supabase SQL Editor)
-- You'll need to get the UUID from the newly created user in next step

-- Go to: Supabase Dashboard → Authentication → Users
-- Click "Create new user"
-- Email: admin@pharmavia.local (or your email)
-- Password: (set a strong password)
-- Auto Confirm User: YES (for dev/testing)

-- After creating the user, copy the UUID and use it below:

-- Step 2: Create profile for super admin
-- Replace 'YOUR_USER_ID_HERE' with the actual UUID from Step 1

INSERT INTO public.profiles (
  id,
  email,
  name,
  role,
  status,
  registration_status,
  show_intro
)
VALUES (
  '26df11fd-c696-4a71-ac66-0379f6aa779f',           -- Replace with actual user ID from Step 1
  'admin@ph.it',        -- Use the email you created
  'Super Admin',                  -- Display name
  'SUPER_ADMIN',                  -- Role
  'active',                       -- Status
  'active',                       -- Registration status
  false                           -- Don't show intro for admin
)
ON CONFLICT (id) DO UPDATE SET
  role = 'SUPER_ADMIN',
  name = 'Super Admin',
  status = 'active';

-- ================================================================
-- VERIFY SUPER ADMIN WAS CREATED
-- ================================================================
SELECT id, email, name, role, status FROM public.profiles WHERE role = 'SUPER_ADMIN';

-- Should return your super admin user with role = 'SUPER_ADMIN'
