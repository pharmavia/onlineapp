-- pharma_nuclear_recursion_fix.sql
-- Run this in your Supabase SQL Editor

-- 1. Disable RLS on profiles to clear existing locks
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;

-- 2. Drop EVERY policy that has been created on profiles
DROP POLICY IF EXISTS "Profiles_Select_All" ON public.profiles;
DROP POLICY IF EXISTS "Profiles_Update_Own" ON public.profiles;
DROP POLICY IF EXISTS "Profiles_Update_Admin" ON public.profiles;
DROP POLICY IF EXISTS "Profiles_Insert_Own" ON public.profiles;
DROP POLICY IF EXISTS "Profiles select policy" ON public.profiles;
DROP POLICY IF EXISTS "Profiles update policy" ON public.profiles;
DROP POLICY IF EXISTS "Profiles insert policy" ON public.profiles;
DROP POLICY IF EXISTS "Profiles delete policy" ON public.profiles;
DROP POLICY IF EXISTS "Profiles read" ON public.profiles;
DROP POLICY IF EXISTS "Profiles own update" ON public.profiles;
DROP POLICY IF EXISTS "Profiles admin manage" ON public.profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by authenticated users" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Super admins can manage all profiles" ON public.profiles;

-- 3. Create CLEAN JWT-based policies (Mathematical end to recursion)
-- Reason: Checks JWT metadata directly, NEVER queries the profile table itself.

-- Read: Authenticated users can see profiles
CREATE POLICY "profiles_read_v1" 
ON public.profiles FOR SELECT 
TO authenticated 
USING (true);

-- Update Own: Only if UID matches the row ID.
CREATE POLICY "profiles_update_self_v1" 
ON public.profiles FOR UPDATE 
TO authenticated 
USING (auth.uid() = id) 
WITH CHECK (auth.uid() = id);

-- Update Others (Admin): Only if role 'SUPER_ADMIN' is in your Login Token
CREATE POLICY "profiles_update_admin_v1" 
ON public.profiles FOR UPDATE 
TO authenticated 
USING ( (auth.jwt() -> 'user_metadata' ->> 'role') = 'SUPER_ADMIN' );

-- Insert Policy
CREATE POLICY "profiles_insert_v1" 
ON public.profiles FOR INSERT 
TO authenticated 
WITH CHECK (auth.uid() = id OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'SUPER_ADMIN');

-- Delete Policy
CREATE POLICY "profiles_delete_v1" 
ON public.profiles FOR DELETE 
TO authenticated 
USING ( (auth.jwt() -> 'user_metadata' ->> 'role') = 'SUPER_ADMIN' );

-- 4. Re-enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 5. Fix Counters
UPDATE public.pharmacies p SET used_licenses = (SELECT count(*) FROM public.licenses l WHERE l.pharmacy_id = p.id);
