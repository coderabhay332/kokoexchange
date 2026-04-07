## Koko Exchange Monorepo

This monorepo contains a simple spot-exchange style system with multiple services:

- **api**: HTTP API for markets, depth, trades, orders, and user endpoints
- **ws**: WebSocket server for realtime subscriptions (depth, trades, tickers)
- **engine**: Matching engine and in-memory orderbook with optional snapshotting
- **db**: Prisma schema and utilities (seed, cron/refresh jobs)
- **frontend**: Next.js UI
- **mm**: Simple market maker / load generator
- **docker**: Dockerfile and Compose for local orchestration


### Ports

- Postgres: `5432`
- Redis: `6379`
- API: `3000`
- WS: `3001`
- Frontend: `3002`


## Quick Start (Docker)

This is the fastest way to bring up all services with correct wiring.

1) Create an `.env` file at `koko-exchange/.env` with database URLs (used by Prisma):

```env
# Prisma
DATABASE_URL=postgresql://postgres:postgres@postgres:5432/orderbook
DIRECT_URL=postgresql://postgres:postgres@postgres:5432/orderbook

# Optional: if you run API locally without docker and want kline route via env vars
PGUSER=postgres
PGHOST=localhost
PGDATABASE=orderbook
PGPASSWORD=postgres
PGPORT=5432
```

2) From `koko-exchange/docker`, start the stack:

```bash
docker compose up --build
```

What this does:
- Starts `postgres` and `redis`
- Builds and starts `api`, `db`, `engine`, `mm`, and `ws`
- The `api` service runs `npx prisma db push` on startup so the schema is in place

3) Open the apps:
- API: `http://localhost:3000`
- WS (raw websocket): `ws://localhost:3001`
- Frontend (if you prefer to run it separately, see Local Dev below): `http://localhost:3002`


## Local Development (without Docker)

Use this if you want to iterate on one service quickly.

1) Install prerequisites:
- Node.js 18+
- Postgres 15+
- Redis 6+

2) Start databases locally:
- Postgres on `localhost:5432` with a database named `orderbook`
- Redis on `localhost:6379`

3) Create `.env` at `koko-exchange/.env`:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/orderbook
DIRECT_URL=postgresql://postgres:postgres@localhost:5432/orderbook
# Optional, used by some API routes (kline):
PGUSER=postgres
PGHOST=localhost
PGDATABASE=orderbook
PGPASSWORD=postgres
PGPORT=5432
```

4) Install dependencies at the service you want to run (repeat per service as needed):

```bash
cd koko-exchange/db && npm i
cd ../api && npm i
cd ../engine && npm i
cd ../ws && npm i
cd ../frontend && npm i
cd ../mm && npm i
```

5) Prepare Prisma client and schema:

```bash
# Generate Prisma client for API (API copies schema from db via a script)
cd koko-exchange/api
npm run prisma:sync && npm run prisma:generate

# Alternatively, you can push the schema via docker or using db package commands
```

6) Start services during development:

```bash
# Database utilities (seed/cron)
cd koko-exchange/db
npm run build && npm run seed:db       # optional: seed sample data
npm run build && npm run refresh:views # optional: refresh materialized views/cron

# API (HTTP, port 3000)
cd ../api
npm run dev

# WebSocket (port 3001)
cd ../ws
npm run dev

# Engine (matching engine + snapshot)
cd ../engine
npm run dev

# Market Maker (optional load gen)
cd ../mm
npm run dev

# Frontend (Next.js, port 3002)
cd ../frontend
npm run dev
```


## Data Flow Overview

- **Frontend** talks to **API** over HTTP for markets, tickers, kline, orders, and to **WS** for realtime streams (depth, trades, tickers).
- **Engine** maintains in-memory orderbooks and publishes updates (e.g., via Redis). It can boot with `WITH_SNAPSHOT=true` to prime orderbooks.
- **DB** holds relational state (users, assets, trades, transactions). Prisma manages schema and client generation.
- **API** interacts with Postgres (Prisma) and Redis; some routes (e.g., `kline`) use PG envs directly.
- **WS** provides pub/sub for clients. Subscriptions are defined in `ws/src/types` and handled by `SubscriptionManager`.
- **MM** optionally posts orders/streams to simulate market activity.


## Environment Variables

- `DATABASE_URL`: Prisma primary connection string
- `DIRECT_URL`: Prisma direct connection (long-running operations)
- `WITH_SNAPSHOT`: when set (engine), loads an initial snapshot on start
- `PG*`: `PGUSER`, `PGHOST`, `PGDATABASE`, `PGPASSWORD`, `PGPORT` are used by `api/src/routes/kline.ts` if you run that route locally
- `PORT`: used by API to select HTTP port (defaults to 3000)

Redis URLs are currently hardcoded to `redis://localhost:6379` in code for local/dev. In Docker, the service name `redis` is used via container networking; if needed, you can parameterize this in future.


## Service Scripts (reference)

- `api/package.json`
  - `dev`: prisma sync + generate, build, start
  - `start`: run built server (`dist/api/src/index.js`)
  - `build`: `tsc -b`
  - `prisma:sync`: copy `../db/prisma` to `api/prisma`
  - `prisma:generate`: generate Prisma client

- `db/package.json`
  - `dev`: build then run
  - `seed:db`: build then run seeding script
  - `refresh:views`: build then run cron/refresh script

- `engine/package.json`
  - `dev`: build then `start:snapshot` (runs with `WITH_SNAPSHOT=true`)
  - `start`: run engine
  - `test`: `vitest`

- `ws/package.json`
  - `dev`: build then start WS server

- `frontend/package.json`
  - `dev`: Next dev on `3002`
  - `start`: Next start on `3002`

- `mm/package.json`
  - `dev`: build then start simple maker


## Docker Details

- Compose file: `docker/docker-compose.yml`
  - Services: `postgres`, `redis`, `api`, `db`, `engine`, `mm`, `ws`
  - Shares a bridge network `app-network`
  - Maps `postgres:5432`, `api:3000`, `ws:3001`
  - `api` runs `npx prisma db push && npm run start` on boot
  - Supply `.env` from `koko-exchange/.env`

- Image build: `docker/Dockerfile`
  - Uses `ARG SERVICE_NAME` to build each service
  - Copies `db/prisma` into each service for Prisma
  - Runs `npx prisma generate` and `npm run build`


## Troubleshooting

- If Prisma client is missing: run `npm run prisma:sync && npm run prisma:generate` in `api`
- If DB connection fails in Docker: ensure `.env` is present at `koko-exchange/.env` with the docker `postgres` hostname
- Port conflicts: stop any local services on 3000/3001/3002/5432/6379
- Windows + Docker Desktop: ensure file sharing for the project directory is allowed


## Project Structure

```
koko-exchange/
  api/
  db/
  docker/
  engine/
  frontend/
  mm/
  shared-types/
  ws/
```

Each subfolder is an npm package with its own `package.json` and build/start scripts.


