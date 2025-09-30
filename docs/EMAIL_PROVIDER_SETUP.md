# Email Provider Setup (Resend) + Apple Private Relay + Test Sends

This guide documents the Resend setup for EverReach, including DNS records, default From addresses, Apple Private Email Relay registration, and how to run live smoke test emails from the backend. It also includes a brief appendix on the Apple App Store Connect API key (.p8) and Google Sign-In redirect URIs.

---

## Resend DNS & Relay Setup

Use Resend as the ESP. Verify a dedicated sending subdomain (recommended) and optionally the apex domain if you want to send from it as well.

### 1) Verify `mail.everreach.app` in Resend (Recommended for transactional)
- DKIM (required)
  - Type: `TXT`
  - Name: `resend._domainkey.mail.everreach.app`
  - Value: `p=...` (copy exactly from the Resend domain page)
- DMARC (recommended; start permissive then tighten later)
  - Type: `TXT`
  - Name: `_dmarc.mail.everreach.app`
  - Value: `v=DMARC1; p=none; rua=mailto:dmarc@everreach.app; pct=100; fo=1`
- Custom Return-Path / Bounces (recommended)
  - Subdomain: `send.mail.everreach.app`
  - MX
    - Type: `MX`
    - Name: `send.mail.everreach.app`
    - Mail Server (Value): `feedback-smtp.us-east-1.amazonses.com`
    - Priority: `10`
  - SPF (return-path domain)
    - Type: `TXT`
    - Name: `send.mail.everreach.app`
    - Value: `"v=spf1 include:amazonses.com ~all"`

### 2) Verify `everreach.app` in Resend (if you plan to send From the apex, e.g., `support@everreach.app`)
- DKIM (required if sending from apex)
  - Type: `TXT`
  - Name: `resend._domainkey.everreach.app`
  - Value: `p=...` (from Resend)
- DMARC (recommended)
  - Type: `TXT`
  - Name: `_dmarc.everreach.app`
  - Value: `v=DMARC1; p=none; rua=mailto:dmarc@everreach.app; pct=100; fo=1`
- Optional Return-Path for apex
  - MX: `send.everreach.app` → `feedback-smtp.us-east-1.amazonses.com` (priority `10`)
  - TXT: `send.everreach.app` → `"v=spf1 include:amazonses.com ~all"`

Notes:
- In Cloudflare/other DNS providers, set these records to DNS Only (no proxy).
- DKIM records are case-sensitive; copy the exact value from Resend.

---

## Default From addresses
- `EverReach <noreply@mail.everreach.app>` — default for transactional app emails
- `EverReach Help <help@mail.everreach.app>` — alternative transactional or low-friction replies
- `EverReach Support <support@everreach.app>` — human support communications (can also be used for transactional if you want apex From)

Backend Env (Vercel project):
- `RESEND_API_KEY`: your Resend API key.
- `EMAIL_FROM`: default From, e.g., `EverReach <noreply@mail.everreach.app>`.

You can override `From` per send using the backend endpoint below.

---

## Apple Private Email Relay Registration
- In Apple Developer → "Register your email sources".
- Add domains: `everreach.app` and `mail.everreach.app`.
- Add From addresses you’ll use: `noreply@mail.everreach.app`, `help@mail.everreach.app`, `support@everreach.app`.
- Ensure SPF/DKIM pass and the DKIM `d=` domain equals your `From:` domain (e.g., sending from `noreply@mail.everreach.app` should use `d=mail.everreach.app`).

---

## Live Test Sending (Smoke Tests)

The backend exposes an authenticated test endpoint and the automated test runner supports optional live sends.

### A) One-off test send (authenticated)
- Endpoint: `POST /api/v1/ops/send-test-email`
- Headers: `Authorization: Bearer <access_token>`, `Content-Type: application/json`
- Body example:
```json
{
  "to": "you@yourdomain.com",
  "from": "EverReach <noreply@mail.everreach.app>",
  "subject": "Resend smoke",
  "text": "Hello from EverReach."
}
```
- Code: `backend-vercel/app/api/v1/ops/send-test-email/route.ts`

### B) Automated test runner (optional, guarded)
- File: `test/automated-tests/run.mjs`
- Set these envs before running to enable:
  - `ENABLE_EMAIL_SMOKE=1`
  - `TEST_SMOKE_EMAIL_TO=you@yourdomain.com`
- Runs three sends using:
  - `EverReach <noreply@mail.everreach.app>`
  - `EverReach Help <help@mail.everreach.app>`
  - `EverReach Support <support@everreach.app>`

PowerShell example:
```powershell
$env:BACKEND_BASE = "https://ever-reach-be.vercel.app"   # or your custom domain
$env:TEST_LOG = "1"
$env:ENABLE_EMAIL_SMOKE = "1"
$env:TEST_SMOKE_EMAIL_TO = "you@yourdomain.com"
node .\test\automated-tests\run.mjs
```

---

## Appendix A: Apple App Store Connect API Key (.p8)

Some Apple server APIs (App Store Server API) require the `.p8` private key in addition to the Key ID and Issuer ID.

- Keep the `.p8` out of the repo.
  - Example local path (do not commit):
    - `C:\Users\Isaia\Documents\Coding\PersonalCRM\AuthKey_M99WN9MW26.p8`
  - Ensure `*.p8` is ignored by Git.
- Recommended Vercel envs:
  - `APPLE_APPSTORE_KEY_ID` → e.g., `M99WN9MW26`
  - `APPLE_APPSTORE_ISSUER_ID` → Issuer ID (UUID)
  - `APPLE_APPSTORE_BUNDLE_ID` → your bundle ID
  - One of:
    - `APPLE_APPSTORE_PRIVATE_KEY` → full `.p8` contents (including header/footer)
    - or `APPLE_APPSTORE_PRIVATE_KEY_BASE64` → base64 of the `.p8` contents
- PowerShell helper to base64-encode `.p8`:
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\\Users\\Isaia\\Documents\\Coding\\PersonalCRM\\AuthKey_M99WN9MW26.p8"))
```
- Note: The current Apple ASN v2 webhook verification uses Apple’s JWKS and does not require the `.p8`. The `.p8` becomes useful if you later call Apple’s App Store Server API directly (e.g., for a manual restore flow).

---

## Appendix B: Google Sign-In (Web) – Authorized Redirect URIs

If you configure a **Web** OAuth client in Google Cloud Console to let users sign in with Google (Client ID: `993511578186-rfvbbb0mg799mh50had44fmd91rohpco.apps.googleusercontent.com`), add these:

- Authorized JavaScript origins
  - `https://everreach.app`
  - (Dev) `http://localhost:3000`

- Authorized redirect URIs (must be HTTPS for web clients)
  - `https://everreach.app/auth/callback`
  - (Dev) `http://localhost:3000/auth/callback`

Notes:
- The `rork://auth/callback` custom scheme is used for deep links in mobile apps and is not valid for Google’s **Web** OAuth client redirect URIs. For mobile, use the platform-specific Google Sign-In SDKs instead.
- If you use Supabase’s built-in Google provider, you typically configure redirect URLs inside Supabase instead (Supabase acts as the OAuth client). In that case, follow the Supabase Auth URL configuration guidance in `AUTH_SETUP_INSTRUCTIONS.md` and the Supabase dashboard.

---

## Appendix C: Apple App Store Subscriptions (Core Monthly/Annual)

Apple requires that the first subscription in a group be submitted with a new app version. After uploading a binary, select the subscription on the version page before submitting to App Review. Once the first subscription is in review, you can submit additional subscriptions from the Subscriptions section.

### Subscription Group
- **Group Reference Name**: `EverReach Core`

### Subscriptions
- **Core Monthly**
  - Reference Name: `52`
  - Status: `Missing Metadata` (until completed)
  - Apple ID: `6753191233`
  - Product ID (SKU): `com.everreach.core.monthly`
  - Subscription Duration: `1 month`
  - Family Sharing: `On` (Allow family members to share this subscription)

- **Core Annual**
  - Reference Name: `53`
  - Status: `Missing Metadata` (until completed)
  - Apple ID: `6753191319`
  - Product ID (SKU): `com.everreach.core.yearly`
  - Subscription Duration: `1 year`
  - Family Sharing: `On`

### Notes
- Your first subscription must be submitted with a new app version and selected on the version page before submission to App Review.
- After the first is in review, you may add more subscriptions from the Subscriptions section.

### Mapping Apple SKUs to internal products (Supabase)
If your internal product IDs are `pro_monthly` and `pro_yearly`, map them to the Apple SKUs in `public.product_skus` with `store='app_store'`:

```sql
insert into public.product_skus (product_id, store, sku) values
  ('pro_monthly','app_store','com.everreach.core.monthly'),
  ('pro_yearly','app_store','com.everreach.core.yearly')
on conflict (product_id, store) do update set sku = excluded.sku;
```

This ensures webhooks and restore flows can translate Apple product IDs to your logical products for `subscriptions` snapshots and `entitlements` recompute.

---

## Appendix D: Product ID vs Apple ID (What to use where)

- **Product ID (e.g., `com.everreach.core.monthly`)**
  - Use everywhere: client (react-native-iap / StoreKit), server webhooks, verification, Supabase `product_skus`, and Vercel envs.
  - In Expo/react-native-iap:
    ```ts
    import * as RNIap from 'react-native-iap';

    const SKUS = [
      process.env.IOS_SUB_CORE_MONTHLY!,
      process.env.IOS_SUB_CORE_YEARLY!,
    ];

    await RNIap.initConnection();
    const subs = await RNIap.getSubscriptions({ skus: SKUS });
    await RNIap.requestSubscription({ sku: process.env.IOS_SUB_CORE_MONTHLY! });
    ```

- **Apple ID (numeric, e.g., `6753191233`)**
  - Apple’s internal handle for the subscription. Not used in app code.
  - Optionally store in `product_skus.meta` for reporting/debugging.

- **App-level SKU (set when creating the app)**
  - Not used for subscriptions.

Env vars (Vercel) for client SKU usage:
- `IOS_SUB_CORE_MONTHLY = com.everreach.core.monthly`
- `IOS_SUB_CORE_YEARLY  = com.everreach.core.yearly`

Internal product IDs used by this backend:
- Logical `public.products.id`: `pro_monthly` and `pro_yearly` (kept for consistency with existing code).
- Mapped to Apple Product IDs via `public.product_skus` with `store='app_store'`.

---

## Appendix E: Stripe Price IDs

Stripe mapping uses Price IDs (start with `price_`), not Product IDs (start with `prod_`). Seeded in `public.product_skus` with `store='stripe'`:

```sql
insert into public.product_skus (product_id, store, sku) values
  ('pro_monthly','stripe','price_1SCCoND7MP3Gp2rw3dkn4A8g'),
  ('pro_yearly','stripe','price_1SCreQD7MP3Gp2rwc9mlUnfH')
on conflict (product_id, store) do update set sku = excluded.sku;
```

Optional envs (if your frontend needs them):
- `STRIPE_PRICE_CORE_MONTHLY = price_1SCCoND7MP3Gp2rw3dkn4A8g`
- `STRIPE_PRICE_CORE_YEARLY  = price_1SCreQD7MP3Gp2rwc9mlUnfH`

Note: The backend Stripe webhook resolves the Price ID from the subscription and uses `product_skus` to map to `pro_monthly`/`pro_yearly`. Client envs are convenient but not required for server logic.
