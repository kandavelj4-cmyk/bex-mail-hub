# BEX Mail Hub

A production-ready Multi-Mailbox Admin Portal built with **Next.js (App Router)**, **Tailwind CSS**, and **Supabase**. Manage up to **10 Gmail accounts** from a single Linear/Superhuman-inspired dashboard with permanent email archival, real-time filtering, attachment downloads, and one-click PDF / Excel exports.

---

## Key Features

- **Admin-Only Authentication (`/admin`)**: Email + password login backed by Supabase Auth with `HttpOnly` session cookies and no public signup.
- **Multi-Mailbox OAuth (`/admin/accounts`)**: Connect up to 10 Gmail accounts via Google OAuth (`gmail.readonly`, `gmail.send`). Access & refresh tokens are AES-256-GCM encrypted server-side before storage in Supabase.
- **Permanent Email Store & Auto-Sync (`/api/sync`)**: Syncs new Inbox and Sent messages every 5 minutes (and on manual Refresh) using Gmail `historyId` with graceful fallback to `messages.list`. Emails stay permanently archived in Supabase even if deleted in Gmail or if a mailbox is disconnected.
- **Unified Inbox (`/admin/inbox`)**:
  - Folder filters: All Mails, Inbox, Sent, Unread
  - Mailbox dropdown + multi-account checkbox filters (for all 10 accounts)
  - Search across From, To, Subject, and Body
  - Date range picker (`From Date` – `To Date`)
  - 50 messages per page with `Load More` pagination
  - Sanitized HTML email viewer, attachment downloads, Mark Read / Unread toggle, and Reply/Compose
- **PDF & Excel Exports**:
  - Single email `"Download as PDF"` (`mail_<subject>_<date>.pdf`)
  - Batch multi-select `"Download Selected as PDF"` and `"Excel (.xlsx)"`

---

## 1. Supabase Setup

1. Create a new project in [Supabase](https://supabase.com/dashboard).
2. Open **SQL Editor → New Query**, paste the contents of [`supabase/schema.sql`](./supabase/schema.sql), and run it.
   - This creates `connected_accounts` and `emails` tables, performance/search indexes, and strict RLS policies.
3. Create your single Admin user:
   - Go to **Authentication → Users → Add user → Create new user**.
   - Enter your Admin Email and Password, and check **Auto Confirm User**.
4. Disable public signups (recommended):
   - Go to **Authentication → Providers → Email** (or **User Signups**) and toggle off **Allow new users to sign up** so only the Admin you created can log in.
5. Copy your credentials from **Project Settings → API**:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `service_role` key → `SUPABASE_SERVICE_KEY`

---

## 2. Google Cloud Project & Gmail OAuth Setup

1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (e.g., `BEX Mail Hub`) or select an existing one.
3. Enable the **Gmail API**:
   - Navigate to **APIs & Services → Library**.
   - Search for **Gmail API** and click **Enable**.
4. Configure the **OAuth Consent Screen**:
   - Navigate to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**).
   - Choose **External** (or **Internal** if using Google Workspace for your organization only).
   - Fill in App Name (`BEX Mail Hub`), User Support Email, and Developer Contact Email.
   - Under **Scopes**, add:
     - `https://www.googleapis.com/auth/gmail.readonly`
     - `https://www.googleapis.com/auth/gmail.send`
     - `https://www.googleapis.com/auth/userinfo.email`
     - `https://www.googleapis.com/auth/userinfo.profile`
   - If your app is in **Testing** mode (External), go to **Audience → Test users** and add the 10 Gmail addresses you plan to connect (or publish/verify the app for production).
5. Create **OAuth 2.0 Client Credentials**:
   - Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Name: `BEX Mail Hub Web Client`.
   - Under **Authorized redirect URIs**, add:
     - Local development: `http://localhost:3000/api/auth/google/callback`
     - Production (Vercel): `https://your-domain.vercel.app/api/auth/google/callback`
   - Copy the **Client ID** (`GOOGLE_CLIENT_ID`) and **Client Secret** (`GOOGLE_CLIENT_SECRET`).

---

## 3. Environment Variables

Create `.env.local` in the project root (see [`.env.example`](./.env.example)):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_KEY=your-supabase-service-role-key
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
```

Optional variables:
- `TOKEN_ENCRYPTION_KEY`: Dedicated 32+ character secret for AES-256-GCM token encryption (automatically derived from server secrets if omitted).
- `CRON_SECRET`: Bearer token if calling `/api/sync` from an external cron or Vercel Schedule.

---

## 4. Local Development

```bash
npm install
npm run dev
```

Visit [http://localhost:3000/admin](http://localhost:3000/admin) and sign in with the Admin email & password you created in Supabase Auth.

---

## 5. Deploy to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket and import it in [Vercel](https://vercel.com/new).
2. Add the 5 environment variables in **Project Settings → Environment Variables** (make sure `GOOGLE_REDIRECT_URI` matches your production domain: `https://your-app.vercel.app/api/auth/google/callback`).
3. Add the same production callback URL to **Authorized redirect URIs** in Google Cloud Console.
4. Deploy.
