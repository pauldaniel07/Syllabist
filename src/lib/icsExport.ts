import type { StudyPlan, StudySession } from '../types/study';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIcsDateTime(isoDate: string, startTime: string, addMinutes = 0): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const [hh, mm] = startTime.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh, mm + addMinutes, 0);
  return `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
}

function escapeIcs(text: string): string {
  return (text || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function downloadSessionsIcs(plan: StudyPlan, sessions: StudySession[]): void {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Syllabist//Smart AI Study Planner//EN',
    'CALSCALE:GREGORIAN',
  ];

  sessions
    .filter((s) => s.status !== 'skipped')
    .forEach((session) => {
      const dtStart = toIcsDateTime(session.scheduledDate, session.startTime, 0);
      const dtEnd = toIcsDateTime(session.scheduledDate, session.startTime, session.durationMinutes);
      lines.push(
        'BEGIN:VEVENT',
        `UID:${session.id}@syllabist.app`,
        `DTSTAMP:${toIcsDateTime(session.scheduledDate, session.startTime, 0)}`,
        `DTSTART:${dtStart}`,
        `DTEND:${dtEnd}`,
        `SUMMARY:${escapeIcs(`[${plan.courseTitle}] ${session.topicTitle}`)}`,
        `DESCRIPTION:${escapeIcs(`${session.sessionType.replace('_', ' ')} — ${session.focusNote}`)}`,
        'END:VEVENT'
      );
    });

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${plan.courseTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-timetable.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
