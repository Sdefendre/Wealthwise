# WealthWise

Live demo: <https://sdefendre.github.io/Wealthwise/>

A Next.js money dashboard. Import a CSV bank statement, see totals and charts, or start from the bundled sample. No Plaid, no bank login, no hosted account.

A DefendreSolutions project.

## What it does

The dashboard opens from a bundled sample statement. You can download that CSV as a template, or drop in your own export.

CSV import runs in the browser (`lib/finance.ts`). The file needs a header row with Date, Description, and Amount. Category and Account are optional and extra columns are ignored. Dates can be `YYYY-MM-DD`, `MM/DD/YYYY`, `DD/MM/YYYY`, `MMM D, YYYY`, or `D MMM YYYY`. Positive amounts count as income, negative as expenses.

From the loaded rows the dashboard shows totals for income, expenses, savings, and investments, a savings rate, an income share breakdown, a monthly cashflow area chart, an expense pie chart, monthly expense bars, account balances, and recent transactions.

The transactions page (`/transactions`) lists rows read from Postgres with income, expense, and net summary cards.

The analytics page (`/analytics`) shows fixed sample metrics for layout purposes. It is not connected to the database or to the imported rows.

`POST /api/upload` is a server route that sends a file to Mistral for OCR and writes the extracted rows to Postgres through Drizzle. No page calls it yet; the in-app uploader accepts CSV only.

Supabase email login and signup live under `/auth`, and `middleware.ts` redirects signed-out requests to `/auth/login`. You need your own Supabase project for that, and a Postgres database for persisted rows. The GitHub Pages demo is the static site in `docs/`; it does not run the Next.js app.

## Tech stack

| Category | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router) |
| UI library | React 18 |
| Language | TypeScript |
| Styling | Tailwind CSS, shadcn/ui |
| Charts | Recharts |
| Database | PostgreSQL via Drizzle ORM (`drizzle/`), plus a Prisma client (`prisma/`) used by the transactions page |
| Auth | Supabase Auth, email and password (`@supabase/ssr`) |
| Optional OCR | Mistral chat completions API |
| Tests | Vitest |
| Package manager | Bun (`bun.lock`). The npm scripts in `package.json` also work. |

## Getting started

### Prerequisites

- [Bun](https://bun.sh/) (CI runs `bun install --frozen-lockfile`)
- [Node.js](https://nodejs.org/) 22.9 or newer (`bun run migrate` uses `tsx --env-file-if-exists`)
- A Postgres database for migrations, the transactions page, and the OCR upload route
- A Supabase project for login and signup

### Setup

1. Clone the repository, copy `.env.example` to `.env.local`, and fill in your values:

```bash
git clone https://github.com/Sdefendre/Wealthwise.git
cd Wealthwise
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
DATABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
MISTRAL_API_KEY=
```

`SUPABASE_SERVICE_ROLE_KEY` and `MISTRAL_API_KEY` are optional. CSV import and the charts work without them. See `.env.example` for where to find each value.

2. Install dependencies:

```bash
bun install
```

3. Generate the Prisma client if you plan to open the transactions page:

```bash
bunx prisma generate
```

4. Apply database migrations:

```bash
bun run migrate
```

5. Start the development server:

```bash
bun run dev
```

The app runs at <http://localhost:3000>.

> **Note:** Never commit real bank statements, exports, account numbers, or `.env` files. Use `fixtures/` (such as `fixtures/sample-statement.csv`) with fake data only.

### Scripts

These are the scripts in `package.json`. Run them with Bun or npm.

| Script | Command | What it does |
| --- | --- | --- |
| Dev server | `bun run dev` | `next dev` on <http://localhost:3000> |
| Production build | `bun run build` | `next build` |
| Production server | `bun run start` | `next start` |
| Lint | `bun run lint` | `next lint` |
| Tests | `bun run test` | `vitest` in watch mode. Use `bun run test run` for a single pass |
| Migrations | `bun run migrate` | Applies the Drizzle migrations in `drizzle/migrations`. Reads `DATABASE_URL` from `.env.local` if present, otherwise from the environment |

`npm run dev`, `npm run build`, `npm run start`, `npm run lint`, `npm run test`, and `npm run migrate` call the same commands.

### Checking CSV imports

Run `bun run test run` for a single pass. To check how an import appears in a different time zone, use `TZ=America/New_York bun run test run` or `TZ=Asia/Tokyo bun run test run`. The [sample statement test](fixtures/sample-statement.test.ts) checks six fictional transactions against the [CSV fixture](fixtures/sample-statement.csv).

For a manual check, open `/dashboard` and import a small synthetic file with this header and these rows.

```csv
Date,Description,Amount,Category,Account
2026-01-01,Example deposit,100,Income,Demo
2026-01-02,"Cafe, Main Street",-12.50,Dining,Demo
```

The dashboard combines imported transactions with its built-in examples. Compare the change in totals against the initial values. This file should add $100 in income and $12.50 in expenses. CSV parsing happens in the browser and does not use the OCR endpoint.

### Database

The schema is `drizzle/schema.ts` and the migration history is `drizzle/migrations`.

```bash
bunx drizzle-kit generate
bun run migrate
```

The transactions page reads through the Prisma client in `lib/prisma.ts`, which is built from `prisma/schema.prisma`. The OCR upload route and the migration script write and read through Drizzle.

## Project structure

```
Wealthwise/
├── app/                 # App Router: landing, dashboard, analytics, transactions, auth, /api/upload
├── components/          # Landing page, dashboard, statement upload, shadcn/ui primitives
├── docs/                # Static marketing site deployed to GitHub Pages
├── drizzle/             # Drizzle schema and SQL migrations
├── fixtures/            # Sample statement CSV and its test
├── hooks/               # use-mobile, use-toast
├── lib/                 # CSV parsing and summaries, db, prisma, env, Supabase helpers
├── prisma/              # Prisma schema used by the transactions page
├── public/              # Placeholder images
├── scripts/migrate.ts   # `bun run migrate`
├── styles/, types/      # Shared CSS and CSV type declarations
└── middleware.ts        # Supabase session check and auth redirects
```

## Contributing

Issues and pull requests are welcome. Run `bun run lint` and `bun run test` before opening a PR, and use fake statements only. Security reports go through `SECURITY.md`, not public issues.

## License

[MIT](LICENSE) © Steve Defendre
