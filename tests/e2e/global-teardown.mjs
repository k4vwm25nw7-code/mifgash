// Deletes everything the run created (bookings, calendar, tutor rows, avatars,
// users), whatever the tests' outcome, then the private state file.
import { rmSync } from 'node:fs';

import { adminClient, deleteUsers, readState } from './lib.mjs';

export default async function globalTeardown() {
  const file = process.env.E2E_STATE_FILE;
  if (!file) return;
  let state;
  try {
    state = readState(file);
  } catch {
    return;
  }
  try {
    await deleteUsers(adminClient(), state.userIds);
  } finally {
    rmSync(state.dir, { recursive: true, force: true });
  }
}
