# Persistence and database

Twiggy Genie supports PostgreSQL-backed authentication and commerce persistence when `DATABASE_URL` is configured.

## Tables

The migration creates these tables:

- `commerce_snapshots`: versioned per-user commerce state, including profile, address, cart, orders, previews and conversation state.
- `auth_users`: registered email addresses and password salt/hash data.
- `auth_sessions`: hashed session tokens and expiry timestamps. Raw bearer tokens are returned to clients, not stored in this table.

Authentication sessions expire after 12 hours. Passwords are processed using Node.js scrypt. The application retains an in-memory fallback when no database URL is configured; that fallback is not durable across process restarts.

## Setup

Set `DATABASE_URL` in the current terminal using the connection string supplied by your PostgreSQL provider. Do not commit it or paste it into chat.

Run the migration:

    node scripts/migrate-commerce.mjs

The migration creates the required tables if they do not exist.

## Verification evidence

The following checks have been reported successful locally:

- Neon migration completed.
- Database table check found `auth_sessions`, `auth_users` and `commerce_snapshots`.
- Authentication integration checks passed for registration, login, session persistence across auth-store instances, logout revocation and evaluation-token persistence.
- Commerce snapshot persistence was checked using a fresh database connection.
- The full application test suite passed with `DATABASE_URL` configured.

These checks do not establish that the deployed Vercel runtime has the correct environment variables or that the complete hosted application survives a deployment/restart. Hosted verification is still required.

Run the local storage tests with:

    node --test storage/commerce-store.test.js

Those adapter tests use a test double; they are not a substitute for live database checks.
