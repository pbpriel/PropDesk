# PropDesk

PropDesk is a property maintenance ticket management app. Tenants submit and track repair requests; property managers sign in to an admin dashboard to triage tickets and manage properties.

## Features

**Tenant portal** (`/tenant`)
- Submit maintenance tickets with category, priority, and property selection
- Get a private ticket code on submission; track and edit tickets with that code (codes are remembered on the device)

**Admin dashboard** (`/admin`)
- View and filter tickets by status, property, priority, and search
- Update ticket status and add internal notes
- Manage properties (add / delete)
- Dashboard stats for open, in-progress, and urgent tickets

## Tech Stack

- [Next.js 14](https://nextjs.org/) (App Router)
- [React 18](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [SQLite](https://www.sqlite.org/) via [Turso](https://turso.tech/) (production) or a local file (development)
- [jose](https://github.com/panva/jose) for JWT-based admin auth

## Repository Structure

```
PropDesk/
├── README.md
├── package.json          # Root scripts (delegates to app/)
└── app/                  # Next.js application
    ├── src/              # Application source (app/, middleware.ts, lib/, …)
    ├── data/             # SQLite database files
    ├── scripts/          # CI smoke tests and checks
    ├── next.config.js
    ├── package.json
    ├── tailwind.config.js
    ├── tsconfig.json
    └── .env.local        # Local environment (not committed)
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm

### Install

From the repository root:

```bash
npm run install:app
```

Or from the app directory:

```bash
cd app && npm install
```

### Environment variables

Create `app/.env.local`:

```env
ADMIN_PASSWORD=your-secure-password
JWT_SECRET=your-random-secret-key
```

| Variable | Description | Default |
|----------|-------------|---------|
| `ADMIN_PASSWORD` | Password for admin login | **Required in production** (local dev only: `admin123`) |
| `JWT_SECRET` | Secret used to sign admin session tokens | **Required in production** (local dev only: a dev secret) |
| `TURSO_DATABASE_URL` | Turso database URL (required on Vercel) | local file in `app/data/` |
| `TURSO_AUTH_TOKEN` | Turso auth token (required on Vercel) | — |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token for persistent file uploads | local disk in `app/data/uploads/` |

In production there are no defaults: if `ADMIN_PASSWORD` or `JWT_SECRET` is missing, admin login is disabled (HTTP 503) rather than falling back to a known password.

### Run locally

From the repository root:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Tenant portal:** [http://localhost:3000/tenant](http://localhost:3000/tenant)
- **Admin login:** [http://localhost:3000/admin/login](http://localhost:3000/admin/login)

### Production build

```bash
npm run build
npm start
```

## Usage

### Tenants

1. Go to the tenant portal and fill out the ticket form.
2. Select a property, describe the issue, and choose a category and priority.
3. After submission, keep the **ticket code** shown on screen (e.g. `K7MQ2-XR9TA`). Use **Track My Tickets** with that code to check status or edit the ticket. Only a hash of the code is stored.

### Admins

1. Sign in at `/admin/login` with the admin password.
2. Review tickets in the dashboard — click a row to open details and update status or notes.
3. Switch to the **Properties** tab to add or remove managed properties.

On first run, the database is seeded with four sample properties (Sunset Apartments, Oak Tree Residences, Harbor View Towers, Maple Grove Complex).

## Application Source

```
app/src/
├── app/
│   ├── page.tsx              # Landing page
│   ├── tenant/page.tsx       # Tenant portal
│   ├── admin/
│   │   ├── page.tsx          # Admin dashboard
│   │   └── login/page.tsx    # Admin login
│   └── api/
│       ├── auth/route.ts     # Login / logout
│       ├── tickets/route.ts  # List / create tickets
│       ├── tickets/[id]/     # Update ticket
│       └── properties/       # Property CRUD
├── components/
│   └── badges.tsx            # Status and priority badges
└── lib/
    ├── db.ts                 # SQLite setup and schema
    └── auth.ts               # JWT helpers
```

## API

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/properties` | — | List all properties |
| `POST` | `/api/properties` | Admin | Create a property |
| `DELETE` | `/api/properties/:id` | Admin | Delete a property |
| `GET` | `/api/tickets` | Admin | List all tickets |
| `POST` | `/api/tickets` | — | Submit a new ticket; returns `id` and a one-time `access_code` |
| `POST` | `/api/tickets/lookup` | Ticket code | Body `{ codes: [...] }`; returns only the tickets matching those codes |
| `PATCH` | `/api/tickets/:id` | Admin, or tenant with `access_code` | Admin: status / notes. Tenant: edit an open ticket |
| `POST` | `/api/tickets/:id/attachments` | Admin, or tenant with `access_code` form field | Upload photos / videos |
| `POST` | `/api/auth` | — | Admin login |
| `DELETE` | `/api/auth` | — | Admin logout |

## Database

Locally, SQLite data is stored in `app/data/propdesk.db` and persists across restarts.

On Vercel, the filesystem is ephemeral — ticket data must live in a hosted database. PropDesk uses [Turso](https://turso.tech/) (SQLite-compatible, free tier available).

### Set up Turso for production

1. Create a free account at [turso.tech](https://turso.tech/).
2. Install the CLI and create a database:
   ```bash
   curl -sSfL https://get.tur.so/install.sh | bash
   turso auth login
   turso db create propdesk
   ```
3. Get your credentials:
   ```bash
   turso db show propdesk --url
   turso db tokens create propdesk
   ```
4. In Vercel → **prop-desk** → **Settings** → **Environment Variables**, add:
   - `TURSO_DATABASE_URL` — the `libsql://...` URL from step 3
   - `TURSO_AUTH_TOKEN` — the token from step 3
5. Redeploy. Tickets and properties will now survive app updates and redeploys.

For persistent photo/video uploads on Vercel, enable **Vercel Blob** (required for attachments in production):

1. In Vercel → **prop-desk** → **Storage** → **Create Database** → **Blob**.
2. Connect the Blob store to the project. Vercel adds `BLOB_READ_WRITE_TOKEN` automatically.
3. Redeploy. New uploads are stored on Vercel Blob and served via public URLs.

> **Attachments show "File not found"?** Blob is not enabled, or files were uploaded before Blob was configured. Enable Blob, redeploy, and re-upload attachments — files in `/tmp` on Vercel are not kept between requests.

Tables:

- **properties** — managed buildings / complexes
- **tickets** — maintenance requests linked to a property

Ticket statuses: `open`, `in_progress`, `resolved`, `closed`.

Ticket priorities: `low`, `normal`, `high`, `urgent`.

## Deploy via GitHub

PropDesk is a full-stack Next.js app (API routes + SQLite), so it needs a Node.js host. The repo includes GitHub Actions workflows for CI and deployment to [Vercel](https://vercel.com).

### Option 1: Vercel + GitHub (recommended)

1. Go to [vercel.com/new](https://vercel.com/new) and import **pbpriel/PropDesk** from GitHub.
2. Set **Root Directory** to `app`.
3. Add environment variables:
   - `ADMIN_PASSWORD` — admin login password
   - `JWT_SECRET` — random secret for session tokens
   - `TURSO_DATABASE_URL` — from [Turso setup](#set-up-turso-for-production)
   - `TURSO_AUTH_TOKEN` — from [Turso setup](#set-up-turso-for-production)
4. In Vercel project **Settings → General → Node.js Version**, choose **20.x**.
5. Click **Deploy** (or **Redeploy** if you already imported the repo).

Vercel will build and publish the app on every push to `main`.

> **Data disappearing after deploy?** You need Turso configured — see [Set up Turso for production](#set-up-turso-for-production). Without it, Vercel has no persistent disk for SQLite.

### Option 2: GitHub Actions deploy

The repo includes `.github/workflows/deploy.yml`, which deploys to Vercel on push to `main`.

Add these [repository secrets](https://github.com/pbpriel/PropDesk/settings/secrets/actions) in GitHub:

| Secret | Where to find it |
|--------|------------------|
| `VERCEL_TOKEN` | [Vercel account tokens](https://vercel.com/account/tokens) |
| `VERCEL_ORG_ID` | Vercel project settings → General |
| `VERCEL_PROJECT_ID` | Vercel project settings → General |
| `ADMIN_PASSWORD` | Your chosen admin password |
| `JWT_SECRET` | Your chosen JWT secret |

CI runs on every pull request and push via `.github/workflows/ci.yml`.
