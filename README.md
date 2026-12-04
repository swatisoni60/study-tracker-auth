# Study Tracker (with login)

Students sign up, sign in and manage their own subjects and tasks. No user can see or change another user's data.

**Live app:** [https://YOUR-VERCEL-URL](https://study-tracker-auth-qzq2jdzp8-swatisoni60s-projects.vercel.app/)

## Features

- Sign up, sign in and sign out
- Add and delete subjects
- Add, complete and delete tasks, with optional due dates
- Each user sees only their own data

**Stack:** HTML/CSS/JavaScript, Node.js, Express, PostgreSQL (Neon), hosted on Vercel.

## Setup

Needs Node.js 22.13 or newer.

### 1. Get the code

```bash
git clone https://github.com/swatisoni60/study-tracker-auth.git
cd study-tracker-auth
npm install
```

### 2. Create the database

1. Create a free PostgreSQL database at https://neon.com, or through the Vercel Marketplace.
2. Open the SQL Editor, paste all of `schema.sql` and run it.
3. Copy the connection string.

### 3. Run locally

```bash
cp .env.example .env     # Windows: copy .env.example .env
```

Paste the connection string into `.env` after `DATABASE_URL=`, then:

```bash
npm start
```

Open http://localhost:3000.

### 4. Deploy to Vercel

1. Import the GitHub repository in Vercel.
2. Connect the database, or add an environment variable named `DATABASE_URL`.
3. Deploy. Redeploy if the database was connected after the first deployment.

Never commit `.env`. It holds the database password.

## Tests

```bash
npm test
```

Uses an in-process Postgres (PGlite), so no database account is needed. Covers signed-out access, password hashing, one user trying to reach another's data, and logout.

## How it works

- **Passwords:** hashed with bcrypt (cost 12). Plain passwords are never stored.
- **Sessions:** a random token is kept in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when deployed). The database stores only its SHA-256 hash. Sessions last 7 days and logout deletes them.
- **Data scoping:** every subject and task query filters by the signed-in user's id, taken from the session. A composite foreign key stops a task being attached to another user's subject.
- **Validation:** the API checks input before saving, the database enforces constraints, and queries are parameterised.

## Decisions

- **Postgres instead of SQLite:** Vercel functions do not keep local files.
- **Database sessions instead of JWT:** logout takes effect immediately and there is no signing secret to manage.
- **bcryptjs:** pure JavaScript, so nothing to compile.

## Limitations

No limit on repeated login attempts, no password reset and no email verification. The free database sleeps when idle, so the first request can be slow.

## API

| Method | Path | Sign-in needed |
|---|---|---|
| POST | /api/register, /api/login, /api/logout | No |
| GET | /api/me | Yes |
| GET, POST | /api/subjects, /api/tasks | Yes |
| DELETE | /api/subjects/:id, /api/tasks/:id | Yes |
| PATCH | /api/tasks/:id | Yes |

## Project files

```
server.js      starts the app
schema.sql     database tables
src/           login, API routes and validation
public/        frontend
test/          automated tests
```
