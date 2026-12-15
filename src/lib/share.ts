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
// `text` is a short line shown with the link. null means the user closed the sheet.
export async function shareLink(title: string, url: string, text?: string): Promise<ShareResult> {
  const copied = text ? `${text}\n${url}` : url;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(text ? { title, text, url } : { title, url });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return null;
    }
  }
  return (await copyText(copied)) ? 'copied' : 'failed';
}
