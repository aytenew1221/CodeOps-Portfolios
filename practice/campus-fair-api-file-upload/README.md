# Campus Fair API — Full Project

This archive contains the NestJS backend and Next.js frontend for the Campus Fair project.

## Start the backend

```powershell
cd campus-events-backend
npm install
Copy-Item .env.example .env
```

Edit `.env` and replace all three secret placeholders with independent random values of at least 32 characters. Then run:

```powershell
npm run start:dev
```

The API runs at `http://localhost:3001/api`; Swagger is at `http://localhost:3001/api/docs`.

Bootstrap the first administrator once with `POST /api/auth/bootstrap-admin`, using the `ADMIN_SETUP_KEY` value from `.env`. Then sign in and create Organizer accounts from the frontend's Account Management page.

## Start the frontend

Open a second terminal:

```powershell
cd campus-events-frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

The frontend runs at `http://localhost:3000` and calls the backend at `http://localhost:3001/api`.

## Main authorization routes

- `PATCH /api/events/:id` — ADMIN or owning ORGANIZER.
- `PATCH /api/events/:id/sessions/:sessionId` — ADMIN or owning ORGANIZER.
- `POST /api/events/:id/poster` — optional poster upload, JPEG/PNG, maximum 5 MB.
- `GET /api/events/:id/poster` — public only after publication.
- `GET /api/events/manage/:id/poster` — ADMIN or owning ORGANIZER for drafts.

Legacy STAFF accounts and their older `ownerId` event records remain supported. New events use the authenticated user's ID as `organizerId`; the API never trusts ownership fields from the request body.

## Tests

From `campus-events-backend`:

```powershell
npm test
npm run build
```

The example `data/users.json` is intentionally empty so private account records and password hashes from the development machine are not included. `data/events.json` contains sample event/session records.
