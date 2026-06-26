-- ================================================================
-- PHARMAVIA PRODUCTION SECURITY FIXES
-- ================================================================
-- Run this script in Supabase SQL Editor BEFORE deploying to production
-- Date: 2026-06-26
-- Critical: Fixes RLS policies and cascade deletes
-- ================================================================

-- ================================================================
-- 1. FIX CRITICAL RLS POLICY: profiles_read_v1
-- ================================================================
-- Current: USING (true) allows ALL authenticated users to read ALL profiles
-- This exposes emails, patient codes, pharmacy assignments to anyone logged in

DROP POLICY IF EXISTS profiles_read_v1 ON public.profiles;

-- New role-based policy
CREATE POLICY profiles_read_v2 ON public.profiles
FOR SELECT USING (
  -- User can read own profile
  auth.uid() = id  
  
  OR 
  
  -- Super admins can read all profiles
  (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'SUPER_ADMIN'
  
  OR
  
  -- Caregivers can read profiles of patients they're connected to
  EXISTS (
    SELECT 1 FROM public.connections 
    WHERE caregiver_id = auth.uid() 
    AND patient_id = profiles.id
  )
  
  OR
  
  -- Patients can read profiles of their connected caregivers
  EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = auth.uid() 
    AND caregiver_id = profiles.id
  )
  
  OR
  
  -- Pharmacy admins can read profiles of patients with licenses at their pharmacy
  EXISTS (
    SELECT 1 FROM public.licenses l
    JOIN public.pharmacies p ON l.pharmacy_id = p.id
    WHERE p.admin_id = auth.uid() 
    AND LOWER(TRIM(l.patient_email)) = LOWER(TRIM(profiles.email))
  )
);

-- ================================================================
-- 2. ADD RLS TO MEDICATIONS TABLE
-- ================================================================

ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;

-- Read: Own medications or connected caregiver
CREATE POLICY medications_read ON public.medications
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = medications.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'view')::boolean = true
  )
);

-- Insert: Own medications or caregiver with 'canAdd' permission
CREATE POLICY medications_insert ON public.medications
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = medications.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'canAdd')::boolean = true
  )
);

-- Update: Own medications or caregiver with 'edit' permission
CREATE POLICY medications_update ON public.medications
FOR UPDATE USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = medications.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'edit')::boolean = true
  )
);

-- Delete: Own medications or caregiver with 'edit' permission
CREATE POLICY medications_delete ON public.medications
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = medications.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'edit')::boolean = true
  )
);

-- ================================================================
-- 3. ADD RLS TO DOSES TABLE
-- ================================================================

ALTER TABLE public.doses ENABLE ROW LEVEL SECURITY;

-- Read: Own doses or connected caregiver with 'view' permission
CREATE POLICY doses_read ON public.doses
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = doses.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'view')::boolean = true
  )
);

-- Insert: System-generated doses (allow all authenticated users to create)
-- Note: Doses are typically created by generateDailyDoses, not direct user insert
CREATE POLICY doses_insert ON public.doses
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = doses.patient_id 
    AND caregiver_id = auth.uid()
  )
);

-- Update: Own doses or caregiver with 'confirm' permission
CREATE POLICY doses_update ON public.doses
FOR UPDATE USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = doses.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'confirm')::boolean = true
  )
);

-- Delete: Own doses or connected caregiver
CREATE POLICY doses_delete ON public.doses
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = doses.patient_id 
    AND caregiver_id = auth.uid()
  )
);

-- ================================================================
-- 4. ADD RLS TO CONNECTIONS TABLE
-- ================================================================

ALTER TABLE public.connections ENABLE ROW LEVEL SECURITY;

-- Read: Both caregiver and patient can read their connections
CREATE POLICY connections_read ON public.connections
FOR SELECT USING (
  caregiver_id = auth.uid() OR patient_id = auth.uid()
);

-- Insert: Only system creates connections (via caregiver_requests approval)
-- Allow authenticated users to insert if they're the caregiver
CREATE POLICY connections_insert ON public.connections
FOR INSERT WITH CHECK (
  caregiver_id = auth.uid() OR patient_id = auth.uid()
);

-- Update: Only patient can update permissions
CREATE POLICY connections_update ON public.connections
FOR UPDATE USING (
  patient_id = auth.uid()
);

-- Delete: Both caregiver and patient can delete connection
CREATE POLICY connections_delete ON public.connections
FOR DELETE USING (
  caregiver_id = auth.uid() OR patient_id = auth.uid()
);

-- ================================================================
-- 5. ADD RLS TO CAREGIVER_REQUESTS TABLE
-- ================================================================

ALTER TABLE public.caregiver_requests ENABLE ROW LEVEL SECURITY;

-- Read: Both caregiver and patient can read requests
CREATE POLICY caregiver_requests_read ON public.caregiver_requests
FOR SELECT USING (
  caregiver_id = auth.uid() OR patient_id = auth.uid()
);

-- Insert: Only caregiver can create request
CREATE POLICY caregiver_requests_insert ON public.caregiver_requests
FOR INSERT WITH CHECK (
  caregiver_id = auth.uid()
);

-- Update: Only patient can update (approve/reject)
CREATE POLICY caregiver_requests_update ON public.caregiver_requests
FOR UPDATE USING (
  patient_id = auth.uid()
);

-- Delete: Both can delete (patient rejects, caregiver cancels)
CREATE POLICY caregiver_requests_delete ON public.caregiver_requests
FOR DELETE USING (
  caregiver_id = auth.uid() OR patient_id = auth.uid()
);

-- ================================================================
-- 6. ADD RLS TO LICENSES TABLE
-- ================================================================

ALTER TABLE public.licenses ENABLE ROW LEVEL SECURITY;

-- Read: Patient with matching email or pharmacy admin
CREATE POLICY licenses_read ON public.licenses
FOR SELECT USING (
  LOWER(TRIM(patient_email)) = LOWER(TRIM((
    SELECT email FROM public.profiles WHERE id = auth.uid()
  )))
  OR EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = licenses.pharmacy_id
  )
);

-- Insert: Only pharmacy admin can create licenses
CREATE POLICY licenses_insert ON public.licenses
FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = pharmacy_id
  )
);

-- Update: Only pharmacy admin can update
CREATE POLICY licenses_update ON public.licenses
FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = licenses.pharmacy_id
  )
);

-- Delete: Only pharmacy admin can delete
CREATE POLICY licenses_delete ON public.licenses
FOR DELETE USING (
  EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = pharmacy_id
  )
);

-- ================================================================
-- 7. ADD RLS TO HUB_REQUESTS TABLE
-- ================================================================

ALTER TABLE public.hub_requests ENABLE ROW LEVEL SECURITY;

-- Read: Patient who created request or pharmacy admin
CREATE POLICY hub_requests_read ON public.hub_requests
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = hub_requests.pharmacy_id
  )
);

-- Insert: Only patient can create hub request
CREATE POLICY hub_requests_insert ON public.hub_requests
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
);

-- Update: Only pharmacy admin can update (approve/process)
CREATE POLICY hub_requests_update ON public.hub_requests
FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = hub_requests.pharmacy_id
  )
);

-- Delete: Patient can delete own request, pharmacy admin can delete any
CREATE POLICY hub_requests_delete ON public.hub_requests
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = pharmacy_id
  )
);

-- ================================================================
-- 8. ADD RLS TO VITALS TABLE
-- ================================================================

ALTER TABLE public.vitals ENABLE ROW LEVEL SECURITY;

-- Read: Own vitals or connected caregiver
CREATE POLICY vitals_read ON public.vitals
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = vitals.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'view')::boolean = true
  )
);

-- Insert: Own vitals or connected caregiver
CREATE POLICY vitals_insert ON public.vitals
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = vitals.patient_id 
    AND caregiver_id = auth.uid()
  )
);

-- Update: Own vitals only
CREATE POLICY vitals_update ON public.vitals
FOR UPDATE USING (
  patient_id = auth.uid()
);

-- Delete: Own vitals only
CREATE POLICY vitals_delete ON public.vitals
FOR DELETE USING (
  patient_id = auth.uid()
);

-- ================================================================
-- 9. ADD RLS TO REFILL_REQUESTS TABLE
-- ================================================================

ALTER TABLE public.refill_requests ENABLE ROW LEVEL SECURITY;

-- Read: Patient who created request, pharmacy assigned, or connected caregiver
CREATE POLICY refill_requests_read ON public.refill_requests
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = refill_requests.pharmacy_id
  )
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = refill_requests.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'manageRefills')::boolean = true
  )
);

-- Insert: Patient or caregiver with permission
CREATE POLICY refill_requests_insert ON public.refill_requests
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections 
    WHERE patient_id = refill_requests.patient_id 
    AND caregiver_id = auth.uid()
    AND (permissions->>'manageRefills')::boolean = true
  )
);

-- Update: Pharmacy admin only (to change status)
CREATE POLICY refill_requests_update ON public.refill_requests
FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = pharmacy_id
  )
);

-- Delete: Patient or pharmacy admin
CREATE POLICY refill_requests_delete ON public.refill_requests
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = pharmacy_id
  )
);

-- ================================================================
-- 10. ADD RLS TO USER_NOTIFICATIONS TABLE
-- ================================================================

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

-- Read: Only own notifications
CREATE POLICY user_notifications_read ON public.user_notifications
FOR SELECT USING (
  user_id = auth.uid()
);

-- Insert: System can create for any user (notification creation is server-triggered)
CREATE POLICY user_notifications_insert ON public.user_notifications
FOR INSERT WITH CHECK (true);

-- Update: Only own notifications (mark as read)
CREATE POLICY user_notifications_update ON public.user_notifications
FOR UPDATE USING (
  user_id = auth.uid()
);

-- Delete: Only own notifications
CREATE POLICY user_notifications_delete ON public.user_notifications
FOR DELETE USING (
  user_id = auth.uid()
);

-- ================================================================
-- 11. ADD RLS TO OFFERS TABLE
-- ================================================================

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;

-- Read: Public offers visible to all, private offers only to licensed patients of that pharmacy
CREATE POLICY offers_read ON public.offers
FOR SELECT USING (
  is_private = false
  OR EXISTS (
    SELECT 1 FROM public.licenses l
    WHERE l.pharmacy_id = offers.pharmacy_id
    AND LOWER(TRIM(l.patient_email)) = LOWER(TRIM((
      SELECT email FROM public.profiles WHERE id = auth.uid()
    )))
  )
  OR EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = offers.pharmacy_id
  )
);

-- Insert: Only pharmacy admin
CREATE POLICY offers_insert ON public.offers
FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = pharmacy_id
  )
);

-- Update: Only pharmacy admin
CREATE POLICY offers_update ON public.offers
FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = pharmacy_id
  )
);

-- Delete: Only pharmacy admin
CREATE POLICY offers_delete ON public.offers
FOR DELETE USING (
  EXISTS (
    SELECT 1 FROM public.pharmacies 
    WHERE admin_id = auth.uid() 
    AND id = pharmacy_id
  )
);

-- ================================================================
-- 12. CONFIGURE CASCADE DELETES
-- ================================================================
-- When a profile is deleted, automatically delete all related data

-- Medications cascade
ALTER TABLE public.medications
  DROP CONSTRAINT IF EXISTS medications_patient_id_fkey,
  ADD CONSTRAINT medications_patient_id_fkey 
    FOREIGN KEY (patient_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

-- Doses cascade
ALTER TABLE public.doses
  DROP CONSTRAINT IF EXISTS doses_patient_id_fkey,
  ADD CONSTRAINT doses_patient_id_fkey 
    FOREIGN KEY (patient_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

ALTER TABLE public.doses
  DROP CONSTRAINT IF EXISTS doses_medication_id_fkey,
  ADD CONSTRAINT doses_medication_id_fkey 
    FOREIGN KEY (medication_id) 
    REFERENCES public.medications(id) 
    ON DELETE CASCADE;

-- Connections cascade (both caregiver and patient)
ALTER TABLE public.connections
  DROP CONSTRAINT IF EXISTS connections_patient_id_fkey,
  ADD CONSTRAINT connections_patient_id_fkey 
    FOREIGN KEY (patient_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

ALTER TABLE public.connections
  DROP CONSTRAINT IF EXISTS connections_caregiver_id_fkey,
  ADD CONSTRAINT connections_caregiver_id_fkey 
    FOREIGN KEY (caregiver_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

-- Caregiver requests cascade
ALTER TABLE public.caregiver_requests
  DROP CONSTRAINT IF EXISTS caregiver_requests_patient_id_fkey,
  ADD CONSTRAINT caregiver_requests_patient_id_fkey 
    FOREIGN KEY (patient_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

ALTER TABLE public.caregiver_requests
  DROP CONSTRAINT IF EXISTS caregiver_requests_caregiver_id_fkey,
  ADD CONSTRAINT caregiver_requests_caregiver_id_fkey 
    FOREIGN KEY (caregiver_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

-- Hub requests cascade
ALTER TABLE public.hub_requests
  DROP CONSTRAINT IF EXISTS hub_requests_patient_id_fkey,
  ADD CONSTRAINT hub_requests_patient_id_fkey 
    FOREIGN KEY (patient_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

-- Vitals cascade
ALTER TABLE public.vitals
  DROP CONSTRAINT IF EXISTS vitals_patient_id_fkey,
  ADD CONSTRAINT vitals_patient_id_fkey 
    FOREIGN KEY (patient_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

-- Refill requests cascade
ALTER TABLE public.refill_requests
  DROP CONSTRAINT IF EXISTS refill_requests_patient_id_fkey,
  ADD CONSTRAINT refill_requests_patient_id_fkey 
    FOREIGN KEY (patient_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

-- User notifications cascade
ALTER TABLE public.user_notifications
  DROP CONSTRAINT IF EXISTS user_notifications_user_id_fkey,
  ADD CONSTRAINT user_notifications_user_id_fkey 
    FOREIGN KEY (user_id) 
    REFERENCES public.profiles(id) 
    ON DELETE CASCADE;

-- ================================================================
-- 13. DELETE AUTH USER WHEN PROFILE DELETED (CRITICAL)
-- ================================================================
-- This requires SECURITY DEFINER function to access auth.users

-- Create function to delete auth user
CREATE OR REPLACE FUNCTION delete_auth_user_on_profile_delete()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Delete the auth.users record
  DELETE FROM auth.users WHERE id = OLD.id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION delete_auth_user_on_profile_delete() TO authenticated;

-- Drop existing trigger if it exists
DROP TRIGGER IF EXISTS on_profile_delete_remove_auth ON public.profiles;

-- Create trigger
CREATE TRIGGER on_profile_delete_remove_auth
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION delete_auth_user_on_profile_delete();

-- ================================================================
-- 14. VERIFICATION QUERIES
-- ================================================================
-- Run these to verify all policies were applied

-- Check RLS is enabled on all tables
SELECT 
  tablename, 
  rowsecurity as "RLS Enabled"
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN (
  'profiles', 'medications', 'doses', 'connections', 
  'caregiver_requests', 'licenses', 'hub_requests', 
  'vitals', 'refill_requests', 'user_notifications', 'offers'
)
ORDER BY tablename;

-- Check all RLS policies
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- Check CASCADE constraints
SELECT
  tc.table_name, 
  kcu.column_name,
  ccu.table_name AS foreign_table_name,
  rc.delete_rule
FROM information_schema.table_constraints AS tc 
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_name = tc.constraint_name
JOIN information_schema.referential_constraints AS rc
  ON tc.constraint_name = rc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'public'
  AND ccu.table_name = 'profiles'
ORDER BY tc.table_name;

-- ================================================================
-- SCRIPT COMPLETE
-- ================================================================
-- Next steps:
-- 1. Verify all queries returned expected results
-- 2. Run tests from TESTING_CHECKLIST.md
-- 3. Deploy frontend to Vercel
-- ================================================================
