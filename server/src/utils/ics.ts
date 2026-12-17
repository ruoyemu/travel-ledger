function escapeIcsText(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildIcsEvent(opts: {
  uid: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  alarmMinutesBefore?: number;
  recurrence?: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
}): string {
  const dateCompact = opts.date.replace(/-/g, '');
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const [hh, mm] = (opts.time || '09:00').split(':');
  const startDt = `${dateCompact}T${(hh || '09').padStart(2, '0')}${(mm || '00').padStart(2, '0')}00`;
  const endHour = String(Math.min(23, Number(hh || 9) + 1)).padStart(2, '0');
  const endDt = `${dateCompact}T${endHour}${(mm || '00').padStart(2, '0')}00`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MoneyBook//Finance Reminder//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${opts.uid}@moneybook`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${startDt}`,
    `DTEND:${endDt}`,
    `SUMMARY:${escapeIcsText(opts.title)}`,
    `DESCRIPTION:${escapeIcsText(opts.description)}`,
  ];

  if (opts.recurrence === 'MONTHLY') {
    lines.push('RRULE:FREQ=MONTHLY');
  } else if (opts.recurrence === 'QUARTERLY') {
    lines.push('RRULE:FREQ=MONTHLY;INTERVAL=3');
  } else if (opts.recurrence === 'YEARLY') {
    lines.push('RRULE:FREQ=YEARLY');
  }

  const alarmMin = opts.alarmMinutesBefore ?? 15;
  lines.push(
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmMin}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(opts.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  );

  return lines.join('\r\n') + '\r\n';
}
