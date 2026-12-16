import type { PushAskMoment } from './pushPrompt';

export type PushRegisterResult = 'granted' | 'denied' | 'unavailable';

// Web: no push notifications. Same API as push.native.ts.
export async function registerForPush(
  _moment: Extract<PushAskMoment, 'booking' | 'profile'> = 'profile',
): Promise<PushRegisterResult> {
  return 'unavailable';
}

// A session that already allowed notifications keeps its token. Web has none.
export async function syncPushIfGranted(): Promise<PushRegisterResult> {
  return 'unavailable';
}

export async function unregisterPush(): Promise<void> {}
