import OpenAI from 'openai';
import { options, ok, badRequest, serverError } from "@/lib/cors";
import { getUser } from "@/lib/auth";
import { getClientOrThrow } from "@/lib/supabase";
import { checkRateLimit } from "@/lib/rateLimit";
import { composeRequestSchema } from "@/lib/validation";

export const runtime = "nodejs";

export function OPTIONS(req: Request){ return options(req); }

// POST /v1/compose
export async function POST(req: Request){
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  const rl = checkRateLimit(`u:${user.id}:POST:/v1/compose`, 30, 60_000);
  if (!rl.allowed) return new Response(JSON.stringify({ error: { code: 'rate_limited', retryAfter: rl.retryAfter } }), { status: 429, headers: { 'Content-Type': 'application/json' } });

  let body: unknown;
  try { body = await req.json(); } catch { return badRequest('invalid_json', req); }
  const parsed = composeRequestSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.message, req);

  const input = parsed.data;

  try {
    const supabase = getClientOrThrow(req);

    // Load minimal contact context
    const { data: contact } = await supabase
      .from('contacts')
      .select('id, display_name, company, notes, warmth, warmth_band, last_interaction_at')
      .eq('id', input.contact_id)
      .maybeSingle();

    // Compose settings
    const { data: settings } = await supabase
      .from('compose_settings')
      .select('default_channel, auto_use_persona_notes, tone, max_length, guardrails')
      .eq('user_id', user.id)
      .maybeSingle();

    // Persona notes (top 3 recent)
    let personaNotes: Array<{ id: string; title: string | null; body_text: string | null; transcript: string | null; type: string } > = [];
    if (input.include?.persona_notes !== false) {
      const { data: notes } = await supabase
        .from('persona_notes')
        .select('id, type, title, body_text, transcript, created_at')
        .order('created_at', { ascending: false })
        .limit(3);
      personaNotes = (notes ?? []) as any;
    }

    // Template (optional)
    let template: any = null;
    if (input.template_id) {
      const { data: tmpl } = await supabase
        .from('templates')
        .select('id, channel, name, subject_tmpl, body_tmpl, closing_tmpl, variables')
        .eq('id', input.template_id)
        .maybeSingle();
      template = tmpl;
    }

    // Validate template variables if template provided
    if (template) {
      const mustacheVars = new Set<string>();
      const addVars = (s?: string | null) => {
        if (!s) return;
        const re = /{{\s*([a-zA-Z0-9_.]+)\s*}}/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(s)) !== null) {
          mustacheVars.add(m[1]);
        }
      };
      addVars(template.subject_tmpl);
      addVars(template.body_tmpl);
      addVars(template.closing_tmpl);

      const allowedPrefix = [ 'contact.', 'user.' ];
      const allowedExact = new Set([ 'goal', 'channel', 'tone' ]);
      const requiredVars = Array.from(mustacheVars).filter(v => !allowedPrefix.some(p => v.startsWith(p)) && !allowedExact.has(v));
      const provided = new Set(Object.keys(input.variables || {}));
      const missing = requiredVars.filter(v => !provided.has(v));
      if (missing.length > 0) {
        return badRequest(JSON.stringify({ code: 'missing_template_variables', missing }), req);
      }
    }

    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    if (!client.apiKey) return serverError('Missing OPENAI_API_KEY', req);

    const personaSummaries = personaNotes.map(n => {
      const text = n.type === 'voice' ? (n.transcript || '') : (n.body_text || '');
      return `- ${n.title || n.id}: ${text.slice(0, 400)}`;
    }).join('\n');

    const tmplInfo = template ? `Template: ${template.name}\nSubject: ${template.subject_tmpl || ''}\nBody: ${template.body_tmpl || ''}\nClosing: ${template.closing_tmpl || ''}` : 'No template';

    const contactCtx = contact ? `Contact: ${contact.display_name || contact.id} (${contact.company || ''})\nWarmth: ${contact.warmth} (${contact.warmth_band})\nLast interaction: ${contact.last_interaction_at || 'n/a'}\nNotes: ${(contact.notes || '').slice(0, 400)}` : 'Contact not found';

    const varsSnippet = input.variables ? JSON.stringify(input.variables) : '{}';

    const prompt = `You are an assistant helping craft a ${input.channel} message for the goal: ${input.goal}.
Compose in a ${settings?.tone || 'warm'} tone. Obey max length if provided (${settings?.max_length || 'none'}).
Use persona notes and contact context honestly; do not invent facts. Keep it helpful and actionable.
\n${tmplInfo}\n\nContact Context\n${contactCtx}\n\nPersona Notes (top 3)\n${personaSummaries || '- none'}\n\nVariables\n${varsSnippet}\n\nReturn just the message body. If email, include a subject line on the first line as 'Subject: ...'`;

    const resp = await client.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      input: prompt,
      temperature: 0.7,
      max_output_tokens: Math.min(700, Math.max(200, settings?.max_length || 500)),
    });

    // @ts-ignore
    const text: string = (resp as any).output_text ?? '';
    let subject: string | undefined;
    let body = text.trim();
    if (input.channel === 'email') {
      const m = /^Subject:\s*(.*)$/im.exec(body);
      if (m) {
        subject = m[1].trim();
        body = body.replace(/^Subject:.*$/im, '').trim();
      }
    }

    const draft: any = { email: null, sms: null, dm: null };
    if (input.channel === 'email') draft.email = { subject: subject || '', body, closing: '' };
    if (input.channel === 'sms') draft.sms = { body } as any;
    if (input.channel === 'dm') draft.dm = { body } as any;

    const sources = {
      persona_note_ids: personaNotes.map(n => n.id),
      contact_context: contact ? { warmth: contact.warmth, last_interaction_at: contact.last_interaction_at } : null,
      template_id: template?.id || null,
    };

    // Starter-lite analytics: increment template uses_count
    if (template?.id) {
      const { data: stat } = await supabase
        .from('templates_stats')
        .select('uses_count')
        .eq('template_id', template.id)
        .maybeSingle();
      if (stat) {
        await supabase
          .from('templates_stats')
          .update({ uses_count: (stat.uses_count ?? 0) + 1 })
          .eq('template_id', template.id);
      } else {
        await supabase
          .from('templates_stats')
          .insert([{ template_id: template.id, user_id: user.id, uses_count: 1 }]);
      }
    }

    // Log compose session (will succeed once migrations are applied)
    let compose_session_id: string | null = null;
    try {
      const { data: sessionRow } = await supabase
        .from('compose_sessions')
        .insert([{ user_id: user.id, contact_id: input.contact_id, goal_id: null, goal_text: input.goal, channel: input.channel, template_id: template?.id || null, variables: input.variables || {}, sources, draft, safety: { pii_flags: [], spam_risk: 'unknown' } }])
        .select('id')
        .single();
      compose_session_id = sessionRow?.id ?? null;
    } catch { /* table may not exist until migration is applied */ }

    return ok({ compose_session_id, draft, sources, alternatives: [], safety: { pii_flags: [], spam_risk: 'unknown' } }, req);
  } catch (e: any) {
    return serverError(e?.message || 'Internal error', req);
  }
}
