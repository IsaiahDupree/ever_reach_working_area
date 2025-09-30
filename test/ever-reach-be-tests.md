# Ever Reach Backend API Test Guide (Production Host)

Base URL: https://ever-reach-be.vercel.app

This guide provides end-to-end tests against the deployed backend. It reuses patterns from `test/contacts-api-tests.md` and `test/contacts-api-crud-tests.md` and adds coverage for Interactions, Recommendations, Uploads, Files Commit, and CORS/rate‑limits.

Important
- Use PowerShell on Windows (commands below assume that).
- Do not paste secrets into files. Use environment variables in your shell.
- Authenticated routes require a Supabase access token from the SAME Supabase project configured for the deployment.

---

## 1) Prerequisites

- Set the base URL and headers

```powershell
$BASE = "https://ever-reach-be.vercel.app"
$ORIGIN = "https://ai-enhanced-personal-crm.rork.app"  # allowed in CORS allowlist
```

- Get an access token for the SAME Supabase project as the deployment:
  - If you already followed `test/contacts-api-tests.md`, reuse `$env:ACCESS_TOKEN` from there (ensure the project matches the deployment).
  - Otherwise, obtain a token via supabase-js signInWithPassword for that project, or sign in through the app and capture the session token. Store it in your shell:

```powershell
$env:ACCESS_TOKEN = "<paste-user-access-token>"
```

- Common headers (include Origin for CORS echo):

```powershell
$headers = @{ 
  Authorization = "Bearer $env:ACCESS_TOKEN"
  Origin = $ORIGIN
  "Content-Type" = "application/json"
}
```

---

## 2) Quick smoke tests (no auth)

- Health
```powershell
curl.exe -i "$BASE/api/health" -H "Origin: $ORIGIN"
```
Expected: 200 with JSON `{"status":"ok",...}` and CORS headers.

- Version
```powershell
curl.exe -i "$BASE/api/version" -H "Origin: $ORIGIN"
```
Expected: 200 with JSON `{ version, uptime, ... }` or similar metadata.

---

## 3) Auth check

- Who am I
```powershell
curl.exe -i "$BASE/api/me" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN" `
  -H "Origin: $ORIGIN"
```
Expected: 200 with `{ userId: "..." }`. If 401, your token is missing/expired or from a different Supabase project than the deployment.

---

## 4) Contacts

4.1 Create a contact
```powershell
$contact = @{ display_name = "API Test User"; emails = @("api.test@example.com"); tags = @("e2e") } | ConvertTo-Json
$resp = Invoke-RestMethod -Method Post -Uri "$BASE/api/contacts" -Headers $headers -Body $contact
$env:CONTACT_ID = $resp.contact.id
"Created CONTACT_ID=$env:CONTACT_ID"
```
Expected: 201 with `{ contact: { id, ... } }`.

4.2 List contacts
```powershell
curl.exe -i "$BASE/api/contacts?limit=10" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN"
```
Expected: 200 with a list and optional `nextCursor`.

4.3 Get by id
```powershell
curl.exe -i "$BASE/api/contacts/$env:CONTACT_ID" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN"
```
Expected: 200 with `contact`.

4.4 Update contact
```powershell
$patch = @{ notes = "VIP lead"; tags = @("e2e","vip") } | ConvertTo-Json
curl.exe -i -X PATCH "$BASE/api/contacts/$env:CONTACT_ID" `
  -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN" -H "Content-Type: application/json" `
  --data-binary "$patch"
```
Expected: 200 with updated fields.

4.5 Search contacts
```powershell
curl.exe -i "$BASE/api/contacts/search?q=api+test" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN"
```
Expected: 200 with results that match query.

4.6 Delete contact (optional cleanup)
```powershell
curl.exe -i -X DELETE "$BASE/api/contacts/$env:CONTACT_ID" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN"
```
Expected: 200 with `{ deleted: true }`.

---

## 5) Interactions

Requires a contact id. If you deleted the contact, create a new one first (step 4.1).

5.1 Create interaction
```powershell
$interaction = @{ contact_id = "$env:CONTACT_ID"; kind = "note"; content = "Followup call notes" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$BASE/api/interactions" -Headers $headers -Body $interaction
```
Expected: 201 with `{ interaction: { id, contact_id, kind, created_at } }`.

5.2 List interactions by contact (pagination supported)
```powershell
curl.exe -i "$BASE/api/interactions?contact_id=$env:CONTACT_ID&limit=5" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN"
```
Expected: 200 with `{ items: [...], limit, nextCursor }`.

5.3 Next page (if `nextCursor` present)
```powershell
$NEXT = "<paste-nextCursor>"
curl.exe -i "$BASE/api/interactions?contact_id=$env:CONTACT_ID&limit=5&cursor=$NEXT" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN"
```
Expected: subsequent page of results.

---

## 6) Recommendations

6.1 Seed a pending task (optional)
```powershell
curl.exe -i -X POST "$env:SUPABASE_URL/rest/v1/tasks" `
  -H "apikey: $env:SUPABASE_ANON_KEY" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Content-Type: application/json" `
  --data-binary "{\"title\":\"Reach out to Alex\",\"description\":\"Check-in\"}"
```

6.2 Get daily recommendations
```powershell
curl.exe -i "$BASE/api/recommendations/daily" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN"
```
Expected: 200 with `{ recommendations: [...] }` (based on pending tasks).

6.3 Cron task endpoint (no auth)
```powershell
curl.exe -i "$BASE/api/cron/daily-recs" -H "Origin: $ORIGIN"
```
Expected: 200 with `{ ran: true, task: 'daily-recs', ts: ... }`.

---

## 7) Messages craft (rate‑limited)

```powershell
$craft = @{ tone = "friendly"; purpose = "Check in"; context = "Long time no chat" } | ConvertTo-Json
curl.exe -i -X POST "$BASE/api/messages/craft" -H "Content-Type: application/json" -H "Origin: $ORIGIN" --data-binary "$craft"
```
Expected: 200 with `{ message: "..." }` when `OPENAI_API_KEY` is configured. If unset, expect 500 error: `Missing OPENAI_API_KEY`.

---

## 8) Uploads and Files Commit

8.1 Sign upload
```powershell
$path = "attachments/$((New-Guid).Guid)/test.txt"
$sign = @{ path = $path; contentType = "text/plain" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$BASE/api/uploads/sign" -Headers $headers -Body $sign
```
Expected: 200 with `{ url: <signedUploadUrl>, path, contentType }`.

8.2 (Optional) PUT to the signed URL with file content and correct Content-Type.

8.3 Commit file metadata to attachments
```powershell
$commit = @{ path = $path; mime_type = "text/plain"; size_bytes = 12; contact_id = "$env:CONTACT_ID" } | ConvertTo-Json
curl.exe -i -X POST "$BASE/api/files/commit" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN" -H "Content-Type: application/json" --data-binary "$commit"
```
Expected: 201 with `{ attachment: { id, file_path, created_at } }`.

Note: The uploads route uses `SUPABASE_STORAGE_BUCKET` (default `media-assets`). Ensure the bucket exists and Storage policies allow your user (see `supabase/05_storage.sql`).

---

## 9) Webhooks: Stripe

- Endpoint: `POST $BASE/api/webhooks/stripe`
- Requires a valid Stripe signature header and secret. Use Stripe CLI to forward events; otherwise this will return a 400/401.
- Example (with Stripe CLI):
  - `stripe listen --forward-to "$BASE/api/webhooks/stripe"`

---

## 10) CORS checks

- All requests should include `Origin: $ORIGIN`.
- Expected response headers include `Access-Control-Allow-Origin: $ORIGIN` and `Vary: Origin` (see `backend-vercel/lib/cors.ts`).

---

## 11) Rate limiting

- `POST /api/messages/craft` and `POST/GET /api/interactions` are rate‑limited in-memory.
- To observe 429, fire >60 requests/minute:
```powershell
for ($i=0; $i -lt 65; $i++) {
  curl.exe -s -o NUL -w "%{http_code}\n" -X POST "$BASE/api/interactions" `
    -H "Authorization: Bearer $env:ACCESS_TOKEN" `
    -H "Origin: $ORIGIN" `
    -H "Content-Type: application/json" `
    --data-binary "{`"contact_id`":`"$env:CONTACT_ID`",`"kind`":`"note`"}"
}
```
Expected: Many 201s followed by 429 responses with `Retry-After`.

---

## 12) Troubleshooting

- 401 Unauthorized
  - Token missing/expired, or token is from a different Supabase project than the deployment uses.
- 429 Rate limited
  - Slow down; wait `Retry-After` seconds.
- 500 db_* errors
  - Ensure the DB schema (interactions, tasks, attachments) and policies are applied. Run:
    - `select pg_notify('pgrst','reload schema');`
    - `select pg_notify('pgrst','reload config');`
- Upload signing fails
  - Ensure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET` are set for the deployment, and the bucket exists with proper policies.
- OPENAI errors
  - Ensure `OPENAI_API_KEY` and `OPENAI_MODEL` (optional) are configured in the deployment.

---

## 13) Cleanup

- Delete any test contacts:
```powershell
curl.exe -i -X DELETE "$BASE/api/contacts/$env:CONTACT_ID" -H "Authorization: Bearer $env:ACCESS_TOKEN" -H "Origin: $ORIGIN"
```
- Optionally delete test files from your Storage bucket.
