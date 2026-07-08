# PharmaVia — Supabase RLS Security Audit

**Date:** 2026-07-08  
**Scope:** All 13 tables in `public` schema

---

## Coverage Summary

| Table | RLS | SELECT | INSERT | UPDATE | DELETE | Status |
|-------|-----|--------|--------|--------|--------|--------|
| profiles | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ OK |
| medications | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ OK |
| doses | ✅ | ✅ | ⚠️ | ✅ | ⚠️ | ⚠️ REVIEW |
| vitals | ✅ | ✅ | ⚠️ | ✅ | ✅ | ⚠️ REVIEW |
| connections | ✅ | ✅ | ⚠️ | ✅ | ✅ | ⚠️ REVIEW |
| caregiver_requests | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ OK |
| pharmacies | ✅ | ⚠️ | ✅ | ✅ | ✅ | ⚠️ NOTE |
| licenses | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ OK |
| offers | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ OK |
| refill_requests | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ OK |
| hub_requests | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ OK |
| user_notifications | ✅ | ✅ | 🔴 | ✅ | ✅ | 🔴 CRITICAL |
| push_subscriptions | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ OK |

---

## 🔴 Critical Findings

### 1. `user_notifications` — Unrestricted INSERT
**Policy:** `FOR INSERT WITH CHECK (true)`  
**Risk:** Any authenticated user can insert notifications into **any other user's** notification inbox. A malicious user could spam or inject misleading notifications for any user_id.

**Root cause:** The app inserts notifications cross-user from the client (pharmacy admin notifying a patient). This required a permissive INSERT policy.

**Fix:** Move all cross-user notification inserts into Supabase Edge Functions (service-role, bypasses RLS). Then tighten the INSERT policy.

```sql
-- Run in Supabase SQL Editor after migrating inserts to Edge Functions:
DROP POLICY IF EXISTS user_notifications_insert ON public.user_notifications;
CREATE POLICY user_notifications_insert ON public.user_notifications
  FOR INSERT WITH CHECK (
    user_id = auth.uid()            -- user notifying themselves (system alerts)
    OR public.is_super_admin()      -- super admin
  );
```

**Interim mitigation (current code):** The Edge Function `send-push` already uses service role. Migrate the `supabase.from('user_notifications').insert(...)` calls in `updateRefillStatus` and `requestRefill` (store.ts) to use the Edge Function instead of client-side direct inserts.

---

## ⚠️ Medium Findings

### 2. `doses` INSERT — Missing caregiver permission check
**Policy:** `FOR INSERT WITH CHECK (patient_id = auth.uid() OR EXISTS (SELECT 1 FROM connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid()))`  
**Risk:** Any connected caregiver can insert doses for a patient regardless of their `canAdd` permission. This is inconsistent with the `medications_insert` policy which correctly checks `(permissions->>'canAdd')::boolean = true`.

**Fix:**
```sql
DROP POLICY IF EXISTS doses_insert ON public.doses;
CREATE POLICY doses_insert ON public.doses
  FOR INSERT WITH CHECK (
    patient_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.connections
      WHERE patient_id = doses.patient_id
        AND caregiver_id = auth.uid()
        AND (permissions->>'canAdd')::boolean = true
    )
  );
```

### 3. `doses` DELETE — Missing caregiver permission check
**Policy:** `FOR DELETE USING (patient_id = auth.uid() OR EXISTS (SELECT 1 FROM connections WHERE ... caregiver_id = auth.uid()))`  
**Risk:** Any connected caregiver can delete doses regardless of permissions.

**Fix:**
```sql
DROP POLICY IF EXISTS doses_delete ON public.doses;
CREATE POLICY doses_delete ON public.doses
  FOR DELETE USING (
    patient_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.connections
      WHERE patient_id = doses.patient_id
        AND caregiver_id = auth.uid()
        AND (permissions->>'edit')::boolean = true
    )
  );
```

### 4. `vitals` INSERT — Missing caregiver permission check
**Policy:** `FOR INSERT WITH CHECK (patient_id = auth.uid() OR EXISTS (SELECT 1 FROM connections WHERE ...))`  
**Risk:** Any connected caregiver can insert vitals without explicit permission.

**Fix:**
```sql
DROP POLICY IF EXISTS vitals_insert ON public.vitals;
CREATE POLICY vitals_insert ON public.vitals
  FOR INSERT WITH CHECK (
    patient_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.connections
      WHERE patient_id = vitals.patient_id
        AND caregiver_id = auth.uid()
        AND (permissions->>'edit')::boolean = true
    )
  );
```

### 5. `connections` INSERT — Caregiver can self-insert connections
**Policy:** `FOR INSERT WITH CHECK (caregiver_id = auth.uid() OR patient_id = auth.uid())`  
**Risk:** A caregiver can directly insert a connection record without going through the `caregiver_requests` approval flow, bypassing the patient's consent.

**Fix:** Restrict INSERT to the patient only (the patient creates the connection after approving a request):
```sql
DROP POLICY IF EXISTS connections_insert ON public.connections;
CREATE POLICY connections_insert ON public.connections
  FOR INSERT WITH CHECK (patient_id = auth.uid());
```
> **Note:** Verify the `approveRequest` store action inserts with `patient_id = currentUser.id` (it does — the patient is the one calling `approveRequest`). ✓

---

## ⚠️ Informational / Low

### 6. `pharmacies` SELECT — Public exposure of sensitive fields
**Policy:** `FOR SELECT USING (true)` — all pharmacy rows visible to all authenticated users.  
**Risk:** `webhook_url`, internal config, and `admin_id` are readable by any authenticated user. This is a low risk since the webhook URL alone cannot be used to harm the system, but it's better practice to limit exposure.

**Note:** Column-level security in Supabase requires a view or a function. For now this is acceptable since the pharmacy listing feature requires public readability. Consider creating a view that excludes `webhook_url` and `admin_id` for non-admin reads in a future iteration.

### 7. `offers` private offers not readable by licensed patients
**Policy:** `is_private = false OR admin_id = auth.uid()`  
**Note:** Private offers are only readable by the pharmacy admin. If private offers are intended for specific licensed patients, a policy clause should be added:
```sql
OR EXISTS (
  SELECT 1 FROM public.licenses l
  WHERE l.pharmacy_id = offers.pharmacy_id
    AND LOWER(TRIM(l.patient_email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
)
```
If private offers are pharmacy-admin-only (e.g., internal marketing drafts), the current policy is correct.

---

## ✅ Well-Implemented Areas

- **profiles**: No infinite recursion (uses JWT claims for super-admin check, not role lookup in profiles)
- **licenses**: Correct multi-party access (pharmacy admin + patient via JWT email + caregiver function + super-admin)
- **caregiver_requests**: Properly enforces that only caregivers can request and only patients can approve
- **hub_requests**: Correctly restricts updates to pharmacy admins only
- **refill_requests**: Correct multi-party access with proper UPDATE restriction (pharmacy only)
- **push_subscriptions**: Self-only access
- **is_super_admin()**: Uses JWT claims only — zero table reads, no recursion risk
- **is_caregiver_for_license()**: Uses `auth.users` instead of `profiles` to avoid RLS cycles
- **find_patient_by_code()**: SECURITY DEFINER, returns only `(id, name)` — no PII leakage

---

## SQL Fix Script (Run in Supabase SQL Editor)

```sql
-- ================================================================
-- PHARMAVIA RLS PATCH — 2026-07-08
-- Fixes: doses, vitals, connections permission gaps
-- ================================================================

-- Fix 2: doses INSERT — require canAdd permission for caregivers
DROP POLICY IF EXISTS doses_insert ON public.doses;
CREATE POLICY doses_insert ON public.doses
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections
    WHERE patient_id = doses.patient_id
      AND caregiver_id = auth.uid()
      AND (permissions->>'canAdd')::boolean = true
  )
);

-- Fix 3: doses DELETE — require edit permission for caregivers
DROP POLICY IF EXISTS doses_delete ON public.doses;
CREATE POLICY doses_delete ON public.doses
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections
    WHERE patient_id = doses.patient_id
      AND caregiver_id = auth.uid()
      AND (permissions->>'edit')::boolean = true
  )
);

-- Fix 4: vitals INSERT — require edit permission for caregivers
DROP POLICY IF EXISTS vitals_insert ON public.vitals;
CREATE POLICY vitals_insert ON public.vitals
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.connections
    WHERE patient_id = vitals.patient_id
      AND caregiver_id = auth.uid()
      AND (permissions->>'edit')::boolean = true
  )
);

-- Fix 5: connections INSERT — patient-only (enforces caregiver_requests flow)
DROP POLICY IF EXISTS connections_insert ON public.connections;
CREATE POLICY connections_insert ON public.connections
FOR INSERT WITH CHECK (patient_id = auth.uid());

-- ================================================================
-- VERIFICATION QUERIES
-- ================================================================
-- Confirm all tables still have RLS enabled:
SELECT tablename, rowsecurity AS rls_enabled
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;

-- Confirm updated policy counts:
SELECT tablename, COUNT(*) AS policy_count
FROM pg_policies WHERE schemaname = 'public'
GROUP BY tablename ORDER BY tablename;
```

---

## Action Priority

| # | Finding | Severity | Effort | Action |
|---|---------|----------|--------|--------|
| 1 | `user_notifications` open INSERT | 🔴 Critical | High | Migrate cross-user inserts to Edge Function, then tighten policy |
| 2 | `doses` INSERT no permission check | ⚠️ Medium | Low | Run Fix SQL above |
| 3 | `doses` DELETE no permission check | ⚠️ Medium | Low | Run Fix SQL above |
| 4 | `vitals` INSERT no permission check | ⚠️ Medium | Low | Run Fix SQL above |
| 5 | `connections` caregiver self-insert | ⚠️ Medium | Low | Run Fix SQL above |
| 6 | `pharmacies` webhook_url exposure | ℹ️ Low | Medium | Future: view with column filtering |
| 7 | `offers` private not shown to patients | ℹ️ Info | Low | Clarify design intent |
