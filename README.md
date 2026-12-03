# Study Tracker (with login)

Students sign up, sign in and manage their own subjects and tasks. No user can see or change another user's data.

**Live app:** ADD-YOUR-VERCEL-URL-HERE

**Stack:** HTML/CSS/JavaScript, Node.js + Express, PostgreSQL (Neon), hosted on Vercel.

## Setup

### 1. Create the database (Neon, free plan)

1. Sign up at https://neon.com and create a project.
2. Open **SQL Editor**, paste all of `schema.sql` and run it.
3. Click **Connect** and copy the connection string.

### 2. Run locally

Needs Node.js 22.13 or newer.

```bash
npm install
cp .env.example .env     # Windows: copy .env.example .env
```

Paste the connection string into `.env` after `DATABASE_URL=`, then:

```bash
npm start
```

Open http://localhost:3000.

### 3. Deploy (Vercel, free Hobby plan)

1. Push this project to a GitHub repository.
2. At https://vercel.com choose **Add New > Project** and import the repository.
3. Add an environment variable named `DATABASE_URL` with the connection string.
4. Click **Deploy**.

Never commit `.env`. It holds the database password.

## Tests

```bash
npm test
```

Runs against an in-process Postgres (PGlite), so it needs no database account. It covers signed-out access, password hashing, one user trying to reach another's data, and logout.

## How it works

**Passwords** are hashed with bcrypt (cost 12). The plain password is never stored.

**Sessions:** sign-in creates a random token. The browser keeps it in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when deployed), and the database stores only its SHA-256 hash. Sessions last 7 days and logout deletes them.

**Data scoping:** every subject and task query filters by the signed-in user's id, taken from the session and never from the request. A composite foreign key also stops a task being attached to another user's subject.

**Validation:** the API checks input before saving it, and the database enforces constraints. Queries are parameterised.

## Decisions

- **Postgres instead of SQLite:** Vercel functions do not keep local files, so a SQLite file would not persist.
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
