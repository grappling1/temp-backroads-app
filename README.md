# Treydora Credit Intelligence

**Repair. Resolve. Rebuild.**

Proposed domain: [TreydoraCredit.com](https://TreydoraCredit.com)

Standalone platform for Credit Repair Intelligence, Debt Resolution Intelligence, and Financial Recovery Intelligence.

## Stack

- **Frontend:** React + TypeScript (Vite)
- **Backend:** Node.js + Express + TypeScript
- **Database:** SQLite locally (schema designed for PostgreSQL production)
- **Adapters:** Mock AI, mail, payments, and local document storage

## Compliance posture

- No fabricated testimonials, success rates, or guarantees
- Demo / synthetic data is always labeled
- No bureau scraping or bureau password collection
- No live payments or live regulated submissions
- Technical readiness ≠ commercial availability
- Uploaded documents are treated as untrusted

## Quick start

```bash
cp .env.example server/.env
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

- Website: http://localhost:5173
- API: http://localhost:4000/api/health
- Customer dashboard (after login / demo): http://localhost:5173/app
- Admin: http://localhost:5173/admin

### Demo accounts (seeded)

| Role     | Email                     | Password    |
|----------|---------------------------|-------------|
| Customer | demo@treydoracredit.local | DemoPass123! |
| Admin    | admin@treydoracredit.local| AdminPass123! |

## Design references

Mandatory UI recreations live in `design-references/` (screenshots are references only — not page backgrounds). Photography assets are under `client/public/photography/`.

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | API + web |
| `npm test` | Focused unit/API tests |
| `npm run build` | Production build |
| `npm run db:migrate` | Apply schema |
| `npm run db:seed` | Seed demo data |

## Note on repository placement

Intended permanent GitHub repo: `grappling1/treydora-credit-intelligence` (separate from other Treydora apps).

If that repo could not be created yet (API permissions / rate limit), this foundation may be opened as a PR against `temp-backroads-app` as an interim host only. Do not treat `temp-backroads-app` as the long-term product home.
