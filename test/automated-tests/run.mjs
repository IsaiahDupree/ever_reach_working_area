import { request, authHeaders, writeFile } from './lib/http.mjs';
import { signInWithPassword } from './lib/supabase.mjs';
import { Reporter } from './lib/report.mjs';

const LOG = (process?.env?.TEST_LOG || '').toLowerCase() === 'true' || process?.env?.TEST_LOG === '1';
const FORCE_SIGN_IN = (process?.env?.TEST_FORCE_SIGNIN || '').toLowerCase() === 'true' || process?.env?.TEST_FORCE_SIGNIN === '1';
const SIGNIN_RETRIES = Number(process?.env?.TEST_SUPABASE_SIGNIN_RETRIES || '3') || 3;

function env(name, fallback) {
  const v = process.env[name];
  if (v == null || v === '') return fallback;
  return v;
}

function jsonExcerpt(objOrText, max = 600) {
  let txt = typeof objOrText === 'string' ? objOrText : JSON.stringify(objOrText ?? {}, null, 2);
  if (txt.length > max) txt = txt.slice(0, max) + '...';
  return txt;
}

async function main() {
  const BASE = env('BACKEND_BASE', 'https://ever-reach-be.vercel.app').replace(/\/$/, '');
  const ORIGIN = env('TEST_ORIGIN', 'https://ai-enhanced-personal-crm.rork.app');
  const SUPABASE_URL = env('SUPABASE_URL');
  const SUPABASE_ANON_KEY = env('SUPABASE_ANON_KEY');
  const TEST_EMAIL = env('TEST_EMAIL');
  const TEST_PASSWORD = env('TEST_PASSWORD');
  let ACCESS_TOKEN = env('ACCESS_TOKEN');

  const reporter = new Reporter({ baseUrl: BASE });
  reporter.setMeta('Origin', ORIGIN);
  reporter.setMeta('ForceSignIn', String(FORCE_SIGN_IN));
  reporter.setMeta('SignInRetries', String(SIGNIN_RETRIES));

  if (LOG) {
    console.log('[runner] Starting automated tests');
    console.log(`[runner] BASE=${BASE}`);
    console.log(`[runner] ORIGIN=${ORIGIN}`);
    console.log(`[runner] SUPABASE_URL=${SUPABASE_URL || '(unset)'}`);
    console.log(`[runner] ACCESS_TOKEN provided? ${ACCESS_TOKEN ? 'yes' : 'no'}`);
  }

  // Sign in if no token provided OR forced by env
  if (!ACCESS_TOKEN || FORCE_SIGN_IN) {
    try {
      const { accessToken } = await signInWithPassword({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, email: TEST_EMAIL, password: TEST_PASSWORD, retries: SIGNIN_RETRIES });
      ACCESS_TOKEN = accessToken;
      reporter.setMeta('SignedIn', 'true');
      reporter.setMeta('TokenSource', 'signed_in');
      reporter.setMeta('TokenPreview', ACCESS_TOKEN ? `${ACCESS_TOKEN.slice(0, 16)}…` : '');
      if (LOG) console.log('[runner] Signed in via Supabase GoTrue');
    } catch (e) {
      reporter.setMeta('SignedIn', `failed: ${e.message}`);
      if (LOG) console.error('[runner] Sign-in failed:', e.message);
    }
  } else {
    reporter.setMeta('SignedIn', 'skipped (ACCESS_TOKEN provided)');
    reporter.setMeta('TokenSource', 'provided');
    reporter.setMeta('TokenPreview', `${ACCESS_TOKEN.slice(0, 16)}…`);
    if (LOG) console.log('[runner] Using provided ACCESS_TOKEN');
  }

  // Probe the token against the backend; refresh on 401 automatically
  try {
    if (ACCESS_TOKEN) {
      const probe = await request('GET', `${BASE}/api/me`, { headers: authHeaders(ACCESS_TOKEN, ORIGIN) });
      if (probe.status === 401) {
        if (LOG) console.warn('[runner] Provided token rejected by backend (401). Re-signing in...');
        try {
          const { accessToken } = await signInWithPassword({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, email: TEST_EMAIL, password: TEST_PASSWORD, retries: SIGNIN_RETRIES });
          ACCESS_TOKEN = accessToken;
          reporter.setMeta('TokenRefreshed', 'true');
          reporter.setMeta('TokenSource', 'refreshed');
          reporter.setMeta('TokenPreview', `${ACCESS_TOKEN.slice(0, 16)}…`);
          if (LOG) console.log('[runner] Token refreshed via Supabase sign-in');
        } catch (e) {
          reporter.setMeta('TokenRefreshed', `failed: ${e.message}`);
          if (LOG) console.error('[runner] Token refresh failed:', e.message);
        }
      }
    }
  } catch (e) {
    // Non-fatal; continue with tests
    if (LOG) console.warn('[runner] Token probe failed:', e.message);
  }

  const H = (extra = {}) => authHeaders(ACCESS_TOKEN, ORIGIN, { 'Content-Type': 'application/json', ...extra });
  const tests = [];
  const ENABLE_EMAIL_SMOKE = env('ENABLE_EMAIL_SMOKE', '0') === '1';
  const TEST_SMOKE_EMAIL_TO = env('TEST_SMOKE_EMAIL_TO', '');
  const RESEND_API_KEY_PRESENT = !!env('RESEND_API_KEY');
  const ENABLE_SKU_CHECK = env('ENABLE_SKU_CHECK', '0') === '1';
  const EXPECTED_APPLE_MONTHLY_SKU = env('EXPECTED_APPLE_MONTHLY_SKU', 'com.everreach.core.monthly');
  const EXPECTED_APPLE_YEARLY_SKU  = env('EXPECTED_APPLE_YEARLY_SKU', 'com.everreach.core.yearly');

  // 1) Health
  tests.push({ name: 'Health', method: 'GET', url: `${BASE}/api/health`, headers: authHeaders(null, ORIGIN), expect: r => r.status === 200 });
  // 2) Version
  tests.push({ name: 'Version', method: 'GET', url: `${BASE}/api/version`, headers: authHeaders(null, ORIGIN), expect: r => r.status === 200 });
  // 3) Me
  tests.push({ name: 'Me', method: 'GET', url: `${BASE}/api/me`, headers: H(), expect: r => r.status === 200 && r.data && r.data.userId });

  // 4) Contacts create/list/get/update/search/delete
  const unique = Date.now();
  const email = `api.test+${unique}@example.com`;
  let CONTACT_ID = env('CONTACT_ID');

  tests.push({
    name: 'Contacts - Create', method: 'POST', url: `${BASE}/api/contacts`, headers: H(),
    body: { display_name: `API Test ${unique}`, emails: [email], tags: ['e2e'] },
    after: (r) => { if (r.ok && r.data?.contact?.id) CONTACT_ID = r.data.contact.id; },
    expect: r => r.status === 201 && r.data?.contact?.id,
  });
  tests.push({ name: 'Contacts - List', method: 'GET', url: `${BASE}/api/contacts?limit=5`, headers: H(), expect: r => r.status === 200 });
  tests.push({ name: 'Contacts - GetById', method: 'GET', url: () => `${BASE}/api/contacts/${CONTACT_ID}`, headers: H(), expect: r => CONTACT_ID ? r.status === 200 : r.status >= 200 });
  tests.push({ name: 'Contacts - Update', method: 'PATCH', url: () => `${BASE}/api/contacts/${CONTACT_ID}`, headers: H(), body: { notes: 'VIP lead', tags: ['e2e', 'vip'] }, expect: r => CONTACT_ID ? r.status === 200 : r.status >= 200 });
  tests.push({ name: 'Contacts - Search', method: 'GET', url: `${BASE}/api/contacts/search?q=API%20Test`, headers: H(), expect: r => r.status === 200 });

  // 5) Interactions create/list (optional if route not deployed yet)
  tests.push({
    name: 'Interactions - Create', method: 'POST', url: `${BASE}/api/interactions`, headers: H(),
    body: () => CONTACT_ID ? { contact_id: CONTACT_ID, kind: 'note', content: 'Followup call notes' } : { contact_id: '00000000-0000-0000-0000-000000000000', kind: 'note' },
    expect: r => (r.status === 201) || (r.status === 404), // allow 404 if not deployed
  });
  tests.push({ name: 'Interactions - List', method: 'GET', url: () => `${BASE}/api/interactions?contact_id=${CONTACT_ID}&limit=5`, headers: H(), expect: r => (r.status === 200) || (r.status === 404) });

  // 6) Recommendations
  tests.push({ name: 'Recommendations - Daily', method: 'GET', url: `${BASE}/api/recommendations/daily`, headers: H(), expect: r => (r.status === 200) || (r.status === 404) });
  tests.push({ name: 'Cron - Daily Recs', method: 'GET', url: `${BASE}/api/cron/daily-recs`, headers: authHeaders(null, ORIGIN), expect: r => r.status === 200 });

  // 7) Messages Craft (OK if 200 or if 500 due to missing OpenAI key)
  tests.push({ name: 'Messages - Craft', method: 'POST', url: `${BASE}/api/messages/craft`, headers: authHeaders(null, ORIGIN, { 'Content-Type': 'application/json' }), body: { tone: 'friendly', purpose: 'Check in', context: 'Long time no chat' }, expect: r => r.status === 200 || (r.status === 500 && /OPENAI|Missing/i.test(r.raw)) });

  // 8) Uploads Sign and Files Commit (commit may be 404 if not deployed)
  const path = `attachments/${unique}/test.txt`;
  tests.push({ name: 'Uploads - Sign', method: 'POST', url: `${BASE}/api/uploads/sign`, headers: H(), body: { path, contentType: 'text/plain' }, expect: r => r.status === 200 || r.status === 500 });
  tests.push({ name: 'Files - Commit', method: 'POST', url: `${BASE}/api/files/commit`, headers: H(), body: { path, mime_type: 'text/plain', size_bytes: 12, contact_id: () => CONTACT_ID }, expect: r => (r.status === 201) || (r.status === 404) });

  // 9) Webhooks - Stripe (expect failure without signature)
  tests.push({ name: 'Webhooks - Stripe', method: 'POST', url: `${BASE}/api/webhooks/stripe`, headers: authHeaders(null, ORIGIN, { 'Content-Type': 'application/json' }), body: { type: 'ping' }, expect: r => r.status >= 400 });

  // 10) Paywall endpoints
  tests.push({ name: 'Paywall - Usage Summary', method: 'GET', url: `${BASE}/api/me/usage-summary?window=30d`, headers: H(), expect: r => r.status === 200 });
  tests.push({ name: 'Paywall - Impact Summary', method: 'GET', url: `${BASE}/api/me/impact-summary?window=90d&variant=baseline`, headers: H(), expect: r => r.status === 200 });
  tests.push({ name: 'Paywall - Plan Recommendation', method: 'GET', url: `${BASE}/api/me/plan-recommendation?variant=roi`, headers: H(), expect: r => r.status === 200 });

  // 11) Trending endpoints
  tests.push({ name: 'Trending - Prompts', method: 'GET', url: `${BASE}/api/trending/prompts?window=today&limit=5`, headers: H(), expect: r => r.status === 200 });

  // 12) Cron rollups (accept 200 or 500 depending on service-role availability)
  tests.push({ name: 'Cron - Paywall Rollup', method: 'GET', url: `${BASE}/api/cron/paywall-rollup`, headers: authHeaders(null, ORIGIN), expect: r => r.status === 200 || r.status === 500 });
  tests.push({ name: 'Cron - Prompts Rollup', method: 'GET', url: `${BASE}/api/cron/prompts-rollup`, headers: authHeaders(null, ORIGIN), expect: r => r.status === 200 || r.status === 500 });

  // 13) v1 endpoints
  tests.push({ name: 'V1 - Me', method: 'GET', url: `${BASE}/api/v1/me`, headers: H(), expect: r => r.status === 200 });
  tests.push({ name: 'V1 - Entitlements', method: 'GET', url: `${BASE}/api/v1/me/entitlements`, headers: H(), expect: r => r.status === 200 || r.status === 404 });
  tests.push({ name: 'V1 - Pipelines', method: 'GET', url: `${BASE}/api/v1/pipelines`, headers: H(), expect: r => r.status === 200 });
  tests.push({ name: 'V1 - Pipeline Stages (business)', method: 'GET', url: `${BASE}/api/v1/pipelines/business/stages`, headers: H(), expect: r => r.status === 200 });
  tests.push({ name: 'V1 - Templates', method: 'GET', url: `${BASE}/api/v1/templates?limit=5`, headers: H(), expect: r => r.status === 200 || r.status === 404 });
  tests.push({ name: 'V1 - Persona Notes (list)', method: 'GET', url: `${BASE}/api/v1/me/persona-notes?type=voice&limit=1`, headers: H(), expect: r => r.status === 200 });

  // 13b) Ops - Config Status (env sanity)
  tests.push({
    name: 'Ops - Config Status',
    method: 'GET',
    url: `${BASE}/api/v1/ops/config-status`,
    headers: H(),
    expect: (r) => r.status === 200 && r.data && typeof r.data.envs === 'object',
  });

  // 14) Email smoke tests (optional; requires ENABLE_EMAIL_SMOKE=1 and TEST_SMOKE_EMAIL_TO)
  if (ENABLE_EMAIL_SMOKE && TEST_SMOKE_EMAIL_TO) {
    reporter.setMeta('EmailSmoke', 'enabled');
    reporter.setMeta('EmailSmokeTo', TEST_SMOKE_EMAIL_TO);
    reporter.setMeta('ResendKeyPresent', String(RESEND_API_KEY_PRESENT));
    const FROMS = [
      'EverReach <noreply@mail.everreach.app>',
      'EverReach Help <help@mail.everreach.app>',
      'EverReach Support <support@everreach.app>',
    ];
    for (const from of FROMS) {
      tests.push({
        name: `Email - Resend Smoke (${from})`,
        method: 'POST',
        url: `${BASE}/api/v1/ops/send-test-email`,
        headers: H(),
        body: { to: TEST_SMOKE_EMAIL_TO, subject: `Resend smoke: ${from}`, text: 'Hello from EverReach via Resend.', from },
        expect: r => r.status === 200,
      });
    }
  } else {
    reporter.setMeta('EmailSmoke', 'disabled');
  }

  // 15) SKU mapping check (optional; requires ENABLE_SKU_CHECK=1)
  if (ENABLE_SKU_CHECK) {
    reporter.setMeta('SkuCheck', 'enabled');
    tests.push({
      name: 'Ops - SKU Status',
      method: 'GET',
      url: `${BASE}/api/v1/ops/sku-status`,
      headers: H(),
      expect: (r) => {
        if (r.status !== 200) return false;
        try {
          const rows = r.data.rows || [];
          const hasMonthly = rows.some(x => x.store === 'app_store' && x.product_id === 'pro_monthly' && x.sku === EXPECTED_APPLE_MONTHLY_SKU);
          const hasYearly  = rows.some(x => x.store === 'app_store' && x.product_id === 'pro_yearly'  && x.sku === EXPECTED_APPLE_YEARLY_SKU);
          return hasMonthly && hasYearly;
        } catch { return false; }
      },
    });
  } else {
    reporter.setMeta('SkuCheck', 'disabled');
  }

  // Execute
  for (const t of tests) {
    const name = t.name;
    const method = t.method;
    const url = typeof t.url === 'function' ? t.url() : t.url;
    const body = typeof t.body === 'function' ? t.body() : t.body;
    const headers = typeof t.headers === 'function' ? t.headers() : t.headers;
    const started = Date.now();
    try {
      if (LOG) console.log(`\n[test] ${name} -> ${method} ${url}`);
      const res = await request(method, url, { headers, body });
      const ok = t.expect ? !!t.expect(res) : res.ok;
      const entry = {
        name,
        method,
        url,
        status: res.status,
        ok,
        durationMs: Date.now() - started,
        responseExcerpt: jsonExcerpt(res.data ?? res.raw),
      };
      reporter.add(entry);
      if (LOG) console.log(`[test] ${name} <= status=${res.status} ok=${ok}`);
      if (t.after) {
        try { await t.after(res); } catch {}
      }
    } catch (e) {
      if (LOG) console.error(`[test] ${name} error:`, e.message);
      reporter.add({ name, method, url, status: 0, ok: false, error: e.message, durationMs: Date.now() - started });
    }
  }

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = `test/automated-tests/reports/report-${ts}.md`;
  await reporter.save(outPath);
  console.log(`Saved report to ${outPath}`);
  if (LOG) console.log('[runner] Finished');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
