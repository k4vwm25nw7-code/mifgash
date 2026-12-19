// Creates the Hebrew UTILITY WhatsApp templates and submits them for approval.
// Reads TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET and
// TWILIO_MESSAGING_SERVICE_SID from the environment. Does not send messages.
// Missing credentials exit 0 without calling Twilio. Content SIDs are written
// back into supabase/whatsapp-templates.json and each template's Meta approval
// status is printed. The database is never written here: a row in
// public.whatsapp_templates moves to a new SID only through a migration, and
// only once Meta has approved that SID, so live sends keep a working template.
// `--status` only prints the statuses of the catalog SIDs.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { WhatsAppTemplateDef } from '../supabase/functions/send-tutor-notices/whatsapp.ts';
import { validateTemplateCatalog } from '../supabase/functions/send-tutor-notices/whatsapp.ts';
import { basicAuthHeader, twilioConfigFrom } from '../supabase/functions/send-tutor-notices/whatsappSend.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = join(root, 'supabase', 'whatsapp-templates.json');

type CatalogFile = { sender?: string; templates: WhatsAppTemplateDef[] };

function requiredEnv() {
  return twilioConfigFrom({
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    apiKeySid: process.env.TWILIO_API_KEY_SID,
    apiKeySecret: process.env.TWILIO_API_KEY_SECRET,
    messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID,
  });
}

type ExistingContent = { sid: string; body: string | null };

async function listContent(auth: string): Promise<Map<string, ExistingContent>> {
  const byName = new Map<string, ExistingContent>();
  let url: string | null = 'https://content.twilio.com/v1/Content?PageSize=100';
  while (url) {
    const res = await fetch(url, { headers: { Authorization: auth } });
    if (!res.ok) throw new Error(`list content HTTP ${res.status}`);
    const json = (await res.json()) as {
      contents?: { sid?: string; friendly_name?: string; types?: { 'twilio/text'?: { body?: string } } }[];
      meta?: { next_page_url?: string | null };
    };
    for (const item of json.contents ?? []) {
      if (item.sid && item.friendly_name) {
        byName.set(item.friendly_name, { sid: item.sid, body: item.types?.['twilio/text']?.body ?? null });
      }
    }
    url = json.meta?.next_page_url ?? null;
  }
  return byName;
}

async function createContent(auth: string, template: WhatsAppTemplateDef): Promise<string> {
  const res = await fetch('https://content.twilio.com/v1/Content', {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      friendly_name: template.name,
      language: template.language,
      variables: template.samples,
      types: { 'twilio/text': { body: template.body } },
    }),
  });
  if (!res.ok) throw new Error(`create ${template.name} HTTP ${res.status}`);
  const json = (await res.json()) as { sid?: string };
  if (!json.sid) throw new Error(`create ${template.name} returned no sid`);
  return json.sid;
}

async function approvalStatus(auth: string, sid: string): Promise<string> {
  const res = await fetch(`https://content.twilio.com/v1/Content/${encodeURIComponent(sid)}/ApprovalRequests`, {
    headers: { Authorization: auth },
  });
  if (!res.ok) throw new Error(`approval status ${sid} HTTP ${res.status}`);
  const json = (await res.json()) as { whatsapp?: { status?: string | null } | null };
  return json.whatsapp?.status || 'unsubmitted';
}

async function submitApproval(auth: string, template: WhatsAppTemplateDef, sid: string): Promise<void> {
  const res = await fetch(`https://content.twilio.com/v1/Content/${encodeURIComponent(sid)}/ApprovalRequests/whatsapp`, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: template.name, category: 'UTILITY' }),
  });
  if (res.ok || res.status === 409) return;
  const text = await res.text();
  if (/already|submitted|approved/i.test(text)) return;
  throw new Error(`approval ${template.name} HTTP ${res.status}`);
}

async function main(): Promise<void> {
const config = requiredEnv();
if (!config) {
  console.log('twilio-create-templates: TWILIO_* is not set; skipped');
  return;
}

const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as CatalogFile;
const problem = validateTemplateCatalog(catalog.templates);
if (problem) throw new Error(`whatsapp-templates.json: ${problem}`);

const auth = basicAuthHeader(config.apiKeySid, config.apiKeySecret);
const existing = await listContent(auth);
// A Twilio name keeps its first body; a changed body needs a new name.
for (const template of catalog.templates) {
  const found = existing.get(template.name);
  if (found && found.body !== template.body) throw new Error(`${template.name} exists with another body; use a new name`);
}
if (process.argv.includes('--status')) {
  for (const template of catalog.templates) {
    const sid = template.content_sid ?? existing.get(template.name)?.sid;
    const status = sid ? await approvalStatus(auth, sid) : 'not created';
    console.log(`twilio-create-templates: ${template.key} ${template.name} ${sid ?? '-'} ${status}`);
  }
  return;
}
for (const template of catalog.templates) {
  const sid = existing.get(template.name)?.sid ?? (await createContent(auth, template));
  template.content_sid = sid;
  let status = await approvalStatus(auth, sid);
  if (status === 'unsubmitted') {
    await submitApproval(auth, template, sid);
    status = await approvalStatus(auth, sid);
  }
  console.log(`twilio-create-templates: ${template.key} ${template.name} ${sid} ${status}`);
}

writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
console.log('twilio-create-templates: done (database not written)');
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'template creation failed';
  console.error(`twilio-create-templates: ${message}`);
  process.exit(1);
});
