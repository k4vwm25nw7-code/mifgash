// One short line for an in-app fallback notice. The stored body is the email
// plain text (greeting, explanation, link, signature). The screen shows the
// point plus the lesson name, day and time when the text has them.

const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\u200b-\u200d\ufeff]/g;

const DROPPED =
  /^(?:שלום(?:\s|,|،|$)|Comen$|לצפייה בשיעורים|ללוח הניהול|לכניסה|הסיכום באפליקציה|פרופיל בעל המקצוע|לביטול התראה|אפשר לנסות|אפשר לקבוע|אפשר לחפש|אפשר לערוך|אפשר לכבות|השעה פנויה|אם לא תתקבל תשובה|נא לאשר או לדחות|סיבת הדחייה|סיבה:)/;

function clean(value: string): string {
  return value
    .replace(BIDI, '')
    .replace(/\u00a0|\u202f|\u2007/g, ' ')
    .replace(/\r/g, '')
    .trim();
}

function linesOf(body: string): string[] {
  return clean(body)
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0 && !DROPPED.test(line) && !/https?:\/\//.test(line));
}

function isSchedule(line: string): boolean {
  return line.includes('השיעור') && /בשע(?:ה|ות)/.test(line);
}

function lessonName(line: string): string {
  const match = line.match(/השיעור\s*["“״']([^"“”״']+)["”״']/);
  return match?.[1]?.trim() ?? '';
}

function dayPhrase(line: string): string {
  const match = line.match(/ב(יום\s+.+?)\s+בשע(?:ה|ות)/);
  return match?.[1]?.replace(/[,،]\s*$/, '').trim() ?? '';
}

function timePhrase(line: string): string {
  const match = line.match(/(\d{1,2}:\d{2}(?:\s*[–—-]\s*\d{1,2}:\d{2})?)/);
  return match?.[1]?.replace(/\s+/g, '') ?? '';
}

function shortenPoint(sentence: string): string {
  const first = sentence.split(/\.\s+/)[0] ?? sentence;
  return first
    .replace(/\s+עם\s+.+?(?=\s+(?:עבור|אושר|לא|הועבר|בוטל))/g, '')
    .replace(/\s+עבור\s+.+?(?=\s+(?:עם|אושר|לא|הועבר|בוטל))/g, '')
    .replace(/[.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function scheduleLine(lines: string[]): string {
  const schedules = lines.filter(isSchedule);
  return schedules.find((line) => line.includes('המועד החדש')) ?? schedules[0] ?? '';
}

/** The notice's point, plus lesson, day and time taken from the stored email text. */
export function compactNoticeLine(body: string, title = ''): string {
  const lines = linesOf(body);
  const when = scheduleLine(lines);
  const lesson = lessonName(when);
  const day = dayPhrase(when);
  const time = timePhrase(when);

  const storedTitle = clean(title).replace(/\s+/g, ' ').trim();
  const sentence = lines.find((line) => !isSchedule(line));
  const fromBody = sentence ? shortenPoint(sentence) : '';
  let point = storedTitle && storedTitle !== 'עדכון' ? storedTitle : fromBody;
  if (!point) point = 'עדכון';
  point = point.replace(/[.\s]+$/g, '');

  const parts = [point];
  if (lesson && !point.includes(lesson)) parts.push(lesson);
  if (day && !point.includes(day)) parts.push(day);
  if (time && !point.includes(time)) parts.push(time);
  return parts.join(' · ');
}
