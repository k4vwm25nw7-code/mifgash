// Hebrew plain-text confirmation for turning off a tutor alert by token. Import-free for tests.

const RLM = '\u200F';

export function unsubscribeBody(): string {
  const lines = [
    'ההתראה בוטלה',
    'לא יישלחו עוד מיילים עבור התראה זו.',
    'אפשר לחזור לאפליקציית מפגש ולשמור התראה חדשה בכל עת.',
  ];
  return lines.map((line) => RLM + line).join('\n');
}