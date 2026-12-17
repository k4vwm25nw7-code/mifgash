// Which screens rise as a modal, and when the web may crossfade them.
// Native uses a vertical slide (see modalStackAnimation); the web stack does
// not animate, so the crossfade is the View Transitions API, and only when
// the browser implements it and the user has not asked for reduced motion.

export const MODAL_ROUTES = ['book', 'login', 'contact'] as const;

export type ModalRoute = (typeof MODAL_ROUTES)[number];

export function routeName(path: string): string {
  const bare = path.split('#')[0]?.split('?')[0]?.replace(/\/+$/, '') ?? '';
  const parts = bare.split('/').filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

export function isModalRoute(path: string): boolean {
  return (MODAL_ROUTES as readonly string[]).includes(routeName(path));
}

// router.push accepts a path or `{ pathname, params }`. Only the path matters
// for the crossfade decision; params stay on the real navigation call.
export function hrefPath(href: unknown): string | null {
  if (typeof href === 'string') return href;
  if (href && typeof href === 'object' && 'pathname' in href) {
    const pathname = (href as { pathname?: unknown }).pathname;
    if (typeof pathname === 'string') return pathname;
  }
  return null;
}

// mailto:, https:// and protocol-relative URLs leave the app. Everything else
// (including ".." and "/book?type=") is an in-app navigation.
export function isInAppHref(href: string): boolean {
  if (href.startsWith('//')) return false;
  return !/^[a-z][a-z0-9+.-]*:/i.test(href);
}

// `to === null` is a back/dismiss whose destination is not known yet: crossfade
// only when leaving a modal. Moving between two modals, or between two ordinary
// screens, stays instant. Horizontal slides are never used: on Android RTL a
// side slide would mirror, and slide_from_bottom is a Y translation.
export function shouldCrossfadeNavigation(input: {
  feature: boolean;
  reducedMotion: boolean;
  from: string;
  to: string | null;
}): boolean {
  if (!input.feature || input.reducedMotion) return false;
  const fromModal = isModalRoute(input.from);
  if (input.to === null) return fromModal;
  if (!isInAppHref(input.to)) return false;
  return fromModal !== isModalRoute(input.to);
}

// Native stack animation for book, login and contact. 'none' when reduced
// motion is on, so the transition does not depend on the OS honouring it.
// slide_from_bottom (not slide_from_right) so Android RTL does not flip it.
export function modalStackAnimation(reducedMotion: boolean): 'none' | 'slide_from_bottom' {
  return reducedMotion ? 'none' : 'slide_from_bottom';
}

// js-tabs `animation: 'fade'` exists in this expo-router (TabAnimationName).
// The first render stays 'none' so the static HTML matches a build with no
// tab animation; reduced motion stays on 'none' after mount too.
export function tabSwitchAnimation(ready: boolean, reducedMotion: boolean): 'none' | 'fade' {
  if (!ready || reducedMotion) return 'none';
  return 'fade';
}
