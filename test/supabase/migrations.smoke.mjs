// Supabase migrations smoke test (timestamped report under test/supabase/reports)
// Usage (PowerShell):
//   $env:SUPABASE_URL = "https://<project-ref>.supabase.co"
//   $env:SUPABASE_ANON_KEY = "<anon_key>"
//   # Either provide ACCESS_TOKEN or TEST_EMAIL/TEST_PASSWORD
//   # $env:ACCESS_TOKEN = "<jwt>"
//   # or
//   # $env:TEST_EMAIL = "<email>"
//   # $env:TEST_PASSWORD = "<password>"
//   node ./test/supabase/migrations.smoke.mjs

import { request, authHeaders, writeFile } from '../automated-tests/lib/http.mjs';
import { signInWithPassword } from '../automated-tests/lib/supabase.mjs';

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const TEST_EMAIL = process.env.TEST_EMAIL || '';
const TEST_PASSWORD = process.env.TEST_PASSWORD || '';
const ACCESS_TOKEN_ENV = process.env.ACCESS_TOKEN || '';
const ORIGIN = process.env.TEST_ORIGIN || 'https://ai-enhanced-personal-crm.rork.app';

const LOG = (process?.env?.TEST_LOG || '').toLowerCase() === 'true' || process?.env?.TEST_LOG === '1';

function nowIso(){ return new Date().toISOString(); }
function tsForFile(){
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function restGet(path, token, { query = '', headers = {} } = {}){
  const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}${query ? `?${query}` : ''}`;
  const base = {
    apikey: SUPABASE_ANON_KEY,
    ...authHeaders(token, ORIGIN),
    ...headers,
  };
  return request('GET', url, { headers: base });
}

function parseTotalFromContentRange(hdr){
  const v = hdr || '';
  const parts = v.split('/');
  if (parts.length !== 2) return null;
  const total = parseInt(parts[1], 10);
  return Number.isNaN(total) ? null : total;
}

async function main(){
  const results = [];
  function pass(name, details){ results.push({ name, ok: true, details }); }
  function fail(name, details){ results.push({ name, ok: false, details }); }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY){
    console.error('Missing required envs: SUPABASE_URL, SUPABASE_ANON_KEY');
    process.exit(2);
  }

  // 1) Sign in and get access token
  let accessToken = ACCESS_TOKEN_ENV;
  if (!accessToken){
    if (!TEST_EMAIL || !TEST_PASSWORD){
      fail('Auth: sign-in', 'ACCESS_TOKEN not provided and TEST_EMAIL/TEST_PASSWORD missing');
      return await writeReport(results);
    }
    try {
      const { accessToken: tkn } = await signInWithPassword({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, email: TEST_EMAIL, password: TEST_PASSWORD });
      accessToken = tkn;
      pass('Auth: sign-in', 'Received access token');
    } catch (e){
      fail('Auth: sign-in', `Failed to sign in: ${e?.message || e}`);
      return await writeReport(results);
    }
  } else {
    pass('Auth: token provided', 'Using ACCESS_TOKEN from environment');
  }

  // 2) Check pipelines seeded
  try {
    const { ok, status, data } = await restGet('pipelines', accessToken, { query: 'select=key,name&order=key.asc' });
    if (!ok){ throw new Error(`HTTP ${status}`); }
    const keys = (data || []).map(r => r.key);
    const required = ['business','networking','personal'];
    const missing = required.filter(k => !keys.includes(k));
    if (missing.length === 0) pass('Pipelines: seeded', `Found keys: ${keys.join(', ')}`);
    else fail('Pipelines: seeded', `Missing: ${missing.join(', ')}, found: ${keys.join(', ')}`);
  } catch (e){ fail('Pipelines: seeded', e?.message || String(e)); }

  // 3) pipeline_stages count >= 10
  try {
    const { ok, status, headers } = await restGet('pipeline_stages', accessToken, { query: 'select=id', headers: { Prefer: 'count=exact' } });
    if (!ok){ throw new Error(`HTTP ${status}`); }
    const total = parseTotalFromContentRange(headers['content-range']);
    if (total !== null && total >= 10) pass('Pipeline stages: count', `Total stages: ${total}`);
    else fail('Pipeline stages: count', `Count too low or missing: ${total}`);
  } catch (e){ fail('Pipeline stages: count', e?.message || String(e)); }

  // 4) Access checks (should be 200 even with zero rows)
  for (const tbl of [
    'contact_pipeline_state',
    'contact_pipeline_history',
    'message_goals',
    'compose_sessions',
    'screenshot_analyses',
    'paywall_insights_cache',
    'templates',
  ]){
    try {
      const { ok, status } = await restGet(tbl, accessToken, { query: 'select=id&limit=0' });
      if (ok) pass(`Access: ${tbl}`, `HTTP ${status}`);
      else fail(`Access: ${tbl}`, `HTTP ${status}`);
    } catch (e){ fail(`Access: ${tbl}`, e?.message || String(e)); }
  }

  // 5) persona_notes.status column exists (select succeeds)
  try {
    const { ok, status } = await restGet('persona_notes', accessToken, { query: 'select=status&limit=0' });
    if (ok) pass('persona_notes.status: column exists', `HTTP ${status}`);
    else fail('persona_notes.status: column exists', `HTTP ${status}`);
  } catch (e){ fail('persona_notes.status: column exists', e?.message || String(e)); }

  await writeReport(results);
}

async function writeReport(results){
  const ts = nowIso();
  const lines = [];
  lines.push(`# Migrations Smoke Test Report`);
  lines.push('');
  lines.push(`- **timestamp**: ${ts}`);
  lines.push(`- **project**: ${process.env.SUPABASE_URL || ''}`);
  lines.push('');
  const passed = results.filter(r => r.ok).length;
  const failed = results.length - passed;
  lines.push(`- **summary**: ${passed} passed, ${failed} failed, ${results.length} total`);
  lines.push('');
  lines.push('## Checks');
  for (const r of results){
    lines.push(`- **${r.ok ? 'PASS' : 'FAIL'}** — ${r.name}: ${r.details || ''}`);
  }
  lines.push('');
  const md = lines.join('\n');
  const outPath = `./test/supabase/reports/migrations_report_${tsForFile()}.md`;
  await writeFile(outPath, md);
  console.log(`Wrote ${outPath}`);
}

main().catch(async (e) => {
  console.error('Unexpected error in migrations smoke test:', e);
  try { await writeReport([{ name: 'runner', ok: false, details: e?.message || String(e) }]); } catch {}
  process.exit(1);
});
