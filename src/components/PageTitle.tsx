import Head from 'expo-router/head';

import { documentTitle } from '@/lib/nav';

// The browser tab title of the focused page (web only; nothing visible).
export function PageTitle({ title }: { title?: string }) {
  return (
    <Head>
      <title>{documentTitle(title)}</title>
    </Head>
  );
}
