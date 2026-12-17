// Creates the run's four throwaway users and their data against the live
// project, and writes ids and sessions to a private temp file whose path is
// passed to the workers in E2E_STATE_FILE. Demo tutors are only ever read.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { adminClient, createUser, deleteUsers, sessionFor, shieldTestTutor, staleUserIds, writeState } from './lib.mjs';

const STALE_MS = 2 * 60 * 60 * 1000;
// Every day 06:00-24:00 Israel time, so a slot is always open.
const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));

function assertOk({ error }, what) {
  if (error) throw new Error(`setup ${what}: ${error.message}`);
}

export default async function globalSetup() {
  const admin = adminClient();
  // A run killed before teardown leaves its users behind; remove those first.
  await deleteUsers(admin, await staleUserIds(admin, STALE_MS));

  const dir = mkdtempSync(join(tmpdir(), 'mifgash-e2e-'));
  const file = join(dir, 'state.json');
  process.env.E2E_STATE_FILE = file;
  const run = Date.now().toString(36).slice(-5);
  const state = { dir, run, userIds: [] };
  writeState(file, state);

  try {
    const student = await createUser(admin, state, file);
    const tutor = await createUser(admin, state, file);
    const musician = await createUser(admin, state, file);
    const adminUser = await createUser(admin, state, file);

    assertOk(await admin.from('profiles').update({ role: 'admin' }).eq('id', adminUser.id), 'admin role');

    // An approved academic tutor that students can book: no auto confirm, a
    // one-hour notice so the booked slot stays cancellable, no cancel window.
    const tutorRow = {
      id: tutor.id,
      display_name: `מורה בדיקה ${run}`,
      bio: 'פרופיל אוטומטי של בדיקות קצה.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e-tutor-contact@example.com',
      min_notice_hours: 1,
      cancel_window_hours: 0,
      horizon_days: 7,
      auto_confirm: false,
    };
    assertOk(await admin.from('tutors').insert(tutorRow), 'tutor');
    await shieldTestTutor(admin, tutor.id);
    assertOk(
      await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e' }),
      'tutor_private',
    );
    const lessonType = await admin
      .from('lesson_types')
      .insert({ tutor_id: tutor.id, name: 'שיעור בדיקה', minutes: 60, price_ils: 120 })
      .select('id')
      .single();
    assertOk(lessonType, 'lesson type');
    assertOk(
      await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: tutor.id, ...r }))),
      'availability',
    );
    assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve tutor');

    // A pending music tutor; it edits its instruments, then the admin approves it.
    assertOk(
      await admin.from('tutors').insert({
        id: musician.id,
        display_name: `מוזיקאי בדיקה ${run}`,
        bio: 'פרופיל אוטומטי של בדיקות קצה.',
        subjects: ['גיטרה'],
        levels: ['מתחילים'],
        regions: ['אונליין'],
        online: true,
        in_person: false,
        email: 'e2e-tutor-contact@example.com',
      }),
      'musician',
    );
    await shieldTestTutor(admin, musician.id);
    assertOk(
      await admin.from('tutor_private').insert({ tutor_id: musician.id, payment_url: 'https://payboxapp.com/e2e' }),
      'musician private',
    );
    assertOk(
      await admin.from('lesson_types').insert({
        tutor_id: musician.id,
        name: 'שיעור ניסיון',
        minutes: 60,
        price_ils: 100,
      }),
      'musician lesson type',
    );
    assertOk(
      await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: musician.id, ...r }))),
      'musician availability',
    );

    // Sessions one after another, to stay well under the auth rate limit.
    const users = {};
    for (const [name, user] of Object.entries({ student, tutor, musician, admin: adminUser })) {
      users[name] = { ...user, session: await sessionFor(admin, user.email) };
    }
    Object.assign(state, {
      users,
      tutorName: tutorRow.display_name,
      musicianName: `מוזיקאי בדיקה ${run}`,
      lessonTypeId: lessonType.data.id,
    });
    writeState(file, state);
  } catch (error) {
    await deleteUsers(admin, state.userIds).catch((e) => console.error(e.message));
    throw error;
  }
}
