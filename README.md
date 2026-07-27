# PropDesk

PropDesk is a property maintenance ticket management app. Tenants submit and track repair requests; property managers sign in to an admin dashboard to triage tickets and manage properties.

## Features

**Tenant portal** (`/tenant`)
- Submit maintenance tickets with category, priority, and property selection
- Track ticket status by email address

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
- [SQLite](https://www.sqlite.org/) via [better-sqlite3](https://github.com/WiseLibs/better-sqlite3)
- [jose](https://github.com/panva/jose) for JWT-based admin auth

## Repository Structure

```
PropDesk/
├── README.md
├── package.json          # Root scripts (delegates to app/)
└── app/                  # Next.js application
    ├── src/              # Application source
    ├── data/             # SQLite database files
    ├── middleware.ts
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
| `ADMIN_PASSWORD` | Password for admin login | `admin123` |
| `JWT_SECRET` | Secret used to sign admin session tokens | `fallback-secret` |

Change both defaults before deploying to production.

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
3. After submission, note the ticket ID or use **Track My Tickets** with your email to check status.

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
| `GET` | `/api/tickets?email=` | — | List tickets for a tenant email |
| `POST` | `/api/tickets` | — | Submit a new ticket |
| `PATCH` | `/api/tickets/:id` | Admin | Update ticket status / notes |
| `POST` | `/api/auth` | — | Admin login |
| `DELETE` | `/api/auth` | — | Admin logout |

## Database

SQLite data is stored in `app/data/propdesk.db`. The schema is created automatically on first access. Tables:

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
4. In Vercel project **Settings → General → Node.js Version**, choose **20.x** (required for `better-sqlite3`).
5. Click **Deploy** (or **Redeploy** if you already imported the repo).

Vercel will build and publish the app on every push to `main`. Your live URL will look like `https://propdesk.vercel.app`.

> **Build failed with `better-sqlite3` / Node 24?** That means an old deploy ran before commit `22c2b96`. Redeploy the latest `main` and set Node.js to **20.x** in project settings.

> **Note:** On Vercel, SQLite runs on ephemeral storage (`/tmp`). Data resets when the server cold-starts. Fine for demos; use a hosted database for production.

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
