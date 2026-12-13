// Writes sample new-tutor alert HTML for screenshots (coordinator).
// Usage: node scripts/write-tutor-alert-email-html.mjs [--out path.html]
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { buildNewTutorAlertEmail } from '../supabase/functions/send-tutor-notices/notices.ts';

const out = process.argv.includes('--out')
  ? process.argv[process.argv.indexOf('--out') + 1]
  : resolve('dist/tutor-alert-email-sample.html');

const { html } = buildNewTutorAlertEmail({
  tutorName: 'דנה כהן',
  tutorId: '00000000-0000-0000-0000-000000000001',
  subjects: ['מתמטיקה', 'פיזיקה'],
  priceIls: 180,
  unsubscribeUrl:
    'https://splafkvueovbfavyllfd.supabase.co/functions/v1/unsubscribe-tutor-alert?token=sample',
});

writeFileSync(out, html, 'utf8');
console.log(`Wrote ${out}`);