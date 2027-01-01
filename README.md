# Expense Tracker

Personal expense tracker built with Next.js App Router and Supabase (UI branded as **BetPay**). Visitors run an isolated browser demo on the root route, while an authenticated owner syncs expenses against a Supabase PostgreSQL database.

## Key Features

- **Dual-Mode Access on `/`**: Anonymous visitors enter Demo Mode backed by `localStorage` (`betpay_demo_expenses_v1`) with four fictitious seed entries, a 200-item cap, Zod schema validation on load, and a Reset Demo button. Signed-in owners enter Owner Mode backed by Supabase without mixing demo and database records.
- **Expense CRUD**: Add expenses from the main form, list up to 100 latest entries, and edit or delete entries in modals. Forms validate input with `react-hook-form` and `zod` (1 to 100 characters for title, positive IDR amount).
- **Quick Category Carousel**: Horizontal scrollable bar with 10 preset categories (`Makan`, `Kopi`, `Bensin`, `Belanja`, `Parkir`, `Hiburan`, `Kesehatan`, `Pendidikan`, `Transportasi`, `Lainnya`) plus keyword-based emoji matching per item.
- **WIB Spending Summaries**: Summary card tracks spending for Today, This Week (starting Monday), and This Month in `Asia/Jakarta` (WIB) time, paired with a sticky grand-total footer.
- **Owner Authentication & Session Handling**: Email/password login on `/login` via Supabase Auth (`@supabase/ssr`), middleware session refresh, global sign-out, a session recovery screen, and an expired-session modal.
- **Write Guard & Security Headers**: Server Actions block Supabase mutations outside Vercel production unless you set `NEXT_PUBLIC_APP_ENV=sandbox`. `next.config.ts` sets `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`, `X-Robots-Tag`, `Content-Security-Policy-Report-Only`, and `Cache-Control: private, no-store, must-revalidate` on `/`.

## Tech Stack

- **Framework**: Next.js 15 (App Router, Server Actions, Turbopack), React 19, TypeScript 5
- **Database & Auth**: Supabase (`@supabase/supabase-js`, `@supabase/ssr`)
- **Forms & Validation**: React Hook Form, Zod, `@hookform/resolvers`
- **Styling & Icons**: Tailwind CSS 4 (`@tailwindcss/postcss`), `clsx`, `tailwind-merge`, Lucide React
- **Testing & Linting**: Vitest 4, ESLint 9 (`eslint-config-next`)
- **Runtime**: Node.js 22.x

## Environment Variables

Copy `.env.example` to `.env.local` and set the values below:

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL for client, server, and middleware |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase public anon key |
| `NEXT_PUBLIC_APP_ENV` | Local / Sandbox | Set to `sandbox` to allow Supabase write mutations outside Vercel production (`VERCEL_ENV=production`) |

Demo Mode on `/?demo=1` or `/dev-demo` (in development) runs in the browser without calling Supabase.

## Getting Started

### Prerequisites

- Node.js 22.x (matches `.node-version` and `package.json`)
- npm

### Installation & Local Development

```bash
git clone https://github.com/RobertusWilliamSusanto/expense-tracker.git
cd expense-tracker
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts

```bash
npm run dev    # Start local dev server with Turbopack
npm run build  # Build production bundle with Turbopack
npm run start  # Start production server
npm run lint   # Run ESLint
npm test       # Run Vitest unit tests
```

## License

MIT
