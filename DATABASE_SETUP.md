# Pharmavia Database Setup Guide

Complete database setup for Supabase in 3 easy steps.

## Quick Setup

Run these 3 SQL scripts in order in your **Supabase SQL Editor**:

### Step 1️⃣: Create Tables
```
Execute: 01_CREATE_TABLES.sql
```
Creates:
- All 12 database tables
- Foreign key relationships with CASCADE DELETE
- Performance indexes
- Auto-create profile trigger on auth.users

### Step 2️⃣: Enable RLS & Policies
```
Execute: 02_ENABLE_RLS_POLICIES.sql
```
Creates:
- Row-Level Security on all tables
- 40+ security policies for role-based access control
- Prevents unauthorized data access

### Step 3️⃣: Final Setup & Verification
```
Execute: 03_SETUP_FINAL.sql
```
Adds:
- Onboarding columns (`show_intro`, `viewed_sections`)
- Verification queries to confirm everything works

## Environment Setup

Create `.env` with your Supabase credentials:
```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

Get these from: Supabase Dashboard → Settings → API

## Test Locally

```bash
npm install
npm run dev
```

Then test:
- ✅ Create account
- ✅ Add medications
- ✅ Add doses
- ✅ Connect caregiver
- ✅ View data

## Deploy to Vercel

```bash
git add .
git commit -m "Database setup complete - ready for production"
git push origin main
```

Add the same environment variables in Vercel:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

## Database Schema

**12 Tables:**
1. `profiles` - User accounts
2. `medications` - Patient medications
3. `doses` - Scheduled/taken doses
4. `vitals` - Blood pressure, glucose, weight, temperature
5. `connections` - Caregiver-patient relationships
6. `caregiver_requests` - Pending connection requests
7. `pharmacies` - Pharmacy profiles
8. `licenses` - Patient licenses at pharmacies
9. `offers` - Pharmacy promotions
10. `refill_requests` - Medication refill requests
11. `hub_requests` - Pharmacy hub access requests
12. `user_notifications` - System notifications

All with:
- ✅ CASCADE DELETE on profile deletion
- ✅ Role-based RLS policies
- ✅ Performance indexes
- ✅ Automatic timestamps

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Auth not working | Check VITE_SUPABASE_* env vars |
| RLS policy errors | Run all 3 scripts in order |
| Data not syncing | Verify RLS policies with final verification queries |
| Foreign key errors | Confirm 01_CREATE_TABLES.sql completed fully |

## Next Steps

1. ✅ Run all 3 SQL scripts
2. ✅ Set environment variables
3. ✅ Test locally
4. ✅ Deploy to Vercel
5. ✅ Create test accounts and demo to clients
