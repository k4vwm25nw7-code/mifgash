import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';

import type { ShareResult } from './share';

export type { ShareResult } from './share';

export async function copyText(text: string): Promise<boolean> {
  try {
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}

export async function shareLink(title: string, url: string): Promise<ShareResult> {
  try {
    const result = await Share.share({ title, message: url, url });
    return result.action === Share.dismissedAction ? null : 'shared';
  } catch {
    return (await copyText(url)) ? 'copied' : 'failed';
  }
}
