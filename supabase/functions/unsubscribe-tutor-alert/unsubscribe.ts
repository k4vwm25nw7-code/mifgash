// Hebrew RTL page for turning off a tutor alert by token. Import-free for tests.

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function unsubscribePage(): string {
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ביטול התראה</title>
</head>
<body style="font-family: sans-serif; line-height: 1.6; max-width: 28rem; margin: 2rem auto; padding: 0 1rem; color: #111;">
  <h1 style="font-size: 1.25rem; font-weight: 700;">ההתראה בוטלה</h1>
  <p>לא יישלחו עוד מיילים עבור התראה זו.</p>
  <p style="font-size: 14px; color: #555;">אפשר לחזור לאפליקציית מפגש ולשמור התראה חדשה בכל עת.</p>
</body>
</html>`;
}