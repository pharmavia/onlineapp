# Complete Setup Guide - From Empty Database to Testing

Complete step-by-step guide to get your PharmaVia app running with Supabase and ready for testing with clients.

---

## 🔧 Prerequisites

- ✅ GitHub repository connected to Vercel
- ✅ Supabase project created
- ✅ Environment variables in `.env.example`:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  > ⚠️ The admin PIN is **not** a VITE_ variable — it lives exclusively as a Supabase Edge Function secret (`ADMIN_SECRET_PIN`). Never add it to `.env` or Vercel env vars.

---

## 📋 Step-by-Step Setup

### STEP 1: Copy Environment Variables

Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Verify the file contains:
```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

> ⚠️ **The admin PIN is NOT a VITE_ environment variable.** It is set as a Supabase Edge Function secret (`ADMIN_SECRET_PIN`) in the Supabase Dashboard → Settings → Edge Function Secrets. Adding it as a `VITE_` variable would expose it in the client bundle.

---

### STEP 2: Create Database Tables

**In Supabase Dashboard → SQL Editor**, run these 3 scripts in order:

1️⃣ **Copy & paste** `01_CREATE_TABLES.sql` → Run
   - Creates all 12 tables
   - Sets up indexes
   - Configures auto-create trigger

2️⃣ **Copy & paste** `02_ENABLE_RLS_POLICIES.sql` → Run
   - Enables Row-Level Security
   - Creates 40+ security policies

3️⃣ **Copy & paste** `03_SETUP_FINAL.sql` → Run
   - Adds onboarding columns
   - Runs verification queries (check Results)

All three should complete without errors ✓

---

### STEP 3: Create First Super Admin User

**In Supabase Dashboard → Authentication → Users:**

1. Click **"Create new user"**
2. Enter:
   - **Email**: `admin@pharmavia.local` (or your email)
   - **Password**: Create a strong password
   - ✅ Check **"Auto Confirm User"** (for dev/testing)
3. Click **"Create user"**
4. Copy the **UUID** from the new user

Example UUID: `550e8400-e29b-41d4-a716-446655440000`

**Back in SQL Editor:**

Open `04_BOOTSTRAP_SUPER_ADMIN.sql` and:
1. Replace `'YOUR_USER_ID_HERE'` with the UUID you copied
2. Replace `'admin@pharmavia.local'` with the email you used
3. Run the script

**Verify it worked:**
```sql
SELECT id, email, name, role, status FROM public.profiles WHERE role = 'SUPER_ADMIN';
```

Should return your super admin ✓

---

### STEP 4: Test Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`

**Test as Super Admin:**
1. Click "Admin Login" or use admin portal
2. Login with the email & password from Step 3
3. You should see the Admin Dashboard ✓

**Create Test Patient:**
1. Click "Signup as Patient"
2. Enter test credentials
3. Complete the onboarding
4. You should be in "Oggi" tab ✓

**Test Core Features:**
- ✅ Add medication
- ✅ Add vital record
- ✅ Mark dose as taken
- ✅ View profile
- ✅ Change settings (dark mode, large text, etc.)

---

### STEP 5: Create Demo Accounts

Create 2-3 test accounts to demo flows:

**Account 1: Patient**
- Email: `patient@demo.local`
- Name: Demo Patient
- Role: BASE_PATIENT
- Use for: Medication management, dose tracking

**Account 2: Caregiver**
- Email: `caregiver@demo.local`
- Name: Demo Caregiver
- Role: CAREGIVER
- Use for: Monitoring patient doses, connecting to patients

**Account 3: Pharmacy Admin**
- Email: `pharmacy@demo.local`
- Name: Demo Pharmacy
- Role: PHARMACY_ADMIN
- Use for: Managing licenses, offers, refills

**To create pharmacy admin:**
1. Signup as a patient first (any email)
2. In SQL Editor, update their role:
```sql
UPDATE public.profiles 
SET role = 'PHARMACY_ADMIN' 
WHERE email = 'pharmacy@demo.local';
```

---

### STEP 6: Test Key Flows

#### Flow 1: Patient → Caregiver Connection
1. Login as **Patient**
2. Go to Profile → Share Access
3. Share the patient code
4. Login as **Caregiver**
5. Enter the patient code
6. Request connection
7. Login as **Patient** → Approve request
8. Both should see connection established ✓

#### Flow 2: Add & Track Medication
1. Login as **Patient**
2. Go to "Terapia" (Therapy) tab
3. Click "+" to add medication
4. Fill in: Name, Dosage, Frequency, Times
5. Go to "Oggi" (Today) tab
6. See scheduled doses
7. Mark dose as "Taken" ✓

#### Flow 3: Pharmacy Integration
1. Login as **Pharmacy Admin**
2. Go to Dashboard → Create Pharmacy
3. Fill in pharmacy details, location
4. Create a patient license (assign email)
5. Create offers (promotions)
6. Login as **Patient** with that email
7. See pharmacy offers ✓

---

### STEP 7: Deploy to Vercel

```bash
git add .
git commit -m "Ready for production - Super admin configured and tested"
git push origin main
```

**In Vercel Dashboard:**

1. Go to Project Settings → Environment Variables
2. Add:
   ```
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
   > ⚠️ Do **not** add `VITE_ADMIN_SECRET_PIN` here. The admin PIN is set in Supabase Dashboard → Settings → Edge Function Secrets as `ADMIN_SECRET_PIN`.
3. Redeploy the project

Visit your Vercel URL and test again ✓

---

## 🎯 Ready for Client Demo

Your app is now ready to demo with:

✅ Full database with all tables
✅ Row-level security protecting data
✅ Multiple user roles (patient, caregiver, pharmacy, admin)
✅ Working connections and permissions
✅ Medication & dose tracking
✅ Vital records
✅ Pharmacy integration
✅ Notifications
✅ Dark mode, large text, TTS accessibility
✅ Italian language support

---

## 📱 Demo Scenarios for Clients

### Scenario 1: Elderly Patient with Caregiver
- **Patient**: Takes 3 medications daily
- **Caregiver**: Monitors doses, gets alerts if missed
- **Demo**: Add meds → Create doses → Caregiver approves → Patient marks taken

### Scenario 2: Pharmacy Integration
- **Pharmacy Admin**: Creates offers for hub patients
- **Patient**: Gets licensed → Sees exclusive offers
- **Demo**: Create license → Offer shows → Patient can refill

### Scenario 3: Multiple Caregivers
- **Patient**: Has family caregiver + healthcare provider
- **Caregivers**: Different permission levels
- **Demo**: Add connections → Manage permissions → Each sees only allowed data

---

## 🔒 Security Notes for Production

Before going fully live:

1. **Change Admin PIN**: Update `ADMIN_SECRET_PIN` in Supabase Dashboard → Settings → Edge Function Secrets to a unique, strong value
2. **Use real emails**: Replace test emails with actual user emails
3. **Enable email verification**: In Supabase Auth settings
4. **Set strong passwords**: For all demo accounts
5. **Enable HTTPS**: Vercel does this automatically
6. **Review RLS policies**: Verify all policies in `02_ENABLE_RLS_POLICIES.sql`
7. **Enable backups**: In Supabase Dashboard → Settings → Backups
8. **Monitor usage**: Set up alerts in Supabase for resource usage

---

## ✅ Checklist Before Client Demo

- [ ] All 3 database setup scripts ran successfully
- [ ] Super admin created and can login
- [ ] 2-3 test accounts created
- [ ] All core flows tested locally
- [ ] Dark mode works
- [ ] Large text works
- [ ] TTS works (if enabled)
- [ ] Caregiver connection works
- [ ] Pharmacy offers work
- [ ] App deployed to Vercel
- [ ] Environment variables set in Vercel
- [ ] Vercel deployment tested

---

## 📞 Troubleshooting

| Issue | Solution |
|-------|----------|
| "Supabase config missing" | Check `.env` file has VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY |
| Login fails | Verify user email/password in Supabase Auth users list |
| RLS policy error | Re-run `02_ENABLE_RLS_POLICIES.sql` |
| Can't see data | Check RLS policies allow your role |
| Caregiver can't connect | Verify patient code matches |
| Pharmacy offers don't show | Verify patient email matches license email (case-insensitive) |

---

## 🚀 You're Ready!

Your PharmaVia app is now:
- ✅ Fully functional
- ✅ Secure with RLS
- ✅ Ready for client demos
- ✅ Deployed to production on Vercel

Go impress your clients! 🎉
