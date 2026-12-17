import { router } from 'expo-router';

import { hrefPath, shouldCrossfadeNavigation } from '@/lib/modalMotion';

// Web stack screens swap with display:none and do not animate. A crossfade
// runs through document.startViewTransition only when that function exists
// and the user does not prefer reduced motion. The callback is asynchronous
// in Chrome, so the navigation itself happens inside it: the browser has
// already snapshotted the old screen, and it waits for the promise (resolved
// from syncModalPath once React commits the next route) before snapshotting
// the new one.

type Start = (update: () => void | Promise<void>) => { finished: Promise<void> };
type LiveRouter = Record<string, (...args: unknown[]) => unknown>;

const HREF_METHODS = ['push', 'navigate', 'replace', 'linkTo', 'dismissTo'] as const;
const BACK_METHODS = ['back', 'goBack', 'dismiss', 'dismissAll'] as const;

const wrapped = new WeakSet<(...args: unknown[]) => unknown>();

let currentPath = '/';
let synced = false;
let depth = 0;
let pendingResolve: (() => void) | null = null;
let safetyTimer: ReturnType<typeof setTimeout> | null = null;

function liveRouter(): LiveRouter {
  return router as unknown as LiveRouter;
}

function hasFeature(): boolean {
  return typeof document !== 'undefined' && typeof (document as Document & { startViewTransition?: Start }).startViewTransition === 'function';
}

function prefersReduced(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isPreload(options: unknown): boolean {
  return !!options && typeof options === 'object' && (options as { event?: unknown }).event === 'PRELOAD';
}

function finishCrossfade(): void {
  if (safetyTimer !== null) {
    clearTimeout(safetyTimer);
    safetyTimer = null;
  }
  const resolve = pendingResolve;
  if (!resolve) return;
  pendingResolve = null;
  depth = Math.max(0, depth - 1);
  resolve();
}

export function syncModalPath(path: string): void {
  const changed = synced && path !== currentPath;
  synced = true;
  currentPath = path;
  if (changed) finishCrossfade();
}

function begin(run: () => void, to: string | null): void {
  if (depth > 0) {
    run();
    return;
  }
  if (
    !shouldCrossfadeNavigation({
      feature: hasFeature(),
      reducedMotion: prefersReduced(),
      from: currentPath,
      to,
    })
  ) {
    run();
    return;
  }
  const start = (document as Document & { startViewTransition?: Start }).startViewTransition;
  if (!start) {
    run();
    return;
  }
  depth += 1;
  let ran = false;
  const promise = new Promise<void>((resolve) => {
    pendingResolve = resolve;
  });
  // One navigation only. The callback is supposed to run it; if a browser
  // skips the callback, the timeout still does, so a swallowed Back (the
  // original popstate was stopped) cannot leave the URL and the screen apart.
  const go = () => {
    if (ran) return;
    ran = true;
    try {
      run();
    } catch (error) {
      finishCrossfade();
      throw error;
    }
  };
  // The browser holds the old snapshot until the promise resolves. If the
  // route never commits, release it instead of freezing the previous screen.
  safetyTimer = setTimeout(() => {
    go();
    finishCrossfade();
  }, 800);
  try {
    start(() => {
      go();
      return promise;
    });
  } catch {
    if (safetyTimer !== null) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    // depth is still raised, so a wrapped push inside go() calls the raw method.
    go();
    pendingResolve = null;
    depth = Math.max(0, depth - 1);
  }
}

function wrapHref(name: (typeof HREF_METHODS)[number]): void {
  const live = liveRouter();
  const current = live[name];
  if (!current || wrapped.has(current)) return;
  const wrappedMethod = (...args: unknown[]) => {
    if (isPreload(args[1])) return current(...args);
    begin(() => current(...args), hrefPath(args[0]));
  };
  wrapped.add(wrappedMethod);
  live[name] = wrappedMethod;
}

function wrapBack(name: (typeof BACK_METHODS)[number]): void {
  const live = liveRouter();
  const current = live[name];
  if (!current || wrapped.has(current)) return;
  const wrappedMethod = (...args: unknown[]) => {
    begin(() => current(...args), null);
  };
  wrapped.add(wrappedMethod);
  live[name] = wrappedMethod;
}

// The routing bridge replaces these methods whenever its enqueue changes.
// Call again after each commit so the wrappers stay on the live functions.
export function repatchModalRouter(): void {
  if (typeof document === 'undefined') return;
  for (const name of HREF_METHODS) wrapHref(name);
  for (const name of BACK_METHODS) wrapBack(name);
}

function anchorDestination(anchor: HTMLAnchorElement): string | null {
  if (anchor.target && anchor.target !== '_self') return null;
  if (anchor.hasAttribute('download')) return null;
  const raw = anchor.getAttribute('href');
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(anchor.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

export function listenForModalCrossfade(): () => void {
  if (typeof document === 'undefined') return () => {};
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a');
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const to = anchorDestination(anchor);
    if (!to) return;
    if (
      !shouldCrossfadeNavigation({
        feature: hasFeature(),
        reducedMotion: prefersReduced(),
        from: currentPath,
        to,
      })
    ) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    begin(() => liveRouter().push(to), to);
  };
  const onPop = (event: PopStateEvent) => {
    if (!event.isTrusted || depth > 0) return;
    if (
      !shouldCrossfadeNavigation({
        feature: hasFeature(),
        reducedMotion: prefersReduced(),
        from: currentPath,
        to: null,
      })
    ) {
      return;
    }
    event.stopImmediatePropagation();
    const state = event.state;
    begin(() => {
      window.dispatchEvent(new PopStateEvent('popstate', { state }));
    }, null);
  };
  document.addEventListener('click', onClick, true);
  window.addEventListener('popstate', onPop, true);
  return () => {
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('popstate', onPop, true);
  };
}
