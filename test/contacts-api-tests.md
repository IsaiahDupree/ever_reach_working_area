# Contacts API End-to-End Test Guide

This document walks you through verifying the backend contacts API and the underlying Supabase REST with reproducible, copy/paste-friendly commands. It also documents why each step works and how to diagnose common errors.

Applies to:
- Backend: `backend-vercel/` (Next.js App Router endpoints under `/app/api/...`)
- Supabase database: tables and policies defined under `supabase/*.sql`
- Key backend helpers: `backend-vercel/lib/auth.ts`, `backend-vercel/lib/supabase.ts`

Prereqs:
- PowerShell on Windows (these commands use `$env:` syntax)
- A valid Supabase project with the schema applied (`public.contacts` exists) and `public` exposed to REST (Dashboard → Database → API → Exposed schemas)
- RLS policies and grants applied (see supabase SQL files)

Security notes:
- Do NOT paste real keys/tokens into source files. Use shell env vars only.
- If you accidentally commit a key, rotate it in the Supabase Dashboard → Settings → API.

---

## 1) Set environment variables for the SAME project

Replace placeholders with actual values from your Supabase Dashboard → Settings → API. The anon key is the JWT that starts with `eyJ...`.

```powershell
# Supabase project (pick exactly one project and use it consistently)
$env:SUPABASE_URL = "https://<project-ref>.supabase.co"
$env:SUPABASE_ANON_KEY = "<anon-key-JWT>"  # starts with eyJ...

# Test user credentials (must exist in your Supabase Auth)
$env:TEST_EMAIL = "<email>"
$env:TEST_PASSWORD = "<password>"

# Optional: strip accidental newlines if pasting from clipboard
$env:SUPABASE_ANON_KEY = ($env:SUPABASE_ANON_KEY -replace '\r?\n','')
```

Why: The backend route `getUser()` in `backend-vercel/lib/auth.ts` verifies the Authorization token against your Supabase project using `SUPABASE_SERVICE_ROLE_KEY`. The database calls use `createRlsClientFromRequest()` in `backend-vercel/lib/supabase.ts`, which requires `SUPABASE_URL` and `SUPABASE_ANON_KEY` to be correct for the SAME project.

---

## 2) Get a user access token (AUTH JWT)

This uses the anon key to sign in and prints a user session token. Save it into `$env:ACCESS_TOKEN` for subsequent calls.

```powershell
node --input-type=module -e "import { createClient } from '@supabase/supabase-js'; const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY); const { data, error } = await sb.auth.signInWithPassword({ email: process.env.TEST_EMAIL, password: process.env.TEST_PASSWORD }); if (error) { console.error(error); process.exit(1); } console.log(data.session?.access_token);"

# Paste the printed token here (single line, no quotes if you prefer)
$env:ACCESS_TOKEN = "<eyJ... user access token>"
$env:ACCESS_TOKEN = ($env:ACCESS_TOKEN -replace '\r?\n','')
```

Why: For direct Supabase REST, you must send BOTH `apikey` (anon key) and `Authorization: Bearer <user token>`. For your backend, send ONLY `Authorization: Bearer <user token>`.

---

## 3) Sanity check: Direct Supabase REST

This confirms the PostgREST layer can see `public.contacts` for your project and that grants/RLS are set up.

```powershell
curl.exe -i "$env:SUPABASE_URL/rest/v1/contacts?select=id,display_name&limit=1" `
  -H "apikey: $env:SUPABASE_ANON_KEY" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

Expected: `HTTP/1.1 200 OK` and `[]` or rows. If you see:
- Invalid API key → The `apikey` header must be the anon key (JWT starting `eyJ...`), not a `sbp_...`/`sb_publishable_...` key.
- PGRST205 (“table not found in schema cache”) → Ensure `public` is in Exposed schemas; run:

```sql
-- Run in Supabase SQL editor for the same project
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.contacts to anon, authenticated;
select pg_notify('pgrst','reload schema');
-- optional
select pg_notify('pgrst','reload config');
```

---

## 4) Backend health: `/api/me`

Checks that the backend can validate your JWT using `SUPABASE_SERVICE_ROLE_KEY` for the same project.

```powershell
curl.exe -i "https://<your-backend-host>/api/me" `
  -H "Origin: https://ai-enhanced-personal-crm.rork.app" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

Expected: `HTTP/1.1 200 OK` with `{"userId":"<uuid>"}`.

If 401 → The token is missing/expired or the backend’s `SUPABASE_SERVICE_ROLE_KEY` points to a different project than the token’s issuer.

---

## 5) Backend contacts: GET and POST

- GET list:
```powershell
curl.exe -i "https://<your-backend-host>/api/contacts?limit=5" `
  -H "Origin: https://ai-enhanced-personal-crm.rork.app" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

- POST create:
```powershell
'{"display_name":"Test Contact","emails":["test@example.com"],"tags":["vip"]}' | Out-File -Encoding ASCII body_ok.json

curl.exe -i -X POST "https://<your-backend-host>/api/contacts" `
  -H "Origin: https://ai-enhanced-personal-crm.rork.app" `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN" `
  --data-binary "@body_ok.json"
```

Expected:
- GET → `HTTP/1.1 200 OK` with `items: []` or rows
- POST → `HTTP/1.1 201 Created` with a new contact payload
- GET (again) shows the newly created contact

If `500` with `{ hint: "Invalid API key" }` → The backend still uses a mismatched `SUPABASE_ANON_KEY`/`SUPABASE_URL`. Update backend environment variables to match the project used to obtain `$env:ACCESS_TOKEN`, then redeploy.

---

## 6) Why these steps work

- **Auth verification (`/api/me`)**: `backend-vercel/lib/auth.ts` uses `SUPABASE_SERVICE_ROLE_KEY` to call `supabase.auth.getUser(token)`. This confirms the JWT matches the backend’s configured project.
- **RLS client for database calls**: `backend-vercel/lib/supabase.ts` creates a PostgREST client with `SUPABASE_URL` and the project’s `SUPABASE_ANON_KEY`, forwarding the user’s Bearer token in headers so RLS policies apply per-user.
- **Direct REST check**: Validates PostgREST visibility and grants independent of the backend. If REST is good but backend fails, it’s almost always backend env mismatch.
- **Common errors explained**:
  - `401 Invalid API key` (from Supabase REST): Wrong `apikey` value (must be anon key JWT), or key pasted with newline/quotes.
  - `PGRST205 table not in schema cache`: `public` not exposed to REST or cache needs reload. Use `pg_notify('pgrst', 'reload schema')`.
  - `401 unauthorized` (from backend): Missing/expired `ACCESS_TOKEN` or backend env points to a different Supabase project than the token issuer.

---

## 7) Cleanup (optional)

Delete the test contact by `id` from the backend (RLS requires ownership):

```powershell
# Example: DELETE /api/contacts/:id
curl.exe -i -X DELETE "https://<your-backend-host>/api/contacts/<contact-id>" `
  -H "Origin: https://ai-enhanced-personal-crm.rork.app" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

Or delete via direct REST using the same headers:

```powershell
curl.exe -i -X DELETE "$env:SUPABASE_URL/rest/v1/contacts?id=eq.<contact-id>" `
  -H "apikey: $env:SUPABASE_ANON_KEY" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

Finally, remove temp file:
```powershell
Remove-Item body_ok.json -ErrorAction SilentlyContinue
```

---

## 8) Troubleshooting checklist

- Backend env (Vercel → Settings → Environment Variables):
  - `SUPABASE_URL` = `https://<project-ref>.supabase.co`
  - `SUPABASE_ANON_KEY` = anon key for that project
  - `SUPABASE_SERVICE_ROLE_KEY` = service role for that project
  - Redeploy after changes.
- Supabase Dashboard → Database → API → Exposed schemas includes `public`.
- Grants applied and cache refreshed (see SQL above).
- Access token is fresh and from the same project (`eyJ...` JWT).

With the above steps, you should consistently reach the same successful results you captured in your last run: `200 OK` on `/api/contacts` list and `201 Created` on POST, and `200 OK` for direct REST queries.
