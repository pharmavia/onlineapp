# Pharmavia – Full Setup Guide

Everything needed to bring up a fresh instance: database, edge functions, secrets, environment variables, and first admin login.

---

## Overview

| Step | What | Tool |
|------|------|------|
| 1 | Run 4 SQL scripts | Supabase SQL Editor |
| 2 | Deploy Edge Functions | Supabase CLI |
| 3 | Set Edge Function secrets | Supabase Dashboard or CLI |
| 4 | Bootstrap the super admin | Supabase SQL Editor |
| 5 | Set environment variables | `.env` + Vercel |
| 6 | Deploy frontend | Vercel (auto via git push) |

---

## Step 1 — Database: Run SQL Scripts in Order

Open **Supabase Dashboard → SQL Editor → New Query** and run each file in order.  
All scripts are in the `database/` folder and are safe to re-run.

### 1.1 `01_CREATE_TABLES.sql`
Creates all 12 tables, performance indexes, and three SECURITY DEFINER helper functions:

| Function | Purpose |
|----------|---------|
| `is_super_admin()` | Reads `auth.jwt()` — zero DB reads, no RLS recursion possible |
| `is_caregiver_for_license()` | Checks caregiver access via `auth.users` instead of `profiles` (breaks the RLS cycle) |
| `find_patient_by_code()` | Returns only `(id, name)` for caregiver pairing — prevents profile enumeration |

Also creates the `on_auth_user_created` trigger that auto-creates a `profiles` row on signup.

### 1.2 `02_ENABLE_RLS_POLICIES.sql`
Enables RLS on all 12 tables and creates all access policies.

Key design decisions (do **not** revert these — they prevent infinite recursion):
- `profiles_super_admin_*` policies use `auth.jwt() -> 'app_metadata' ->> 'role'` **inline** (no function call)
- `licenses_read` uses `auth.jwt() ->> 'email'` for the patient check instead of joining `profiles`

### 1.3 `03_SETUP_FINAL.sql`
Idempotent safety net: ensures all columns exist on any pre-existing database, backfills nulls, then prints verification queries you can review to confirm the setup.

Expected results after this script:
- 12 tables listed
- All tables: `rls_enabled = true`
- `profiles` has 7 policies; all other tables have 5
- `on_auth_user_created` trigger listed
- 3 helper functions listed

### 1.4 `04_BOOTSTRAP_SUPER_ADMIN.sql`
**Run this last and only once per environment.**

Before running:
1. Go to **Supabase Dashboard → Authentication → Users → Add user**
   - Email: your admin email
   - Password: a strong password
   - **Auto Confirm User: YES**
2. Copy the UUID shown in the user list
3. Open `04_BOOTSTRAP_SUPER_ADMIN.sql`, replace `v_admin_id` and `v_admin_email`, then run

The script inserts the profile row and sets `raw_app_meta_data.role = "SUPER_ADMIN"` on the auth user so that `is_super_admin()` works from the very first login.

---

## Step 2 — Edge Functions: Deploy

Install the Supabase CLI if not already installed:
```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR_PROJECT_REF
```

Deploy both functions:
```bash
supabase functions deploy verify-admin-pin
supabase functions deploy assign-license
```

The `assign-license` function handles three actions:
| Action | Caller | What it does |
|--------|--------|--------------|
| `assign-license` | Pharmacy admin dashboard | Sends branded **invite email** to new patient; links existing users |
| `revoke-license` | Pharmacy admin dashboard | Removes patient from hub |
| `provision-pharmacy` | Super admin dashboard | Creates pharmacy record + sends branded **invite email** to the new pharmacy admin — **no password required** |

Your project ref is the subdomain of your Supabase URL (e.g. `pqgjokbzopqcodakfhtw` from `https://pqgjokbzopqcodakfhtw.supabase.co`).

The `opening_hours` column in the `pharmacies` table is `TEXT` and stores a JSON string of this shape:
```json
{
  "lun": { "open": true,  "from": "08:30", "to": "12:30", "from2": "15:30", "to2": "19:30" },
  "mar": { "open": true,  "from": "08:30", "to": "12:30", "from2": "15:30", "to2": "19:30" },
  "mer": { "open": true,  "from": "08:30", "to": "12:30", "from2": "15:30", "to2": "19:30" },
  "gio": { "open": true,  "from": "08:30", "to": "12:30", "from2": "15:30", "to2": "19:30" },
  "ven": { "open": true,  "from": "08:30", "to": "12:30", "from2": "15:30", "to2": "19:30" },
  "sab": { "open": true,  "from": "08:30", "to": "13:00" },
  "dom": { "open": false, "from": "09:00", "to": "12:00" }
}
```
`from2` / `to2` are **optional** — include them only for days with a lunch break (two opening slots).
The dashboard renders a per-day editor with a `+` button to add the second slot.
`Farmacie.tsx` displays today's status as e.g. `08:30–12:30 | 15:30–19:30`; old plain-text values degrade gracefully.

---

## Step 3 — Authentication URL Configuration (required for invite & recovery emails)

When a pharmacy admin or patient receives an invite email (or uses "Forgot Password"), the link redirects back to the app with auth tokens in the URL. Supabase will block this redirect unless the app URL is explicitly allowed.

### 3.1 Set Site URL
1. Supabase Dashboard → **Authentication → URL Configuration**
2. **Site URL**: set to your production app URL, e.g. `https://yourapp.vercel.app`

### 3.2 Allow Redirect URLs
In the same page, under **Redirect URLs**, add:
```
https://yourapp.vercel.app/**
```
The wildcard `/**` covers all paths. For localhost development also add:
```
http://localhost:5173/**
```

> Without this step, clicking any invite or password-reset email will result in a blocked redirect error.

### How the invite / recovery flow works in the app

| Trigger | URL token | App behaviour |
|---------|-----------|---------------|
| Admin invites pharmacy admin via `provision-pharmacy` | `#type=invite` | Shows **"Attivazione Account"** screen — user sets their own password |
| Pharmacy admin invites a patient via `assign-license` | `#type=invite` | Same screen — patient sets their own password |
| User clicks **"Forgot Password"** | `#type=recovery` | Shows **"Nuova Password"** screen — user sets a new password |

After the password is set the user is logged in immediately and redirected to their dashboard. If the user refreshes the page before completing the flow, the app detects the `registration_status = 'invited'` flag in the database and re-shows the set-password screen.

---

## Step 4 — Edge Function Secrets: Set the Admin PIN

The admin PIN is **never** stored in the client bundle. It lives exclusively as a Supabase secret.

### Via CLI (recommended)
```bash
supabase secrets set ADMIN_SECRET_PIN=your_pin_here
```

### Via Dashboard
1. Supabase Dashboard → **Settings → Edge Function Secrets**
2. Click **New secret**
3. Name: `ADMIN_SECRET_PIN`
4. Value: your chosen PIN (digits only, recommended 6–8 digits)

The `verify-admin-pin` Edge Function reads this secret at runtime. Rate-limited to 5 attempts per 5 minutes per IP.

---

## Step 5 — Environment Variables

### Local development — create `.env` in the project root
```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

Get both values from: **Supabase Dashboard → Settings → API**

### Vercel (production)
In **Vercel Dashboard → Project → Settings → Environment Variables**, add:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

> **Do not** add `VITE_ADMIN_SECRET_PIN` — the PIN must only live in Supabase secrets, not the client bundle.

---

## Step 6 — Deploy Frontend

```bash
git push origin main
```

Vercel picks up the push automatically. Security headers (HSTS, CSP, X-Frame-Options, etc.) are already configured in `vercel.json`.

---

## Step 7 — First Admin Login

Navigate to:
```
https://your-vercel-domain.vercel.app/?portal=admin
```

The `?portal=admin` query parameter is automatically stripped from the URL after detection — it is not visible in the address bar during use.

Enter:
- **Email**: the admin email set in `04_BOOTSTRAP_SUPER_ADMIN.sql`
- **Password**: the password set in Supabase Auth
- **PIN**: the `ADMIN_SECRET_PIN` value set in Step 3

---

## Database Schema

**12 Tables:**

| Table | Purpose |
|-------|---------|
| `profiles` | User accounts (all roles) |
| `medications` | Patient medications |
| `doses` | Scheduled / taken doses |
| `vitals` | Blood pressure, glucose, weight, temperature |
| `connections` | Caregiver–patient relationships |
| `caregiver_requests` | Pending connection requests |
| `pharmacies` | Pharmacy profiles |
| `licenses` | Patient licenses at pharmacies |
| `offers` | Pharmacy promotions |
| `refill_requests` | Medication refill requests |
| `hub_requests` | Pharmacy hub access requests |
| `user_notifications` | System notifications |

All tables have:
- CASCADE DELETE on profile deletion
- Role-based RLS policies
- Performance indexes
- Automatic timestamps

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Edge Function returns "non-2xx status code" when creating pharmacy | `admin_id NOT NULL` violated — old code inserted pharmacy before inviting the user | Redeploy `assign-license` — the fixed function invites the user first, then creates the pharmacy |
| Invite / recovery email link lands on login screen instead of set-password | Site URL or Redirect URLs not configured in Supabase Auth | See Step 3 — Authentication URL Configuration |
| User refreshes page after clicking invite link and sees Onboarding | Expected: the app detects `registration_status = 'invited'` in the session and re-shows the set-password screen automatically | No action needed — handled by the app |
| `INFINITE RECURSION IN POLICY FOR RELATION "PROFILES"` | Old `licenses_read` or `profiles_super_admin_*` policy referencing `profiles` | Re-run `02_ENABLE_RLS_POLICIES.sql` |
| Admin login rejected — "CREDENZIALI NON VALIDE" | Wrong email/password, or `raw_app_meta_data.role` not set | Re-run `04_BOOTSTRAP_SUPER_ADMIN.sql` |
| Admin login rejected — "SECURITY PIN ERRATO" | Wrong PIN, or `ADMIN_SECRET_PIN` secret not set | Verify the secret in Supabase → Settings → Edge Function Secrets |
| Admin login rejected — "PORTALE NON AUTORIZZATO" | Logging in via normal login, not `?portal=admin` URL | Use the correct admin URL |
| Edge Function 404 / not found | Function not deployed | Run `supabase functions deploy verify-admin-pin` |
| RLS errors for regular users | Scripts run in wrong order or partially | Re-run all 4 scripts in order (all are idempotent) |
| Foreign key errors on signup | `01_CREATE_TABLES.sql` not completed | Re-run script 01 |

