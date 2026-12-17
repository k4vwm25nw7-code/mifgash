// Cloudflare Pages Function for /t?id=<id> (short profile links): serves the static
// page with Open Graph tags for that pro, so WhatsApp, Telegram, Facebook and iMessage
// previews show the pro's name, subjects and photo. Every failure serves the page as is.
// `wrangler pages deploy dist` (run from the repo root) bundles this functions/ folder.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../src/lib/config';
import { expandTutorId } from '../src/lib/domain';
import { loadTutorOgTags, ogReplacements, SITE_URL } from '../src/lib/ogTags';

type RewriterElement = {
  replace(content: string, options: { html: boolean }): void;
  remove(): void;
};
declare class HTMLRewriter {
  on(selector: string, handlers: { element(el: RewriterElement): void }): HTMLRewriter;
  transform(response: Response): Response;
}
type PagesContext = { request: Request; next: () => Promise<Response> };

const LOOKUP_TIMEOUT_MS = 1500;

export async function onRequest(context: PagesContext): Promise<Response> {
  const response = await context.next();
  try {
    const { request } = context;
    if (request.method !== 'GET' || !response.ok) return response;
    if (!(response.headers.get('content-type') ?? '').includes('text/html')) return response;
    const url = new URL(request.url);
    const param = url.searchParams.get('id');
    const uuid = param ? expandTutorId(param) : null;
    if (!param || !uuid) return response;
    const pageUrl = `${SITE_URL}${url.pathname.replace(/^\//, '')}?id=${encodeURIComponent(param)}`;
    const tags = await loadTutorOgTags(uuid, pageUrl, {
      supabaseUrl: SUPABASE_URL,
      anonKey: SUPABASE_ANON_KEY,
      fetch: (input, init) => fetch(input, init),
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    let rewriter = new HTMLRewriter();
    for (const [selector, html] of Object.entries(ogReplacements(tags))) {
      rewriter = rewriter.on(selector, {
        element(el) {
          if (html === null) el.remove();
          else el.replace(html, { html: true });
        },
      });
    }
    return rewriter.transform(response);
  } catch {
    return response;
  }
}
