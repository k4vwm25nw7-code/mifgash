export type ShareResult = 'shared' | 'copied' | 'failed' | null;

// True when the text reached the clipboard.
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Shares through the system sheet when the browser has one, else copies.
// null means the user closed the share sheet.
export async function shareLink(title: string, url: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return null;
    }
  }
  return (await copyText(url)) ? 'copied' : 'failed';
}
