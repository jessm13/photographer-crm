# Studio setup notes (The Jessica Martin)

How this fork runs. No passwords or connection strings belong in this file.

## Hosting
- **Database and logins:** Neon (Postgres + Neon Auth), production branch.
  The tables come from the files in `drizzle/` (run in order).
- **Website:** Cloudflare Workers, Worker name `photographer-crm`, built from the
  `questionnaire-reminders` branch.
  - Build variable: `CF_WORKER_NAME=photographer-crm` (the app's Cloudflare config
    otherwise expects `simple-crm`).
  - Runtime secrets: `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`
    (32+ characters), `CRON_SECRET`, `APP_URL`.
  - After adding or changing secrets in the dashboard, deploy that version, or the
    live site keeps the old settings.
- The site's address must be listed in Neon Auth's trusted domains.

## First login
The studio's packages, the five session types and the 8.25% sales tax are created when
the first account signs up, by whichever version of the code is live. Sign up only after
the `questionnaire-reminders` build is live.

## Still to set up
- Email sending (Resend) so questionnaire reminders actually go out.
- A daily run of `POST /api/cron/daily` with `Authorization: Bearer <CRON_SECRET>`.
