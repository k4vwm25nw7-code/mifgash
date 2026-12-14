// The reason line of a lesson moved to another time. Import-free for
// `node --test`: the caller formats the new lesson's day (formatDayLabel) and
// its LTR-isolated time range (formatTimeRange); without them the line keeps
// the generic wording.
export function movedToLabel(movedTo: { day: string; timeRange: string } | undefined): string {
  return movedTo ? `הועבר ל${movedTo.day} · ${movedTo.timeRange}` : 'הועבר למועד אחר';
}
