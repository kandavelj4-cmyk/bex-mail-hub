# BEX Mail Hub — Vercel Production Deployment Guide

Follow these steps to deploy **BEX Mail Hub** to Vercel with live Supabase and Google Gmail OAuth.

---

## Step 1: Push Project to GitHub

From your project directory:

```bash
git init
git add .
git status   # Confirm .env.local is NOT listed (only .env.example should be tracked)
git commit -m "Prepare BEX Mail Hub for Vercel production"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

---

## Step 2: Import in Vercel & Add Environment Variables

1. Open [https://vercel.com/new](https://vercel.com/new) and import your GitHub repository.
2. Expand **Environment Variables** and add all keys from [`.env.example`](./.env.example):

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase Project URL (`https://<project-ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase `anon` / `publishable` key |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase `service_role` / `secret` key (`sb_secret_...`) |
| `GOOGLE_CLIENT_ID` | Your Google Cloud OAuth 2.0 Web Client ID |
| `GOOGLE_CLIENT_SECRET` | Your Google Cloud OAuth 2.0 Client Secret |
| `GOOGLE_REDIRECT_URI` | `https://<your-vercel-domain>.vercel.app/api/auth/google/callback` |
| `NEXTAUTH_URL` | `https://<your-vercel-domain>.vercel.app` |
| `NEXT_PUBLIC_APP_URL` | `https://<your-vercel-domain>.vercel.app` |

> **Tip:** Before your first deploy finishes, you may not know the final `.vercel.app` domain yet. You can set `NEXT_PUBLIC_APP_URL` / `GOOGLE_REDIRECT_URI` right after Step 3 and trigger one **Redeploy** (or leave `GOOGLE_REDIRECT_URI` empty initially so the app uses `NEXT_PUBLIC_APP_URL` or the live request origin automatically, then set it explicitly once you have your domain).

---

## Step 3: Deploy & Get Your Live URL

1. Click **Deploy** in Vercel and wait for the build (`npm run build`) to finish.
2. Copy your live production domain (for example, `https://bex-mail-hub.vercel.app`).
3. Ensure `NEXT_PUBLIC_APP_URL`, `NEXTAUTH_URL`, and `GOOGLE_REDIRECT_URI` in **Vercel → Project Settings → Environment Variables** match that exact `https://...` URL, then click **Redeploy** if you updated any variable.

---

## Step 4: Update Google Cloud Console for Production

1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Click your OAuth 2.0 Client ID (`Web application`).
3. Under **Authorized JavaScript origins**, **keep** your localhost entry and **add** your live Vercel origin:
   - `http://localhost:3000` *(keep)*
   - `https://<your-vercel-domain>.vercel.app` *(add)*
4. Under **Authorized redirect URIs**, **keep** your localhost callback and **add** your live Vercel callback:
   - `http://localhost:3000/api/auth/google/callback` *(keep)*
   - `https://<your-vercel-domain>.vercel.app/api/auth/google/callback` *(add)*
5. Click **Save**.
6. *(If your OAuth Consent Screen is in **Testing** mode)*: Go to **OAuth consent screen / Google Auth Platform → Audience → Test users** and confirm all Gmail accounts (up to 10) you intend to connect are listed—or publish the app.

---

## Step 5: Post-Deploy Test Checklist

Verify these in order on your live Vercel URL:

- [ ] **Admin Login**: Visit `https://<your-vercel-domain>.vercel.app/admin` → returns `200`, sign in with your Supabase Admin email + password.
- [ ] **Connect Mailbox**: Go to `/admin/accounts` → click **Add Mail ID** → complete Google OAuth popup → shows `1/10 Connected` with green dot.
- [ ] **Sync Inbox**: Go to `/admin/inbox` → click **Refresh** → messages sync from Gmail and appear in list; click a mail to read HTML body & download PDF.
- [ ] **Send Email**: Click **Compose Mail** (or **Reply**) → send a test message from your connected Gmail account → verify delivery and appearance in Sent folder.

---

## Step 6: Troubleshooting OAuth / Sync on Vercel

- **`Error 400: redirect_uri_mismatch`**:
  - Check that `GOOGLE_REDIRECT_URI` in Vercel (or `${NEXT_PUBLIC_APP_URL}/api/auth/google/callback`) matches the exact URI saved in Google Cloud **Authorized redirect URIs** (check `https://`, no trailing slash, exact subdomain).
- **`Error 403: access_denied` (App has not completed Google verification)**:
  - Your Google OAuth Consent Screen is in **Testing** mode and the Gmail account you tried to connect is not listed under **Test users**. Add the Gmail address in Google Cloud **Audience → Test users**.
- **Supabase `42501 permission denied`**:
  - Ensure `SUPABASE_SERVICE_ROLE_KEY` is set to your Supabase `service_role` / `sb_secret_...` key (not the anon/publishable key) and that `service_role` has table grants on `public.connected_accounts` and `public.emails`.
- **Popup blocked on `/admin/accounts`**:
  - The app automatically falls back to a full-page OAuth redirect and returns to `/admin/accounts?connected=...`.
