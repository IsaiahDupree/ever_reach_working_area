# Contacts API CRUD-by-ID Test Guide

This document extends `test/contacts-api-tests.md` and verifies GET/PATCH/DELETE for a single contact via the backend, plus a direct Supabase REST check. It explains what to run, expected results, and why it works.

Applies to:
- Backend endpoints under `backend-vercel/app/api/contacts/[id]/route.ts`
- Helpers: `backend-vercel/lib/auth.ts`, `backend-vercel/lib/supabase.ts`

Prereqs:
- Complete the setup in `test/contacts-api-tests.md` first:
  - `$env:SUPABASE_URL`, `$env:SUPABASE_ANON_KEY`, `$env:TEST_EMAIL`, `$env:TEST_PASSWORD`
  - Obtain `$env:ACCESS_TOKEN` for the SAME Supabase project
- Backend deployment configured with matching Supabase env vars and redeployed

Security:
- Do not paste real keys/tokens into files. Use env vars only. Rotate exposed keys if committed.

---

## 1) Create a contact (backend) and capture its ID

Using PowerShell’s `Invoke-RestMethod` simplifies JSON parsing:

```powershell
$headers = @{ 
  Authorization = "Bearer $env:ACCESS_TOKEN" 
  Origin = "https://ai-enhanced-personal-crm.rork.app" 
}
$body = @{ 
  display_name = "CRUD Test"
  emails = @("crud@example.com")
  tags = @("e2e","crud")
} | ConvertTo-Json

$resp = Invoke-RestMethod -Method Post `
  -Uri "https://<your-backend-host>/api/contacts" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body $body

$env:CONTACT_ID = $resp.contact.id
"Created contact id: $env:CONTACT_ID"
```

Expected: HTTP 201 with JSON `{ contact: { id, display_name, created_at } }` and `$env:CONTACT_ID` set.

Why: `POST /api/contacts` uses `getUser()` to validate your token and `createRlsClientFromRequest()` to insert into `public.contacts` with RLS assigning `user_id` (see trigger in `supabase/03_functions.sql`).

---

## 2) GET the contact by ID (backend)

```powershell
curl.exe -i "https://<your-backend-host>/api/contacts/$env:CONTACT_ID" `
  -H "Origin: https://ai-enhanced-personal-crm.rork.app" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

Expected: HTTP 200 with `{ contact: { id, display_name, emails, ... } }`.

If 404: Either the ID is wrong, or RLS blocked access because the record belongs to a different user.

---

## 3) PATCH the contact (backend)

Update a couple of fields:

```powershell
$patch = @{ 
  display_name = "CRUD Test Updated"
  tags = @("e2e","updated")
} | ConvertTo-Json

curl.exe -i -X PATCH "https://<your-backend-host>/api/contacts/$env:CONTACT_ID" `
  -H "Origin: https://ai-enhanced-personal-crm.rork.app" `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN" `
  --data-binary "$patch"
```

Expected: HTTP 200 with `{ contact: { id, display_name: "CRUD Test Updated", updated_at } }`.

If 422: Payload failed validation in `backend-vercel/lib/validation.ts`.
If 500 with `db_update_failed`: Check RLS grants and that the row belongs to your user.

---

## 4) DELETE the contact (backend)

```powershell
curl.exe -i -X DELETE "https://<your-backend-host>/api/contacts/$env:CONTACT_ID" `
  -H "Origin: https://ai-enhanced-personal-crm.rork.app" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

Expected: HTTP 200 with `{ deleted: true, id: "..." }`.

Follow-up GET should now be 404:

```powershell
curl.exe -i "https://<your-backend-host>/api/contacts/$env:CONTACT_ID" `
  -H "Origin: https://ai-enhanced-personal-crm.rork.app" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

---

## 5) Direct Supabase REST verification (optional)

Confirm the same record is visible/updated via PostgREST (when it exists). Replace `<id>` with `$env:CONTACT_ID` before deletion, or use a different id.

```powershell
# SELECT by id
curl.exe -i "$env:SUPABASE_URL/rest/v1/contacts?id=eq.<id>&select=id,display_name,tags,created_at,updated_at" `
  -H "apikey: $env:SUPABASE_ANON_KEY" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN"
```

Expected: HTTP 200 with a single-row array when record exists, or `[]` after deletion.

---

## 6) Why this works

- **Auth** (`backend-vercel/lib/auth.ts`): `/api/contacts/*` requires a valid JWT. The server checks your token using `SUPABASE_SERVICE_ROLE_KEY` for the configured project.
- **RLS** (`backend-vercel/lib/supabase.ts`): Database calls use the anon key and forward your Bearer token so RLS applies per-user.
- **Policies & triggers** (`supabase/02_rls.sql`, `supabase/03_functions.sql`): Ensure only the owner (matching `auth.uid()`) can read/update/delete; insert assigns `user_id` if null.

---

## 7) Common errors & fixes

- **401 unauthorized (backend)**: Missing/expired access token, or backend env points to a different Supabase project than the token issuer.
- **Invalid API key (backend error details)**: Backend still using mismatched `SUPABASE_ANON_KEY`/`SUPABASE_URL`. Update Vercel env vars and redeploy.
- **PGRST205 (REST)**: Expose `public` schema in Dashboard → Database → API, grant table privileges, then run `select pg_notify('pgrst','reload schema');`.

---

## 8) Cleanup

If you created test contacts, delete them via backend (preferred, honors RLS) or direct REST. No secrets were written to disk beyond your shell session.
