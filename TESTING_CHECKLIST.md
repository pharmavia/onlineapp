# Pre-Production Testing Checklist

**Before deploying to Vercel, run these exact tests to verify all security and reliability fixes.**

---

## 🔴 CRITICAL - Backend SQL Fixes First

**⚠️ RUN THESE IN SUPABASE SQL EDITOR BEFORE ANY OTHER TESTS**

See `BACKEND_SQL_FIXES.sql` for complete script.

Verify they applied:
```sql
-- Check RLS enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('profiles', 'medications', 'doses', 'connections', 'caregiver_requests', 'licenses', 'hub_requests');

-- Should return rowsecurity = true for all tables
```

---

## ✅ Test 1: Registration Error Handling

### Test 1a: Caregiver with Invalid Pairing Code
**Purpose:** Verify registration fails BEFORE account creation (not after)

**Steps:**
1. Go to registration screen
2. Select "Caregiver" role
3. Enter name: "Test Caregiver"
4. Enter email: "test-caregiver@example.com"
5. Enter password: "TestPass123!"
6. Enter pairing code: "PV-INVALID"
7. Click "Registrati"

**Expected Result:**
- ❌ Registration fails with message: "CODICE PAZIENTE NON VALIDO - VERIFICA IL CODICE E RIPROVA"
- ❌ No account created (verify in Supabase Auth dashboard - user should NOT exist)
- ✅ User can try again with different code

**Bug if different:**
- If account created but no connection → Caregiver validation not working

---

### Test 1b: Duplicate Email Registration
**Purpose:** Verify clear error message on duplicate email

**Steps:**
1. Register patient with email "patient1@example.com"
2. Log out
3. Try to register again with same email

**Expected Result:**
- ❌ Error message about email already in use
- ✅ Clear, user-friendly error (not technical Supabase error)

---

## ✅ Test 2: Silent Failure Detection

### Test 2a: Add Medication with Database Error
**Purpose:** Verify medication add errors are shown to user

**Setup:**
1. Log in as patient
2. Open browser DevTools → Console
3. Temporarily disable network OR modify the medication insert to trigger error

**Steps:**
1. Try to add a medication
2. Watch console and UI

**Expected Result:**
- ❌ Operation fails
- ✅ Console shows: "Add medication error: [error details]"
- ✅ UI shows error toast or message (if UI handles thrown error)
- ✅ Medication NOT added to UI list

**Bug if different:**
- If medication appears in UI but not in database → Silent failure still exists

---

### Test 2b: Delete Medication Error Handling
**Steps:**
1. Create a medication
2. Go to Supabase → SQL Editor
3. Manually lock the medications table: `LOCK TABLE medications;` (in a transaction)
4. In app, try to delete the medication

**Expected Result:**
- ❌ Delete fails
- ✅ Error logged to console
- ✅ User sees error message
- ✅ Medication still visible in UI

---

## ✅ Test 3: Account Deletion

### Test 3a: Full Account Deletion (After Backend Fixes)
**Purpose:** Verify complete cleanup of all user data

**Steps:**
1. Create a test patient account
2. Add 2 medications
3. Record a few doses
4. Create a connection with a caregiver (optional)
5. Go to Profile → Account Deletion
6. Click "Elimina Definitivamente"
7. Confirm deletion

**Expected Result:**
- ✅ Account deleted
- ✅ Redirected to login screen
- ✅ Cannot log back in

**Verify in Supabase:**
```sql
-- Replace USER_ID with the deleted user's ID
SELECT * FROM auth.users WHERE id = 'USER_ID';  -- Should be empty
SELECT * FROM profiles WHERE id = 'USER_ID';  -- Should be empty
SELECT * FROM medications WHERE patient_id = 'USER_ID';  -- Should be empty
SELECT * FROM doses WHERE patient_id = 'USER_ID';  -- Should be empty
SELECT * FROM connections WHERE patient_id = 'USER_ID' OR caregiver_id = 'USER_ID';  -- Should be empty
```

**Bug if different:**
- If auth.users record remains → Backend trigger not working
- If medications/doses remain → Cascade delete not configured

---

### Test 3b: Confirmation Dialog
**Purpose:** Verify user must confirm before deletion

**Steps:**
1. Log in as any user
2. Go to Profile → Account Deletion
3. Should see warning text and cancel button

**Expected Result:**
- ✅ Two-step process (initial button, then confirmation screen)
- ✅ Warning text clearly explains data will be permanently deleted
- ✅ Cancel button works

---

## ✅ Test 4: RLS Policy Security

### Test 4a: Patient Cannot Read Other Patients' Profiles
**Purpose:** Verify profiles RLS policy is role-based

**Setup:**
1. Create two patient accounts: patient1@example.com and patient2@example.com
2. Log in as patient1

**Test:**
Open browser console and run:
```javascript
const { data, error } = await supabase
  .from('profiles')
  .select('*')
  .neq('id', usePharmaviaStore.getState().currentUser.id);

console.log('Other profiles visible:', data);
```

**Expected Result:**
- ❌ `data` should be empty array `[]`
- ✅ OR `error` should indicate no permission

**Bug if different:**
- If `data` contains other patients' profiles → RLS policy not applied (CRITICAL)

---

### Test 4b: Caregiver Can Only Read Connected Patients' Medications
**Purpose:** Verify medications RLS enforces connection-based access

**Setup:**
1. Create patient1 with medications
2. Create patient2 with medications
3. Create caregiver1 connected ONLY to patient1

**Test (as caregiver1):**
```javascript
const { data, error } = await supabase.from('medications').select('*');
console.log('Visible medications:', data);
```

**Expected Result:**
- ✅ Can see patient1's medications (connected)
- ❌ Cannot see patient2's medications (not connected)

**Bug if different:**
- If sees all medications → RLS not working (CRITICAL)

---

### Test 4c: Pharmacy Admin Can Only See Licensed Patients
**Purpose:** Verify pharmacy license-based access control

**Setup:**
1. Create pharmacy1 with admin1
2. Create patient1 with license for pharmacy1
3. Create patient2 with NO license

**Test (as admin1):**
```javascript
const { data, error } = await supabase
  .from('profiles')
  .select('*')
  .eq('role', 'HUB_PATIENT');

console.log('Visible patients:', data);
```

**Expected Result:**
- ✅ Can see patient1 (has license)
- ❌ Cannot see patient2 (no license)

**Bug if different:**
- If sees all patients → RLS licenses policy not working

---

## ✅ Test 5: Sync Recovery After Error

### Test 5a: App Recovers from Failed Initial Sync
**Purpose:** Verify syncRef reset allows retry after error

**Setup:**
1. Open DevTools → Network tab
2. Set network throttling to "Offline"
3. Log in (will fail to sync)
4. Re-enable network

**Steps:**
1. Wait a moment (or refresh page)
2. Watch if app retries data fetch

**Expected Result:**
- ✅ After network restored, app automatically refetches data
- ✅ No permanent "loading" state
- ✅ Data appears after retry

**Bug if different:**
- If stuck in loading forever → syncRef not reset on error

---

## ✅ Test 6: Medication Remaining Doses

### Test 6a: Manual Dose Count Preserved
**Purpose:** Verify remaining_doses not overwritten when total_doses updated

**Steps:**
1. Create medication with total doses = 30
2. Manually set remaining doses = 15 (user took 15 already)
3. Edit medication and change total doses to 40
4. Save

**Expected Result:**
- ✅ Total doses = 40
- ✅ Remaining doses = 15 (NOT changed to 40)

**Bug if different:**
- If remaining doses changed to 40 → Bug still exists

---

## ✅ Test 7: Notification Operations

### Test 7a: Mark Notification as Read
**Steps:**
1. Create a notification (via any action that triggers notification)
2. Click to mark as read
3. Check console for errors

**Expected Result:**
- ✅ Notification marked as read in UI
- ✅ No console errors
- ✅ Persists after refresh

**Bug if different:**
- If console shows database errors → Error handling not applied

---

### Test 7b: Delete Notification
**Steps:**
1. Create a notification
2. Delete it
3. Watch console

**Expected Result:**
- ✅ Notification removed from UI
- ✅ No console errors
- ✅ Gone after refresh

---

## ✅ Test 8: Offer Management (Pharmacy Admin)

### Test 8a: Create Offer with Error
**Setup:** Log in as pharmacy admin

**Steps:**
1. Try to create an offer with very long title (> 500 chars) to trigger DB constraint
2. Watch for error handling

**Expected Result:**
- ❌ Operation fails
- ✅ Error logged to console
- ✅ User sees error message
- ✅ UI doesn't show the offer

---

## ✅ Test 9: Connection Management

### Test 9a: Update Connection Permissions (Patient)
**Setup:**
1. Patient has connected caregiver
2. Log in as patient

**Steps:**
1. Go to Profile → Connections
2. Edit caregiver permissions
3. Toggle some permissions off
4. Save

**Expected Result:**
- ✅ Permissions updated
- ✅ Changes visible to caregiver immediately
- ✅ No console errors

---

### Test 9b: Delete Connection
**Steps:**
1. Patient deletes caregiver connection
2. Watch console

**Expected Result:**
- ✅ Connection removed
- ✅ Caregiver can no longer see patient data
- ✅ No console errors

---

## ✅ Test 10: Multi-Role Security

### Test 10a: Super Admin Full Access
**Purpose:** Verify super admin can read all profiles

**Setup:** Log in as SUPER_ADMIN

**Test:**
```javascript
const { data, error } = await supabase.from('profiles').select('*');
console.log('Total profiles visible:', data.length);
```

**Expected Result:**
- ✅ Can see ALL profiles in system
- ✅ No RLS restrictions

---

## 🎯 Quick Smoke Test (5 minutes)

**Run this before every deployment:**

1. ✅ Register new patient → succeeds
2. ✅ Log in → succeeds
3. ✅ Add medication → succeeds, no console errors
4. ✅ Update medication → succeeds, no console errors
5. ✅ Delete medication → succeeds, no console errors
6. ✅ Log out → succeeds
7. ✅ Register caregiver with invalid code → fails with clear error
8. ✅ Register caregiver with valid patient code → succeeds
9. ✅ Caregiver can see only connected patient's data
10. ✅ Profile deletion → shows confirmation, completes successfully

---

## 📊 Test Results Template

```
Date: ___________
Tester: ___________
Environment: [ ] Local [ ] Staging [ ] Production

[ ] Test 1a: Caregiver Invalid Code - PASS / FAIL
[ ] Test 1b: Duplicate Email - PASS / FAIL
[ ] Test 2a: Medication Error Handling - PASS / FAIL
[ ] Test 2b: Delete Medication Error - PASS / FAIL
[ ] Test 3a: Account Deletion - PASS / FAIL
[ ] Test 3b: Confirmation Dialog - PASS / FAIL
[ ] Test 4a: Profile RLS - PASS / FAIL
[ ] Test 4b: Medication RLS - PASS / FAIL
[ ] Test 4c: Pharmacy License RLS - PASS / FAIL
[ ] Test 5a: Sync Recovery - PASS / FAIL
[ ] Test 6a: Remaining Doses - PASS / FAIL
[ ] Test 7a: Mark Read - PASS / FAIL
[ ] Test 7b: Delete Notification - PASS / FAIL
[ ] Test 8a: Offer Error - PASS / FAIL
[ ] Test 9a: Update Permissions - PASS / FAIL
[ ] Test 9b: Delete Connection - PASS / FAIL
[ ] Test 10a: Super Admin - PASS / FAIL

Notes:
_______________________________
_______________________________
```

---

## 🚨 CRITICAL: DO NOT DEPLOY IF:

- ❌ Test 4a fails (Profile RLS) → Users can see each other's emails
- ❌ Test 4b fails (Medication RLS) → Health data exposed
- ❌ Test 3a fails (Account deletion) → GDPR compliance issue
- ❌ Backend SQL not applied → All RLS tests will fail
