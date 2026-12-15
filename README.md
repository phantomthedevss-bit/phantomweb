# PHANTOM // Underground Signal Network

A terminal-inspired social feed for developers and security learners. Built with Next.js App Router, Supabase, Tailwind CSS, Lucide and Highlight.js.

## Features
- Anonymous Supabase identity with handle claims (no email required).
- Shared posts, replies, ACKs, bookmarks and Realtime updates.
- Graceful localStorage preview when Supabase is not configured.
- Code snippets with syntax highlighting and copy button.
- Private `/admin` command center for moderation, bans, badges, broadcasts and simulated bot controls.
- Seed data for 15 simulated personas, 20 technical posts and reply threads.
- Database-coordinated bot tick cooldown to prevent multiple tabs from spamming activity.

## Setup
1. Create a Supabase project and enable Authentication → Providers → Anonymous sign-ins.
2. Paste `supabase/schema.sql` into the Supabase SQL Editor and run it.
3. Copy `.env.example` to `.env.local`, then fill in the Supabase URL, anon key, service role key, admin password, and a random 32+ character `ADMIN_SESSION_SECRET`.
4. Run `npm install`, `npm run dev`, then open http://localhost:3000.
5. Open `/admin` to seed the database.

## Scripts
- `npm run dev` — local development
- `npm run typecheck` — TypeScript check
- `npm run lint` — ESLint
- `npm run build` — production build
- `npm run seed` — seed Supabase from the server-side service key

## Vercel
Import the `phantomweb` GitHub repository. Add all five environment variables from `.env.example` in Project Settings → Environment Variables, then deploy. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only. The example admin password is only a development default; replace it with a unique secret before making the admin console public.

## Security notes
Supabase anonymous auth is browser/device-bound until the user links a permanent sign-in method. RLS ties writes to the authenticated user and claimed profile. Service-role credentials are used only in server route handlers. Local preview mode is browser-local and does not sync between devices.

Made with care by Phantom. // PHΛNTOM_0x404
