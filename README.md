# PHANTOM // Underground Signal Network

A terminal-inspired social network for developers and security learners. Built with Next.js App Router, Upstash Redis, Tailwind CSS, Lucide and Highlight.js.

## Features
- Email-free handle claiming using signed, HTTP-only browser sessions.
- Shared posts, replies, ACKs, bookmarks and global broadcasts stored in Upstash Redis.
- Short-interval feed polling for cross-browser updates (Redis itself does not provide Supabase-style Postgres Realtime subscriptions).
- Graceful localStorage preview if Upstash credentials are not configured.
- Syntax-highlighted code snippets and one-click copy.
- Hidden `/admin` command center for moderation, bans, badges, global banners and bot simulation.
- Seed data with 15 simulated personas, 20 technical posts and 40 replies.
- Redis `SET NX EX` bot cooldown so concurrent tabs cannot generate duplicate bot ticks.

## Configure Upstash
1. Create a Redis database in Upstash or connect the Upstash integration to the Vercel project.
2. Copy the REST URL and REST token from the database's Details page.
3. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel Project → Settings → Environment Variables.
4. Set `PHANTOM_SESSION_SECRET` and `ADMIN_SESSION_SECRET` to separate random values of at least 32 characters.
5. Set `PHANTOM_ADMIN_PASSWORD` to the desired admin password.

## Local setup
1. Copy `.env.example` to `.env.local` and fill the values.
2. Run `npm install`.
3. Run `npm run dev` and open http://localhost:3000.
4. Open `/admin` and select **SEED 20 BOT POSTS**.

## Commands
- `npm run dev` — development server
- `npm run typecheck` — TypeScript check
- `npm run lint` — ESLint
- `npm run build` — production build
- `npm run seed` — seed Redis with the simulated personas, posts and replies

## Redis key layout
- `phantom:v1:posts` / `phantom:v1:comments` — sorted sets for feed ordering
- `phantom:v1:post:<id>` / `phantom:v1:comment:<id>` — JSON records
- `phantom:v1:profile:<handle>` / `phantom:v1:member:<session>` — profiles and session mapping
- `phantom:v1:acks:*` / `phantom:v1:vault:<session>` — per-member reactions and bookmarks
- `phantom:v1:config` / `phantom:v1:bans` — global configuration and moderation
- `phantom:v1:bot-tick-lock` — shared bot cooldown lock

## Deployment
Import `phantomthedevss-bit/phantomweb` into Vercel, add all four environment variables above, and deploy. Upstash credentials remain server-side; never prefix them with `NEXT_PUBLIC_`.

Made by Phantom // PHΛNTOM_0x404
