# StoryForge

StoryForge is Nightshift build 053: a dark-mode collaborative writer room delivered as a single TypeScript service. The frontend is Vite + React, the backend is Hono, persistence is SQLite, and the backend serves the built client from `dist/client`.

Live URL placeholder: https://storyforge053.colmena.dev

## Features

- Real authentication with registration, login, logout, password hashing, and cookie-backed sessions.
- Shared writer rooms with room creation, invite-code joins, owner/member roles, and persisted membership.
- Story board workflow with card creation and status movement across `idea`, `drafting`, `review`, and `done`.
- Per-card comment timeline stamped with the authenticated actor from the current session.
- Prompt suggestion panel powered by a backend integration with the Datamuse API.
- Seed flow for fast local demos with reusable demo accounts and shared seeded rooms.
- Responsive dark-mode UI optimized for desktop and mobile.

## Stack

- Frontend: React 18, Vite, TypeScript
- Backend: Hono, Node 24
- Storage: SQLite via `better-sqlite3`
- Deployment shape: single Node service serving both API and built frontend

## Scripts

```bash
npm run dev
npm run check-types
npm run build
npm run start
```

## Local Development

```bash
npm install
npm run dev
```

The Vite dev server runs on `http://localhost:5173` and proxies API traffic to the backend on `http://localhost:3000`.

## Production Run

```bash
npm install
npm run build
PORT=3000 npm run start
```

The production process serves both the API and the built React app from a single Node service.

## Demo Seed Flow

Seed demo data from the UI or with the API:

```bash
curl -X POST http://localhost:3000/api/seed -H 'content-type: application/json' -d '{"force":true}'
```

Seeded demo accounts:

- `lena@storyforge.demo` / `storyforge-demo`
- `marc@storyforge.demo` / `storyforge-demo`
- `june@storyforge.demo` / `storyforge-demo`

## API Overview

- `GET /api/health`
- `GET /api/auth/session`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `POST /api/seed`
- `GET /api/dashboard`
- `GET /api/rooms/:id`
- `POST /api/rooms`
- `POST /api/rooms/join`
- `POST /api/rooms/:id/cards`
- `PUT /api/rooms/:roomId/cards/:cardId/status`
- `POST /api/rooms/:roomId/cards/:cardId/comments`
- `GET /api/prompts/suggestions`

Session notes:

- Auth endpoints manage the `storyforge_session` HTTP-only cookie.
- Dashboard and room/card/comment routes require an authenticated session.
- Prompt suggestions are fetched server-side from Datamuse and returned on the app’s same-origin API surface.

## Docker

The Dockerfile and compose setup target `node:24-bookworm-slim`.

```bash
docker compose up --build
```

SQLite data persists in the named volume mounted at `/app/data`.

## Production

```bash
npm run build
npm run start
```

The backend serves the production frontend directly from `dist/client`, so deployment is a single process.

## Validation

- `npm install`
- `npm run check-types`
- `npm run build`

## License

MIT. See `LICENSE`.
