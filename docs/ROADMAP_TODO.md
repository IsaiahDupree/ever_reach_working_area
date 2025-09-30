# EverReach – Post-Connection Roadmap Status

As of 2025-09-28 14:00 (EDT)

Legend:

- [x] Completed
- [ ] Pending
- [~] Partial/In progress

---

## Milestone G — Persona Notes, Templates, Compose & Voice (New)

- [x] Database & RLS (migration file created; apply pending)
  - Migration `10_voice_compose.sql` to add:
    - `persona_notes(id, org_id, user_id, type 'text'|'voice', title, body_text, file_url, duration_sec, transcript, tags text[], created_at, updated_at)`
    - `templates(id, org_id, user_id, channel 'email'|'sms'|'dm', name, description, subject_tmpl, body_tmpl, closing_tmpl, variables jsonb, is_default boolean, visibility 'private'|'team'|'org', created_at, updated_at)`
    - `compose_settings(user_id pk, enabled, default_channel, auto_use_persona_notes, default_template_id, tone, max_length, guardrails jsonb, updated_at)`
    - `messages.composer_context jsonb`
  - RLS policies per-user: `persona_notes.user_id = auth.uid()`, `templates.user_id = auth.uid()`, `compose_settings.user_id = auth.uid()`
- [x] Schemas (Zod) — in `backend-vercel/lib/validation.ts`
  - Persona note create/update; template create/update; compose settings (GET/PATCH); compose request and result; messages.prepare/send
- [x] Endpoints (all under `/api/v1`)
  - Persona Notes: `GET /me/persona-notes`, `POST /me/persona-notes`, `GET /me/persona-notes/:id`, `PATCH /me/persona-notes/:id`, `DELETE /me/persona-notes/:id`, `POST /me/persona-notes/:id/transcribe`
  - Templates: `GET /templates`, `POST /templates`, `GET /templates/:id`, `PATCH /templates/:id`, `DELETE /templates/:id`
  - Compose Settings: `GET /me/compose-settings`, `PATCH /me/compose-settings`
  - Compose Orchestrator: `POST /compose` (uses persona notes + contact context + template + variables; returns drafts, sources, alternatives, safety)
  - Messages Provenance: `POST /messages/prepare`, `POST /messages/send` (provider-gated)
- [ ] Transcription integration
  - `POST /me/persona-notes/:id/transcribe` calls provider (OpenAI Whisper / Deepgram / AssemblyAI) if `profiles.analytics_opt_in` and env allow
  - Env flags: `TRANSCRIBE_PROVIDER`, `DEEPGRAM_API_KEY` (if chosen), or reuse `OPENAI_API_KEY`
- [~] Guardrails
  - Length by channel; redact secrets; no invented facts; configurable `compose_settings.guardrails`
- [ ] Acceptance
  - Persona notes: create/list/get/update/delete; transcript produced for voice notes
  - Compose: returns draft ≤ 1.5s p95 on small datasets; sources include persona_note_ids and template_id
  - Prepare: persists frozen draft with `composer_context`; Send: records provider status (stub ok for Starter)

### Endpoint Summary (for quick reference)

- Persona Notes: `/api/v1/me/persona-notes[/:id]`, `/api/v1/me/persona-notes/:id/transcribe`
- Templates: `/api/v1/templates[/:id]`
- Compose Settings: `/api/v1/me/compose-settings`
- Compose: `/api/v1/compose`
- Messages: `/api/v1/messages/prepare`, `/api/v1/messages/send`

---

## Milestone A — Foundation Hardening (Day 0–1)

- [x] A1. Health & Version endpoints
  - GET `/api/health` (Edge) — `backend-vercel/app/api/health/route.ts`
  - GET `/api/version` (Edge) — `backend-vercel/app/api/version/route.ts`
- [ ] A1. Domains & Environments
  - Add Production domain `api.everreach.app` (Vercel) and make Primary
  - Add Staging `stg-api.everreach.app`
  - Set `NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL` for respective envs
- [~] A2. CORS & OPTIONS standardization
  - `lib/cors.ts` present — `backend-vercel/lib/cors.ts`
  - OPTIONS handlers present across routes; continue verifying all
  - Production origin lock pending: set `CORS_ORIGINS` to include `https://app.everreach.app` and Expo preview origins as needed (currently includes `https://ai-enhanced-personal-crm.rork.app` by default)
- [x] A3. Auth wiring (server)
  - `getUser()` via Supabase Service Role — `backend-vercel/lib/auth.ts`
  - GET `/api/me` — `backend-vercel/app/api/me/route.ts`
  - Note: Provider enablement/redirects handled in Supabase & client (out-of-repo)
- [x] A4. Database & RLS (per-user tenancy)
  - Core tables — `supabase/01_schema.sql`
  - RLS policies — `supabase/02_rls.sql`
  - Indexes — `supabase/04_indexes.sql`
- [~] A5. Input validation & error envelope
  - Zod schemas — `backend-vercel/lib/validation.ts`
  - Error shape: mixed. Some routes use `{ error: { code,message } }`, others `{ error: string }`. Standardization pending.
- [~] A6. Rate limiting
  - In-memory limiter — `backend-vercel/lib/rateLimit.ts`
  - Applied on `contacts`, `interactions`, `recommendations/daily` (per-user); custom limiter on `/api/messages/craft`
  - Apply to `/v1/search` and any other heavy endpoints — pending

## Milestone B — Core Product Flows (Week 1)

- [x] B1. Contacts CRUD + search
  - GET/POST `/api/contacts` — `backend-vercel/app/api/contacts/route.ts`
  - GET/PATCH/DELETE `/api/contacts/[id]` — `backend-vercel/app/api/contacts/[id]/route.ts`
  - GET `/api/contacts/search` — `backend-vercel/app/api/contacts/search/route.ts`
  - Trigram + FTS indexes — `supabase/04_indexes.sql`
- [x] B2. Interactions Log
  - GET/POST `/api/interactions` — `backend-vercel/app/api/interactions/route.ts`
- [~] B3. Daily Recommendations ("Remember")
  - GET `/api/recommendations/daily` — `backend-vercel/app/api/recommendations/daily/route.ts`
  - Vercel Cron stub GET `/api/cron/daily-recs` — `backend-vercel/app/api/cron/daily-recs/route.ts`
  - Generation logic and caching TBD; scheduling in Vercel Cron pending
- [x] B4. Message Craft (AI)
  - POST `/api/messages/craft` — `backend-vercel/app/api/messages/craft/route.ts`
  - Guardrails: Zod, rate limit, OPENAI key gating
- [x] B5. Uploads (Avatars, Screenshots)
  - POST `/api/uploads/sign` — `backend-vercel/app/api/uploads/sign/route.ts`
  - POST `/api/files/commit` — `backend-vercel/app/api/files/commit/route.ts`

## Milestone C — Observability & Polish (Week 1)

- [ ] C1. Telemetry
  - Sentry server SDK (@sentry/nextjs), Expo SDK
  - Request logging middleware; PostHog events for key flows
- [~] C2. Error UX & Resilience
  - Server returns reasonable errors + 429 with Retry-After; unify envelope project-wide pending
  - Client offline/401 flows are app-side (out-of-repo)
- [ ] C3. QA Harness & E2E
  - Dev-only `/e2e/setup` seeding — pending
  - Detox/Playwright + GitHub Actions CI — pending (no `.github/workflows` folder yet)

## Milestone D — Ship-Ready & Portability (Week 2)

- [~] D1. Payments (Starter)
  - POST `/api/billing/checkout` — `backend-vercel/app/api/billing/checkout/route.ts`
  - POST `/api/webhooks/stripe` — `backend-vercel/app/api/webhooks/stripe/route.ts`
  - POST `/api/billing/portal` — `backend-vercel/app/api/billing/portal/route.ts`
  - DB fields — `supabase/06_billing.sql`
  - Pending: envs + webhook in Stripe Dashboard; confirm Price ID; re-deploy
- [ ] D2. Realtime (Optional Now)
  - Not implemented (Supabase Realtime/Ably/Pusher later)
- [ ] D3. CI/CD & OTA
  - GitHub Actions build/test/deploy to Vercel — pending
  - EAS profiles/environment separation — client-side follow-up
- [ ] D4. VPS-Readiness
  - Docs + docker-compose + Express/Hono adapters — pending

---

## Additional v1 API Surface (Starter)

These are implemented beyond the baseline roadmap to provide a consistent `/v1` surface:

- [x] GET `/api/v1/me` — `backend-vercel/app/api/v1/me/route.ts`
- [x] Contacts
  - GET/POST `/api/v1/contacts` — `backend-vercel/app/api/v1/contacts/route.ts`
  - GET/PATCH/DELETE `/api/v1/contacts/[id]` — `backend-vercel/app/api/v1/contacts/[id]/route.ts`
  - POST `/api/v1/contacts/[id]/tags` — `backend-vercel/app/api/v1/contacts/[id]/tags/route.ts`
  - GET/POST `/api/v1/contacts/[id]/notes` — `backend-vercel/app/api/v1/contacts/[id]/notes/route.ts`
  - GET `/api/v1/contacts/[id]/messages` — `backend-vercel/app/api/v1/contacts/[id]/messages/route.ts`
  - POST `/api/v1/contacts/[id]/files` — `backend-vercel/app/api/v1/contacts/[id]/files/route.ts`
  - POST `/api/v1/contacts/[id]/warmth/recompute` — `backend-vercel/app/api/v1/contacts/[id]/warmth/recompute/route.ts`
- [x] Interactions
  - GET/POST `/api/v1/interactions` — `backend-vercel/app/api/v1/interactions/route.ts`
  - GET/PATCH `/api/v1/interactions/[id]` — `backend-vercel/app/api/v1/interactions/[id]/route.ts`
  - POST `/api/v1/interactions/[id]/files` — `backend-vercel/app/api/v1/interactions/[id]/files/route.ts`
- [x] Messages
  - POST `/api/v1/messages` — `backend-vercel/app/api/v1/messages/route.ts`
  - GET `/api/v1/messages/[id]` — `backend-vercel/app/api/v1/messages/[id]/route.ts`
- [x] Files
  - POST `/api/v1/files` (presign) — `backend-vercel/app/api/v1/files/route.ts`
- [x] Search
  - POST `/api/v1/search` — `backend-vercel/app/api/v1/search/route.ts` (add rate limit)

---

## Database & Migrations Checklist

- [x] 01_schema.sql — base tables
- [x] 02_rls.sql — RLS policies
- [x] 04_indexes.sql — performance & search
- [x] 05_storage.sql — storage setup (review bucket name before first use)
- [ ] 06_billing.sql — apply in Supabase
- [ ] 07_warmth.sql — apply in Supabase
// Planned
- [ ] 08_prompts.sql — telemetry tables for first prompts & trending cache
- [ ] 09_paywall.sql — paywall_insights_cache rollup table
- [ ] 10_voice_compose.sql — apply in Supabase (file created)
// New
- [ ] 11_template_analytics.sql — starter-lite template stats
- [ ] 12_contacts_dedupe.sql — primary_email + unique index + helpers
- [ ] 13_audit_logs.sql — audit logs table + RLS
- [ ] 14_jobs.sql — background jobs table + RLS
- [ ] 15_merge_contacts.sql — merge function + grants

---

## Environment Variables (Vercel)

- Supabase
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
  - `SUPABASE_STORAGE_BUCKET` (if not default)
- Stripe
  - `STRIPE_SECRET_KEY`
  - `STRIPE_PUBLISHABLE_KEY` (optional)
  - `STRIPE_WEBHOOK_SECRET`
  - `STRIPE_PRICE_PRO_MONTHLY` (must be a `price_...` ID)
  - `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL`, `STRIPE_PORTAL_RETURN_URL`
- OpenAI
  - `OPENAI_API_KEY`
  - `OPENAI_MODEL` (optional)
- CORS / Domains
  - `CORS_ORIGINS` (comma-separated; include `https://app.everreach.app`, staging domain, and Expo preview origin as needed)
  - `ALLOW_EXP_DIRECT=true` for Expo dev convenience (optional)

---

## Next Actions (Operational)

- [ ] Apply Supabase migrations `06_billing.sql` and `07_warmth.sql`
- [ ] Apply Supabase migration `10_voice_compose.sql`
- [ ] Apply Supabase migrations `11_template_analytics.sql`, `12_contacts_dedupe.sql`, `13_audit_logs.sql`, `14_jobs.sql`, `15_merge_contacts.sql`
- [ ] Configure Vercel env vars (Stripe, Supabase, CORS origins, OpenAI)
- [ ] Add Production domain `api.everreach.app` and Staging `stg-api.everreach.app`
- [ ] Set Stripe Webhook to `/api/webhooks/stripe` with the signing secret
- [ ] Deploy `backend-vercel` to Production
- [ ] Add Vercel Cron: `0 8 * * *` → `/api/cron/daily-recs` (NY time)
- [ ] Standardize error envelopes across all routes
- [ ] Add rate limiting to `/api/v1/search`
- [ ] Sentry + basic request logging
- [ ] Re-generate OpenAPI types for Next.js API routes (sync with latest spec)

---

## Milestone E — Trending Queries Telemetry (New)

- [x] Event logging endpoint
  - POST `/api/telemetry/prompt-first` — log first-prompt events with fields:
    `timestamp, user_id, org_id, plan, prompt_raw, prompt_norm, lang, intent, entities, source, session_id, latency_ms, result_kind, error_code, used`.
  - Intent inference: from entry point or simple rules.
  - Validate payload with Zod; respect privacy toggle (see below).
- [x] Storage (Supabase) — migration files created; apply pending
  - Tables: `prompt_first_raw` (append-only), `prompt_first_daily` (aggregates per day/intent/prompt_key[/org_id]).
  - Trending cache: `prompt_first_trending_cache` with fields `{ window, prompt_key, representative_text, intent, uses, impressions, ctr, score, updated_at, org_id? }`.
  - Normalization: prompt_key = lowercase, trim, collapse whitespace, strip punctuation/emoji, optional stemming/slotting (e.g., `{contact}`).
- [~] Rollups & anti-noise
  - Cron route: GET `/api/cron/prompts-rollup` (Node) recomputes trending for windows Today (rolling 24h), Week-to-date, Month-to-date.
  - Schedule: Vercel Cron `*/5 * * * *` → `/api/cron/prompts-rollup` (pending).
- [x] Trending API
  - GET `/api/trending/prompts?window=today|week|month&org=me|all&limit=10`
  - Response: `{ rank, representative_text, intent, uses, impressions, ctr, score, deep_link }[]`.
  - Scoring: `score = impressions * 0.6 + uses * 0.4` (optionally recency-weighted).
- [ ] Acceptance
  - Posting first prompts records rows and aggregates without errors.

## Milestone F — Paywall Insights & Upgrade Page (New)

- [x] Rollup table — migration file created; apply pending
  - `paywall_insights_cache(user_id, org_id, window, contacts_created, messages_drafted, drafts_accepted, messages_sent, reply_rate, time_saved_minutes, warmth_avg_delta, reengaged_contacts, voice_minutes_used, storage_used_mb, compose_runs_used, integrations_count, top_intents jsonb, updated_at)`.
- [~] Cron computation
  - Cron route: GET `/api/cron/paywall-rollup` recomputes caches (nightly + small on-write updates later).
  - Schedule: Vercel Cron `0 3 * * *` (NY time) → `/api/cron/paywall-rollup` (pending).
- [x] Paywall APIs
  - GET `/api/me/usage-summary?window=30d` — limits vs usage (progress bars).
  - GET `/api/me/impact-summary?window=90d` — outcomes (time saved, warmth lift, replies, re-engagements).
  - GET `/api/me/plan-recommendation` — `{ suggested_plan, rationale, projected_overage }`.
- [~] Privacy & controls
  - Settings toggle: "Allow anonymized analytics"; server honors toggle in logging/aggregation.
- [ ] Acceptance
  - APIs respond with computed values for a seeded test user; numbers match rollups within tolerance.

### Client (Expo) follow-ups

- [x] Fire `prompt-first` on first message send in a session/thread. (server auto-fire implemented on `/v1/messages/send`; client trigger optional)
- [ ] Trending Queries UI: tabs Today/Week/Month; each shows rank, intent icon, representative text, uses; “Try this query” injects text into composer.
- [ ] Paywall screen: usage progress bars, outcomes (time saved, warmth lift, replies), feature grid (available vs locked), CTA to upgrade, privacy links.

---

## Milestone H — Ops/Admin & Docs Endpoints (New)

- [x] Merge contacts
  - POST `/api/v1/merge/contacts` (or `/api/v1/contacts/:id/merge`) — merges duplicates into a canonical contact.
  - Acceptance: duplicate detected rows merge without orphaned references; tags/notes/interactions/files re-linked.
- [x] Audit logs (admin scope)
  - GET `/api/v1/audit-logs?cursor=...` — paginated admin-only view.
  - Acceptance: returns scoped events; 401/403 for non-admin; cursor pagination works.
- [x] Operational health
  - GET `/api/v1/ops/health` — includes cron last-run timestamps and queue depth gauges.
  - Acceptance: reflects recent cron executions and any pending work items.
- [x] Webhooks test
  - POST `/api/v1/webhooks/test` — sends a signed sample event to a registered endpoint.
  - Acceptance: event delivered; signature verifies; 2xx/4xx reported.
- [x] Account deletion
  - DELETE `/api/v1/me/account` — enqueues export + erase job.
  - Acceptance: job id returned; subsequent status shows progress; final data erased per policy.
- [x] OpenAPI
  - GET `/api/v1/.well-known/openapi.json` — serves OpenAPI 3.1 schema for the current API surface.
  - Acceptance: valid JSON; importable in Swagger UI.

## Milestone I — Data Model Gaps (New)

- [~] Dedup & merge for contacts (owner-scoped)
  - Unique partial index on `lower(email)` (nullable handling); merge endpoint; duplicate detection job.
- [ ] Interaction metrics (90-day aggregates)
  - Table/materialized view to support warmth/paywall rollups without heavy queries.
- [ ] Message delivery status normalization
  - Provider status enums + timestamps on `messages` to back `/v1/messages/send`.
- [ ] Embeddings (optional now)
  - Table + background embedding job to improve persona-note → compose retrieval later.

## Milestone J — Compose & Notes Depth (New)

- [x] Template variables validation
  - Lint required `{{vars}}` before compose; return actionable errors.
- [x] Template analytics (starter-lite)
  - Counts of uses/accepts per template; expose in paywall (teaser for Pro).
- [~] Voice pipeline SLAs
  - Async `status` field on `persona_notes` (pending|processing|ready|failed) + retries with jitter.
- [ ] Guardrails UX
  - Expose violations in response as `safety.flags` so client can educate users.

## Milestone K — Trending & Paywall Completeness (New)

- [ ] Per-org trending isolation
  - Toggle + API param; ensure cross-org never leaks.
- [ ] Deep-link format for “Try this query”
  - Include prefilled variables safely.
- [x] Paywall attribution/explainers
  - Show assumptions inline (e.g., `Time saved = drafts_accepted × 6 min`).
- [x] Plan recommendation rationale
  - Rationale texts and upgrade CTAs that reflect actual overages.
  - A/B support: variant query param on `/api/me/impact-summary` and `/api/me/plan-recommendation`.

---

## Notes

- Older unversioned `/api/*` routes are kept for compatibility; `/api/v1/*` provides a cleaner, more consistent surface going forward.
- RLS is enabled across all core tables; all server routes use Supabase with bearer auth and rely on RLS for scoping.
- Payments are implemented; ensure Stripe Price ID and Webhook are configured before enabling subscriptions in the app.
