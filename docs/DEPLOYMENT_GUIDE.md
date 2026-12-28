# 🚀 Tasally - Deployment & Setup Guide

This guide walks you through setting up the backend infrastructure and deploying Tasally to production.

## 📋 Table of Contents

1. [Prerequisites](#prerequisites)
2. [Local Development Setup](#local-development-setup)
3. [Database Setup (Neon Postgres)](#database-setup-neon-postgres)
4. [Google OAuth Setup](#google-oauth-setup)
5. [Running Locally](#running-locally)
6. [Deploying to Vercel](#deploying-to-vercel)
7. [Post-Deployment Verification](#post-deployment-verification)
8. [Troubleshooting](#troubleshooting)

---

## Prerequisites

- **Node.js** 18+ and npm
- **Git** for version control
- **Neon account** (free tier available at [neon.tech](https://neon.tech))
- **Google Cloud account** (for OAuth)
- **Vercel account** (free tier available)

---

## Local Development Setup

### 1. Clone and Install

```bash
git clone <your-repo-url>
cd tasally
npm install
```

### 2. Environment Variables

Copy the example environment file:

```bash
cp .env.example .env.local
```

**DO NOT commit `.env.local` to Git** (already in `.gitignore`).

---

## Database Setup (Neon Postgres)

### 1. Create Neon Project

1. Go to [neon.tech](https://neon.tech) and sign up/login
2. Click **"New Project"**
3. Choose a name (e.g., `tasally-db`)
4. Select a region close to your users
5. Click **"Create Project"**

### 2. Get Connection String

1. In your Neon dashboard, go to **Connection Details**
2. Select **"Pooled connection"** (important for serverless)
3. Copy the connection string
   - Format: `postgres://user:password@host.neon.tech:5432/dbname?sslmode=require`

### 3. Add to Environment

In your `.env.local`:

```env
DATABASE_URL=postgres://your-user:your-password@your-host.neon.tech:5432/your-db?sslmode=require
```

⚠️ **SECURITY**: If this connection string was ever exposed (committed to Git, logged, etc.), **rotate the password immediately** in Neon dashboard and generate a new connection string.

### 4. Run Migrations

```bash
# Generate migration files from schema
npm run db:generate

# Apply migrations to database
npm run db:migrate
```

You should see output confirming tables were created:

- `users`
- `accounts`
- `sessions`
- `verification_tokens`
- `guest_profiles`
- `game_results`

---

## Google OAuth Setup

### 1. Create OAuth Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable **Google+ API** (may be auto-enabled)
4. Navigate to **APIs & Services > Credentials**
5. Click **"Create Credentials" > "OAuth 2.0 Client ID"**
6. Select **"Web application"**
7. Add **Authorized redirect URIs**:
   - `http://localhost:3000/api/auth/callback/google` (for local dev)
   - `https://<your-project>.vercel.app/api/auth/callback/google` (for production)
8. Click **"Create"**
9. Copy **Client ID** and **Client Secret**

### 2. Add to Environment

In your `.env.local`:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-your-secret
```

---

## Generate NextAuth Secret

You need a strong random secret for session encryption:

```bash
# On macOS/Linux
openssl rand -base64 32

# On Windows PowerShell
[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))

# Or use Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Add to `.env.local`:

```env
NEXTAUTH_SECRET=your-generated-secret-here
NEXTAUTH_URL=http://localhost:3000
```

---

## Running Locally

### Start Development Server

```bash
npm run dev
```

Visit `http://localhost:3000`

### Test Authentication

1. Click **"Sign In"** in the header
2. Try **"Continue with Google"** (should redirect to Google OAuth)
3. Try **"Register"** with email/password
4. Try **"Continue as Guest"** (creates local guest ID)

### Test Leaderboards

1. Play a game in **daily mode** while logged in
2. Navigate to **🏆 Leaderboard**
3. Select the game and view **Daily** or **Monthly** rankings

---

## Deploying to Vercel

### 1. Push to GitHub

Ensure your code is in a GitHub repository (private or public).

### 2. Connect to Vercel

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import your GitHub repository
3. Project settings (auto-detected for Next.js):
   - **Framework Preset**: Next.js
   - **Build Command**: `npm run build`
   - **Output Directory**: `.next` (default)
4. Click **"Deploy"**

### 3. Add Environment Variables

In Vercel dashboard, go to **Settings > Environment Variables** and add:

| Variable                         | Value                                              |
| -------------------------------- | -------------------------------------------------- |
| `DATABASE_URL`                   | Your Neon direct connection string                 |
| `DATABASE_URL_POOLED`            | Your Neon pooled connection string (recommended)   |
| `NEXTAUTH_SECRET`                | Generate a **NEW** secret for production           |
| `NEXTAUTH_URL`                   | `https://your-project.vercel.app`                  |
| `GOOGLE_CLIENT_ID`               | Your Google OAuth client ID                        |
| `GOOGLE_CLIENT_SECRET`           | Your Google OAuth client secret                    |
| `NEXT_PUBLIC_SITE_URL`           | Canonical public URL (e.g. `https://tasally.tech`) |
| `NEXT_PUBLIC_CANONICAL_HOST`     | Canonical host only (e.g. `tasally.tech`)          |
| `NEXT_PUBLIC_CANONICAL_PROTOCOL` | Usually `https`                                    |

⚠️ **CRITICAL**: Use a **different** `NEXTAUTH_SECRET` for production than your local dev environment.

### 4. Update Google OAuth

1. Go back to [Google Cloud Console > Credentials](https://console.cloud.google.com/apis/credentials)
2. Edit your OAuth 2.0 Client ID
3. Add production redirect URI:
   - `https://your-project.vercel.app/api/auth/callback/google`
4. Save

### 5. Redeploy

After adding environment variables, trigger a redeploy:

- **Deployments > ... > Redeploy**

### 6. SEO Verification (Recommended)

After deploy, verify:

- `https://your-domain/robots.txt`
- `https://your-domain/sitemap.xml`
- Non-canonical hosts redirect to your canonical host

Then submit sitemap in Google Search Console.

---

## Post-Deployment Verification

### ✅ Checklist

- [ ] Site loads at `https://your-project.vercel.app`
- [ ] **Sign in with Google** works end-to-end
- [ ] **Register with email/password** creates account
- [ ] **Continue as Guest** works (stores guest ID in localStorage)
- [ ] Playing a game while logged in submits results
- [ ] **Leaderboard** shows daily and monthly rankings
- [ ] Logging in after being a guest **links** guest results to account
- [ ] No secrets are visible in browser DevTools or page source
- [ ] Database tables populated correctly (check Neon dashboard)

### Common Issues

| Problem                     | Solution                                                          |
| --------------------------- | ----------------------------------------------------------------- |
| "Sign in with Google" fails | Verify redirect URI in Google Console matches Vercel URL exactly  |
| "Invalid session" errors    | Regenerate `NEXTAUTH_SECRET` and redeploy                         |
| Leaderboard empty           | Ensure you're playing in **daily mode** while authenticated       |
| Results not saving          | Check Vercel function logs for API errors                         |
| Guest link not working      | Check localStorage for `tasally_guest_id` before logging in       |

---

## Troubleshooting

### View Vercel Function Logs

1. Go to **Vercel dashboard > Deployments > [Latest] > Logs**
2. Filter by function or route
3. View real-time logs

### Common Errors

**"DATABASE_URL is not set"**

- Add `DATABASE_URL` (and `DATABASE_URL_POOLED`) to Vercel environment variables
- Redeploy

**"NEXTAUTH_SECRET is not set"**

- Add `NEXTAUTH_SECRET` to Vercel environment variables
- Redeploy

**"Failed to link guest"**

- Ensure `tasally_guest_id` exists in localStorage before logging in
- Check API logs for errors

**Google OAuth redirect mismatch**

- Ensure redirect URI in Google Console exactly matches Vercel URL
- Include `/api/auth/callback/google` path

### Database Issues

Check Neon dashboard:

1. **SQL Editor** - Run queries to inspect data:
   ```sql
   SELECT * FROM users LIMIT 10;
   SELECT * FROM game_results ORDER BY played_at DESC LIMIT 20;
   ```
2. **Monitoring** - Check connection count and query performance

---

## Security Best Practices

✅ **DO:**

- Use different secrets for dev/staging/production
- Rotate `NEXTAUTH_SECRET` every 90 days
- Use environment variables for all secrets
- Review Vercel access logs regularly
- Keep dependencies updated

❌ **DON'T:**

- Commit `.env.local` to Git
- Share `DATABASE_URL` publicly
- Reuse passwords across environments
- Trust client-submitted scores (we compute server-side)

---

## Scaling Considerations

As your user base grows:

1. **Database**: Upgrade Neon plan for more compute/storage
2. **Caching**: Add Redis for leaderboard caching
3. **Rate Limiting**: Implement rate limits on results submission
4. **Monitoring**: Add error tracking (Sentry, LogRocket)
5. **Analytics**: Track game engagement (PostHog, Mixpanel)

---

## Support

For issues:

1. Check [Next.js docs](https://nextjs.org/docs)
2. Check [NextAuth docs](https://authjs.dev/)
3. Check [Drizzle ORM docs](https://orm.drizzle.team/)
4. Check Vercel deployment logs

---

**🎉 Congratulations! Your Tasally platform is now live with full backend support.**

## Account and leaderboard update

1. Run `npm run db:migrate` with the direct PostgreSQL URL before deploying this code. New ranked results use the Cairo puzzle day recorded when a round starts. Existing result dates and historical scores are kept as stored.
2. Configure `RESEND_API_KEY`, `AUTH_EMAIL_FROM` (a verified Resend sender), and `AUTH_EMAIL_ORIGIN` (the production HTTPS origin). Existing sessions will sign in again. Existing password users can use **Forgot your password?** to verify their email and set a new password. Check both email flows and Google sign-in on staging.
3. If you have a private backup of the legacy player files, set the direct `DATABASE_URL` and run `node scripts/import-player-data.mjs /path/to/private-backup-directory`. This imports player snapshots and last activity records. The admin credential continues to come from the deployment environment.
4. If Paymob checkout is deliberately re-enabled, check renewal recovery in Paymob's test environment. The recovery flow confirms the old renewal is off before the next checkout. The three-day grace period applies to payments for an existing renewing subscription.
5. Keep this repository private if using its bundled puzzle catalog. Apply the history cleanup across all GitHub branches that exposed the legacy player files and Playwright captures. GitHub fork, pull request, cache, and existing clone copies require separate cleanup.
