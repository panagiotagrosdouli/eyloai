# Staging setup

Goal: check login, saving and account isolation against a real database, without touching production.

## 1. Create the project
1. Open https://supabase.com/dashboard and choose **New project**. Name it `eylo-staging`.
2. Set a database password and keep it private.
3. The **project ref** is the 20-letter code in the project address: `supabase.com/dashboard/project/<ref>`.

## 2. Create two test accounts
**Authentication → Users → Add user → Create new user**, with **Auto Confirm User** on. Create two, with made-up
addresses you control and passwords used nowhere else.

## 3. Copy two values
- **Project Settings → API Keys**: the publishable (or `anon`) key. Never the secret or `service_role` key.
- **Connect → Session pooler**: the connection string. Replace `[YOUR-PASSWORD]` with the database password
  (percent-encode characters such as `@`, `#` or `/`).

## 4. Add GitHub secrets
In the repository: **Settings → Secrets and variables → Actions → New repository secret**.

| Secret | Value |
|---|---|
| `EYLO_STAGING_SUPABASE_REF` | project ref |
| `EYLO_STAGING_SUPABASE_ANON_KEY` | publishable key |
| `EYLO_STAGING_DB_URL` | session pooler connection string |
| `EYLO_STAGING_TEST_OWNER_EMAIL` / `_PASSWORD` | first test account |
| `EYLO_STAGING_TEST_OUTSIDER_EMAIL` / `_PASSWORD` | second test account |

Do not paste any of these into chat, issues or code.

## 5. Run
**Actions → Staging acceptance → Run workflow**. Type the project ref, tick both boxes and run.
The button appears only after this workflow is on `main`.

## What a pass means
The listed tables are visible to a signed-in user, a second account cannot read or change the first account's
project, and concurrent saves do not overwrite each other. It does not cover file storage, AI, search providers,
email or billing.
