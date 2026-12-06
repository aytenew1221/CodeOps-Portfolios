# Campus Events Backend API

A secure RESTful backend API and Next.js frontend for managing campus events, sessions, organizer accounts, event publishing, and optional poster uploads. Built with **NestJS, TypeScript, JWT authentication, and JSON file-based storage**.

## Project Overview

The Campus Events Backend provides APIs for students, staff, and administrators to manage and discover campus events.

The system supports:

- User registration and login.
- JWT-based authentication.
- Role-based access control.
- Event creation, editing, and deletion.
- Draft and published event management.
- Event session management.
- Public access to published events.
- Protected administrative endpoints.
- Input validation and secure request handling.

## Technology Stack

| Technology        | Purpose              |
| ----------------- | -------------------- |
| Node.js           | JavaScript runtime   |
| NestJS            | Backend framework    |
| TypeScript        | Programming language |
| JWT / Passport    | Access-token authentication and route protection |
| Argon2id           | Password and refresh-token hashing |
| class-validator   | Request validation   |
| class-transformer | Data transformation  |
| JSON files        | Data persistence     |
| Jest              | Unit testing         |

## User Roles

The assignment's three primary roles are ADMIN, ORGANIZER, and STUDENT. STAFF is retained only as a compatibility role for accounts created by the earlier version:

| Role    | Permissions                                                     |
| ------- | --------------------------------------------------------------- |
| STUDENT | View published events and sessions                              |
| ORGANIZER | Create events and manage only events and sessions they own    |
| STAFF   | Legacy-compatible organizer role; manages events it owns        |
| ADMIN   | Manage users, events, publishing, and administrative operations |

### Authorization Rules

- Public users can register and log in.
- Public registration creates a STUDENT account.
- Only ADMIN users can create ORGANIZER accounts through the protected organizer-management endpoint. The legacy STAFF endpoint remains available for older clients.
- ORGANIZER, legacy STAFF, and ADMIN users can create draft events.
- ORGANIZER, legacy STAFF, and ADMIN users can edit draft events.
- Only ADMIN users can publish or unpublish events.
- Students and public visitors can access published events only.
- Draft events remain private.

## Getting Started

### 1. Prerequisites

Install:

- Node.js
- npm
- Git

Check your installed versions:

```bash
node --version
npm --version
```

### 2. Clone the Repository

```bash
git clone https://github.com/aytenew1221/CodeOps-Portfolios.git
```

Navigate to the backend:

```bash
cd CodeOps-Portfolios/practice/campus-fair-api/campus-events-backend
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the backend root directory.

```env
PORT=3001
JWT_ACCESS_SECRET=replace_with_a_random_secret_at_least_32_characters
JWT_REFRESH_SECRET=replace_with_a_different_random_secret_at_least_32_characters
ADMIN_SETUP_KEY=replace_with_a_private_setup_key_at_least_32_characters
```

**Security:** Generate separate, unpredictable values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (at least 32 characters each). Keep `.env` private; `.env.example` contains placeholders only. Never commit real secrets. `ADMIN_SETUP_KEY` is used only by the one-time bootstrap administrator endpoint.

For example, in PowerShell you can generate two independent values with:

```powershell
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$bytes1 = New-Object byte[] 48
$bytes2 = New-Object byte[] 48
$rng.GetBytes($bytes1)
$rng.GetBytes($bytes2)
[Convert]::ToBase64String($bytes1)
[Convert]::ToBase64String($bytes2)
```

### 5. Start the Development Server

```bash
npm run start:dev
```

The API should be available at:

```text
http://localhost:3001/api
```

## API Endpoints

All API endpoints use the `/api` global prefix.

### Authentication

| Method | Endpoint                    | Access                       |
| ------ | --------------------------- | ---------------------------- |
| POST   | `/api/auth/register`        | Public                       |
| POST   | `/api/auth/login`           | Public                       |
| POST   | `/api/auth/refresh`         | Public                       |
| GET    | `/api/auth/me`              | Authenticated                |
| POST   | `/api/auth/logout`          | Authenticated                |
| POST   | `/api/auth/bootstrap-admin` | Protected bootstrap workflow |
| POST   | `/api/auth/organizers`      | ADMIN                        |
| POST   | `/api/auth/staff`           | ADMIN (legacy compatibility) |

### Events

| Method | Endpoint                    | Access                                |
| ------ | --------------------------- | ------------------------------------- |
| GET    | `/api/events`               | Public – published events             |
| GET    | `/api/events/:id`           | Public – published events             |
| POST   | `/api/events`               | STAFF, ADMIN                          |
| PATCH  | `/api/events/:id`           | ADMIN or owning ORGANIZER/STAFF       |
| DELETE | `/api/events/:id`           | ADMIN or owning ORGANIZER/STAFF       |
| PATCH  | `/api/events/:id/publish`   | ADMIN                                 |
| PATCH  | `/api/events/:id/unpublish` | ADMIN                                 |
| POST   | `/api/events/:id/poster`    | ADMIN or owning ORGANIZER/STAFF; JPEG/PNG, max 5 MB |
| GET    | `/api/events/:id/poster`    | Public only after event publication  |
| GET    | `/api/events/manage/:id/poster` | ADMIN or owning ORGANIZER/STAFF  |
| GET    | `/api/events/manage`        | ADMIN: all; STAFF: own events          |
| GET    | `/api/events/manage/:id`    | ADMIN or owning ORGANIZER/STAFF       |

### Event Sessions

- Public `GET /api/events/:id/sessions` and `GET /api/events/:id/sessions/:sessionId` return sessions only when the parent event is published.
- `GET /api/events/manage/:id/sessions` and `GET /api/events/manage/:id/sessions/:sessionId` require ADMIN or the owning ORGANIZER/STAFF account.
- Creating, deleting, and updating sessions require ADMIN or the owning ORGANIZER (legacy STAFF accounts are also supported).
- `PATCH /api/events/:id/sessions/:sessionId` is the assignment's protected session-update route. Every session operation verifies the parent event and session-to-event relationship, preventing access by guessing either an event ID or session ID.


## Day 62 — Resource-level authorization and event posters

`EventPolicy` is a pure policy class shared by event and session operations. `canManage` permits ADMIN for every event and permits ORGANIZER (plus legacy STAFF accounts) only when the authenticated user ID matches `event.organizerId`. Older records with `ownerId` remain supported. New event records set `organizerId` from the authenticated user on the server; request bodies cannot choose or change ownership.

The controllers use `RolesGuard` for the coarse role gate. The service repeats the resource check so non-HTTP callers cannot bypass ownership. A student attempting a write receives 403 from the role guard. An organizer attempting to access another organizer's event receives 404 to avoid confirming that event exists. Session updates first verify the parent event and that the session belongs to the URL event, then apply the same parent-event policy.

The optional poster endpoint is implemented. Uploads use Multer memory storage, a 5 MB limit, and server-side JPEG/PNG signature validation. The service authorizes before writing to `uploads/`, generates the filename, updates the event record, removes replaced posters, and cleans up on failure. The upload directory is not exposed as a static folder. Public poster reads work only for published events; draft posters require the owner or an administrator.

Create organizer accounts from the administrator Account Management page or `POST /api/auth/organizers`. Existing STAFF accounts remain supported for backward compatibility. The example `data/users.json` is intentionally empty; bootstrap the first administrator using the setup key, then create organizer accounts.

Run the authorization policy tests with `npm test`. The project also retains the existing event and authentication tests.

## Day 61 — JWT Authentication

The Day 61 implementation uses the existing JSON user repository; it does not create a second user store.

### Token flow

- Registration accepts a name, valid email, and password of 8–64 characters. New passwords are hashed with Argon2id. Public registration always creates a `STUDENT`; client-supplied roles are rejected by the global validation pipe.
- Login returns a 15-minute access token and a 7-day refresh token. Both use HS256 but have different secrets. The access token contains `sub`, `email`, and `roles`; the refresh token contains `sub` and a unique `jti` identifier.
- Only an Argon2id hash of the current refresh token is stored in `data/users.json`. The raw refresh token is returned to the client and is never persisted.
- `POST /api/auth/refresh` verifies the refresh token, checks its Argon2id hash, and rotates it. A previously used refresh token cannot be reused.
- `GET /api/auth/me` and `POST /api/auth/logout` require a valid access token. Logout clears the stored refresh-token hash.
- Logout does not immediately revoke an access token already issued; it can remain valid until its 15-minute expiry. Immediate access-token revocation requires additional server-side revocation state.

### Existing account compatibility

Accounts created by the previous bcrypt-based implementation remain able to sign in. After a successful legacy login, the password hash is upgraded to Argon2id. New registrations use Argon2id directly.

### Global route protection

`JwtAuthGuard` is registered with `APP_GUARD`. Routes are protected by default. `@Public()` is used for registration, login, refresh, the existing one-time setup-key bootstrap endpoint, and public published-event browsing routes. The bootstrap endpoint remains protected by `ADMIN_SETUP_KEY` so the first administrator can be created before an authenticated administrator exists. Role-specific endpoints continue to use `RolesGuard`.

### Swagger

Swagger is available at `http://localhost:3001/api/docs`. Use the **Authorize** control to provide an access token as a Bearer token.

### Run Day 61 API checks

With the backend running and `.env` configured, open another PowerShell terminal in the backend folder and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\test\day61-auth-assessment.ps1
```

The script creates a temporary student account with a random email and checks registration, validation, login, protected routes, token tampering, refresh rotation, and logout. It prints response statuses and does not print tokens.
