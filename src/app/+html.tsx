import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { colors } from '@/components/theme';
import { SUPABASE_URL } from '@/lib/config';
import {
  DEFAULT_OG_DESCRIPTION as DESCRIPTION,
  DEFAULT_OG_IMAGE as OG_IMAGE,
  DEFAULT_OG_IMAGE_ALT as OG_IMAGE_ALT,
  DEFAULT_OG_TITLE as TITLE,
  SITE_URL,
} from '@/lib/ogTags';

// Web-only root document for every statically rendered page. Runs in Node.
const BASE = process.env.EXPO_BASE_URL ?? '';

export default function Root({ children }: PropsWithChildren) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  return (
    <html {...htmlAttributes} dir="rtl" lang="he">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content={colors.brandDeep} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Leenk" />
        <meta name="description" content={DESCRIPTION} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Leenk" />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content={SITE_URL} />
        <meta property="og:image" content={OG_IMAGE} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={OG_IMAGE_ALT} />
        <meta property="og:locale" content="he_IL" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={TITLE} />
        <meta name="twitter:description" content={DESCRIPTION} />
        <meta name="twitter:image" content={OG_IMAGE} />
        <meta name="twitter:image:alt" content={OG_IMAGE_ALT} />
        <link rel="preconnect" href={SUPABASE_URL} crossOrigin="" />
        <link rel="icon" href={`${BASE}/favicon.ico?v=3`} />
        <link rel="manifest" href={`${BASE}/manifest.webmanifest?v=3`} />
        <link rel="apple-touch-icon" sizes="180x180" href={`${BASE}/apple-touch-icon.png?v=3`} />
        <title>{TITLE}</title>
        <ScrollViewStyleReset />
        {/* Web crossfade for book, login and contact. The API is only started
            when the browser has it and motion is allowed; this keeps the
            animation inside no-preference and cancels it if motion is reduced. */}
        <style>{`
          @media (prefers-reduced-motion: no-preference) {
            ::view-transition-old(root),
            ::view-transition-new(root) {
              animation-duration: 150ms;
              animation-timing-function: ease-out;
            }
          }
          @media (prefers-reduced-motion: reduce) {
            ::view-transition-old(root),
            ::view-transition-new(root) {
              animation: none !important;
            }
          }
        `}</style>
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
