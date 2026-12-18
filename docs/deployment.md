# Deployment Guide

This guide describes how the Skills Assessment API is deployed on free tiers
with no card, and the problems met along the way. It lists variable **names
only**. Never commit values, and never paste keys into chats or issues.

## Architecture

| Part         | Service                     | Notes                                        |
| ------------ | --------------------------- | -------------------------------------------- |
| API          | Railway (Trial plan)        | Deploys from the `main` branch               |
| Database     | Railway PostgreSQL          | Use the private network host                 |
| File storage | ImageKit (private files)    | Unchanged                                    |
| Email        | Brevo HTTPS API (free plan) | Railway free plans block SMTP                |
| Frontend     | Vercel                      | Its address must be listed in `CORS_ORIGINS` |

The Railway Trial gives a one-time credit that expires after 30 days. Check the
current terms at https://docs.railway.com/pricing/free-trial. When it ends the
service stops, so plan a new host or a paid plan for anything long-term.

## 1. Deploy the API

1. In Railway, create a project from the GitHub repository, branch `main`.
2. Add a **PostgreSQL** database to the same project.
3. On the API service, set **Custom Start Command** (Settings, Deploy) to:
   `npm run db:migrate && npm start`
   Migrations that already ran are skipped on later restarts.
4. Under Settings, Networking, choose **Generate Domain**. Give the frontend
   team `https://<your-domain>.up.railway.app`. API paths start with `/api/v1`.
5. Add the variables below, then deploy. Variables only apply after a deploy.

## 2. Variables

The app refuses to start in production if a required value is missing or
empty. An empty value overrides a default, so delete any variable you are not
filling in.

| Variable                                                               | Value                                                                                |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `NODE_ENV`                                                             | `production`                                                                         |
| `TRUST_PROXY_HOPS`                                                     | `1` (Railway sits in front of the app)                                               |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`              | From the Railway Postgres service. `DB_PASSWORD` needs 12 or more characters.        |
| `DB_SSL`                                                               | `false` on the private network. The public host may fail certificate verification.   |
| `JWT_SECRET`, `OTP_SECRET`                                             | Two different random strings of 64 or more characters                                |
| `JWT_EXPIRES_IN`                                                       | `15m` (or delete it)                                                                 |
| `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT` | From the ImageKit dashboard, Developer options. The endpoint starts with `https://`. |
| `IMAGEKIT_FOLDER`                                                      | `/skills-assessment` (or delete it)                                                  |
| `CORS_ORIGINS`                                                         | Frontend origins, comma-separated, no spaces, no trailing slash                      |
| `BREVO_API_KEY`                                                        | See section 3                                                                        |
| `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`                                    | The verified Brevo sender address, and its display name                              |

Generate a secret with:
`node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`

## 3. Email

Railway's free plans block outbound SMTP, so the app sends through Brevo's
HTTPS API whenever `BREVO_API_KEY` is set. Without it the app uses SMTP as
before, which works on hosts that allow it.

1. Create a free Brevo account (300 emails a day, no card).
2. Add and verify a sender address (Senders section). Brevo requires this
   before it will send.
3. Create an API key (SMTP and API section) and set `BREVO_API_KEY`.
4. Set `SMTP_FROM_EMAIL` to the verified sender. With the API key set, the
   other `SMTP_*` variables are not needed.

Messages from a free mail address such as Gmail may land in spam. A sender on
a domain you control gives better delivery.

## 4. First admin and verified accounts

`scripts/create-privileged-user.js` creates admin and assessor accounts, but it
also sends a verification code by email. Once email works, use it as normal.
Until then, an account can be verified and promoted directly in the Railway
Postgres query runner:

```sql
UPDATE users SET email_verified_at = now() WHERE email = 'person@example.com';
UPDATE users SET role = 'admin' WHERE email = 'person@example.com';
```

Only promote accounts that should be administrators.

## 5. Smoke tests

- `GET /health/live` returns success. Use this for health checks.
- `GET /health/ready` checks the database and ImageKit.
- Open `/api/docs` for Swagger, then register, verify and log in.
- Import `docs/postman` into Postman and set the base URL to the Railway domain.

## 6. Problems met and how they were solved

| Symptom                                                       | Cause                                                              | Fix                                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Crash loop: `ImageKit credentials are required in production` | Variables existed but were empty (pasted from `.env.example`)      | Fill in the values, or delete the empty variables                    |
| Startup log shows `environment: "development"`                | `NODE_ENV` was not set                                             | Set `NODE_ENV=production`                                            |
| Browser: preflight blocked, no `Access-Control-Allow-Origin`  | Frontend origin missing from `CORS_ORIGINS`                        | Add the exact origin and redeploy                                    |
| Register returns 500 (`errorCode` `42P01` in the log)         | Tables did not exist, migrations never ran                         | Start command `npm run db:migrate && npm start`                      |
| Log: `ETIMEDOUT` on email delivery; no verification email     | Free plan blocks outbound SMTP                                     | Send through the Brevo HTTPS API                                     |
| Login returns 403                                             | Account not verified (`EMAIL_NOT_VERIFIED`)                        | Verify by email code, or by SQL in section 4                         |
| 429 or "too many attempts"                                    | Rate limits, plus all users sharing one IP while proxy trust was 0 | `TRUST_PROXY_HOPS=1`. A redeploy also clears the in-memory counters. |

## 7. Rate limits (per IP, every 15 minutes)

| Endpoint            | Limit                                      |
| ------------------- | ------------------------------------------ |
| Login               | 5 failed attempts (successes do not count) |
| Registration        | 5                                          |
| Email verification  | 10                                         |
| Resend verification | 3                                          |
| Forgot password     | 3                                          |

Counters are held in memory, so a restart resets them.

## 8. Security reminders

- Keep `.env` out of Git. Set every secret in Railway's Variables tab.
- Rotate any key that was shared in a chat, screenshot or document.
- Swagger is public at `/api/docs`. Review whether to restrict it before a
  real launch.
