// iOS/Android: register this device's Expo push token for the signed-in user.
// Silently does nothing without an EAS projectId, permission or a token
// (simulators). Same API as push.ts.
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { deletePushToken, registerPushToken } from './api';
import { shouldRequestPushPermission, type PushAskMoment } from './pushPrompt';

export type PushRegisterResult = 'granted' | 'denied' | 'unavailable';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let registeredToken: string | null = null;

async function registerPush(moment: PushAskMoment): Promise<PushRegisterResult> {
  const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return 'unavailable';
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'תזכורות',
        importance: AndroidImportance.DEFAULT,
      });
    }
    let { granted } = await Notifications.getPermissionsAsync();
    if (!granted && shouldRequestPushPermission(moment, granted)) {
      ({ granted } = await Notifications.requestPermissionsAsync());
    }
    if (!granted) return 'denied';
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
    registeredToken = token;
    return 'granted';
  } catch {
    // Best effort: no push on this device.
    return 'unavailable';
  }
}

export function registerForPush(moment: Extract<PushAskMoment, 'booking' | 'profile'> = 'profile'): Promise<PushRegisterResult> {
  return registerPush(moment);
}

export function syncPushIfGranted(): Promise<PushRegisterResult> {
  return registerPush('sign-in');
}

export async function unregisterPush(): Promise<void> {
  const token = registeredToken;
  if (!token) return;
  registeredToken = null;
  try {
    await deletePushToken(token);
  } catch {
    // Best effort: the next sign-in on this device reassigns the token anyway.
  }
}
