# Deployment Guide - Pharmavia

Complete guide for deploying Pharmavia to local development, Codespaces, Vercel Preview, and Vercel Production environments.

## Table of Contents

1. [Environment Variables](#environment-variables)
2. [Local & Codespaces Development](#local--codespaces-development)
3. [Vercel Deployment](#vercel-deployment)
4. [Database Setup](#database-setup)
5. [Pre-Deployment Checklist](#pre-deployment-checklist)

---

## Environment Variables

### Required Variables (All Environments)

All of the following must be set in every environment where the app runs:

| Variable | Type | Source | Safe for Client? | Required? |
|----------|------|--------|------------------|-----------|
| `VITE_SUPABASE_URL` | Public | Supabase Dashboard → Project Settings → API | ✅ Yes (public endpoint) | ✅ Required |
| `VITE_SUPABASE_ANON_KEY` | Public | Supabase Dashboard → Project Settings → API → Copy the `anon` key | ✅ Yes (anon-only scope) | ✅ Required |
| `VITE_ADMIN_SECRET_PIN` | Secret | Your choice | ⚠️ Exposed in client (demo only) | ❌ Optional |

### Security Notes

- ✅ **VITE_SUPABASE_URL** and **VITE_SUPABASE_ANON_KEY** are safe to commit and expose in browser code
  - They have limited scope (anon/public access only)
  - Row-Level Security (RLS) policies in Supabase enforce access control
  
- ⚠️ **VITE_ADMIN_SECRET_PIN** is exposed in the built JavaScript
  - Only use for demo/preview environments
  - For production, implement proper backend authentication instead of client-side PINs

### How to Find Your Supabase Keys

1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Select your project
3. Go to **Settings** → **API**
4. Copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **Row Level Security disabled** - use the **anon** key → `VITE_SUPABASE_ANON_KEY`

---

## Local & Codespaces Development

### Step 1: Copy .env.local Template

```bash
cp .env.example .env.local
```

### Step 2: Edit .env.local

```bash
# .env.local
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-from-supabase
VITE_ADMIN_SECRET_PIN=1234  # Demo PIN (change this for security)
```

### Step 3: Install & Run

```bash
npm install
npm run dev
```

Open http://localhost:3000

### Verification

The app should:
- ✅ Load without "Supabase configuration missing" error
- ✅ Allow signup/login if Supabase auth is configured
- ✅ Fetch and display data from the database
- ✅ Show admin portal when correct PIN is entered

---

## Vercel Deployment

### Prerequisites

1. Project pushed to GitHub
2. Vercel account created (vercel.com)
3. Supabase project set up with database schema

### Step 1: Connect GitHub to Vercel

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Click **Add New** → **Project**
3. Select your GitHub repository (pharmacy/onlineapp)
4. Click **Import**

### Step 2: Configure Environment Variables in Vercel

#### For Preview & Production (Both)

1. In Vercel project settings, go to **Settings** → **Environment Variables**
2. Add the following variables (visible for all environments):

```
VITE_SUPABASE_URL = https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY = your-anon-key-from-supabase
```

3. Leave **VITE_ADMIN_SECRET_PIN** out of production (remove the demo PIN)

#### For Preview Only (Optional)

If you want a demo PIN for testing:

1. Go to **Environment Variables**
2. Add:
   ```
   VITE_ADMIN_SECRET_PIN = 1234  # Only for Preview, not Production
   ```
3. Set this variable to only deploy in Preview environments

### Step 3: Deploy

Push to `main` branch (or your deployment branch):

```bash
git add .
git commit -m "Deploy to Vercel"
git push origin main
```

Vercel will automatically:
- Build the app (`npm run build`)
- Deploy to preview/production URLs
- Use the environment variables you configured

### Step 4: Verify Deployment

After deployment completes:

1. ✅ **Preview URL**: Check the deployment preview
2. ✅ **Production URL**: Check the live site
3. ✅ App should load without errors
4. ✅ Database queries should work
5. ✅ Auth (signup/login) should work

**Troubleshooting**: If the app doesn't load, check:
- Environment variables are set in Vercel dashboard
- Variables match your Supabase credentials exactly
- No trailing spaces in variable values

---

## Database Setup

### Supabase Schema Requirements

The app requires the following tables in your Supabase PostgreSQL database:

```sql
-- Core user profile table (must exist)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  email TEXT UNIQUE,
  name TEXT,
  role TEXT,
  registration_status TEXT DEFAULT 'active',
  subscription_status TEXT DEFAULT 'inactive',
  patient_code TEXT UNIQUE,
  pharmacy_id UUID,
  show_intro BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Additional tables (medications, doses, connections, etc.)
-- Run the SQL scripts provided in setup_onboarding.sql
```

**Important**: 
- Run `setup_onboarding.sql` to add required columns
- Enable Row-Level Security (RLS) on all tables for security
- Set up auth triggers for profile auto-creation

See [setup_onboarding.sql](setup_onboarding.sql) for the complete schema.

---

## Pre-Deployment Checklist

Before deploying to production, verify:

### Environment Variables ✓

- [ ] `VITE_SUPABASE_URL` is set correctly (starts with `https://`)
- [ ] `VITE_SUPABASE_ANON_KEY` is set correctly (long alphanumeric string)
- [ ] Both variables are set in all environments (local, Vercel Preview, Vercel Production)
- [ ] Admin PIN is NOT in production environment variables
- [ ] No trailing spaces in environment variable values

### Supabase Setup ✓

- [ ] Database schema is created and migrated
- [ ] Row-Level Security policies are configured
- [ ] Auth triggers are enabled for profile auto-creation
- [ ] Email confirmation is configured (if using email verification)

### App Functionality ✓

- [ ] **Local dev**: `npm run dev` works, app loads without errors
- [ ] **Build**: `npm run build` succeeds
- [ ] **Signup**: User can create an account
- [ ] **Login**: User can log in after signup
- [ ] **Data**: App fetches and displays user data
- [ ] **Caregiver**: Caregiver signup and patient linking works
- [ ] **Admin**: Admin portal access works (if configured)

### Deployment ✓

- [ ] GitHub repository is connected to Vercel
- [ ] Environment variables are set in Vercel dashboard
- [ ] Vercel deployment builds and deploys successfully
- [ ] Preview URL works and shows the app
- [ ] Production URL works and shows the app
- [ ] App is accessible from mobile and desktop browsers

---

## Environment-Specific URLs

Once deployed, access your app at:

| Environment | URL | Variables |
|-------------|-----|-----------|
| Local | http://localhost:3000 | `.env.local` |
| Codespaces | `https://{your-codespace}-3000.githubpreview.dev` | `.env.local` |
| Vercel Preview | `https://{repo-name}-git-branch-vercelname.vercel.app` | Vercel Preview env vars |
| Vercel Production | `https://your-custom-domain.vercel.app` | Vercel Production env vars |

---

## Troubleshooting

### "Supabase configuration missing" Error

**Cause**: Environment variables not found
**Fix**:
- Local: Check `.env.local` exists and has correct values
- Vercel: Check variables are set in Vercel dashboard under Settings → Environment Variables

### App loads but shows blank/error

**Cause**: Supabase auth or database not responding
**Fix**:
- Verify Supabase project is active (not paused)
- Check network tab in browser DevTools
- Verify database has required schema (see [setup_onboarding.sql](setup_onboarding.sql))

### Signup/login fails

**Cause**: Supabase auth configuration or RLS policies
**Fix**:
- Verify email confirmation is disabled (if not using email verification)
- Check Supabase Auth → Providers → Email is enabled
- Verify RLS policies allow inserts on profiles table

---

## Support

For issues:
1. Check this guide's troubleshooting section
2. Review [setup_onboarding.sql](setup_onboarding.sql) for schema details
3. Check browser DevTools Network and Console tabs for errors
4. Verify Supabase project status and logs at app.supabase.com
