<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Pharmavia - AI-Powered Healthcare App

Italian healthcare application for patient medication management, caregiver connections, and pharmacy integration.

## Local Development

**Prerequisites:** Node.js 18+

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up Supabase credentials** (see [DEPLOYMENT.md](DEPLOYMENT.md) for details):
   ```bash
   cp .env.example .env.local
   ```
   Then edit `.env.local` with your Supabase credentials:
   - `VITE_SUPABASE_URL` - from Supabase Project Settings → API
   - `VITE_SUPABASE_ANON_KEY` - from Supabase Project Settings → API

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000

## Deployment

For detailed instructions on deploying to Vercel, Codespaces, or other platforms, see [DEPLOYMENT.md](DEPLOYMENT.md).

**Key environments:**
- **Local/Codespaces**: `npm run dev`
- **Vercel Preview**: Automatic on PR
- **Vercel Production**: Automatic on main branch push

All require the same Supabase environment variables (see DEPLOYMENT.md).

