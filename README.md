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

## Deploy free on Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/phantomthedevss-bit/phantomweb)

1. Open the Deploy to Render button and sign in to Render.
2. Connect GitHub and select `phantomthedevss-bit/phantomweb`.
3. Render reads `render.yaml`. Choose **Deploy Blueprint**.
4. Enter the Upstash REST URL, Upstash REST token, and a strong, unique admin password when prompted. Render generates both session secrets automatically.
5. Wait for the service status to become **Live**, then open its `.onrender.com` URL.

The Blueprint uses the free Node web-service plan in Frankfurt. Free services sleep after 15 minutes without traffic and can take about a minute to wake. For automatic deploys after future GitHub pushes, open the service's Settings and change Auto-Deploy to **On Commit**.

## Configure Upstash

The app needs these server-side environment variables:
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `PHANTOM_SESSION_SECRET` (at least 32 random characters)
- `ADMIN_SESSION_SECRET` (a separate secret, at least 32 random characters)
- `PHANTOM_ADMIN_PASSWORD` (a strong, unique password)

The Render Blueprint generates the two session secrets and prompts for the remaining credentials. For other hosts, create these variables in that host's private environment-variable settings. Never put secrets in client-side variables or commit real values to GitHub.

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

Made by Phantom // PHΛNTOM_0x404
