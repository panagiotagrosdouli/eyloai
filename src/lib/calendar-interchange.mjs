import { normalizeCalendarEvent } from './calendar-domain.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeText(value) {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;').replace(/,/g, '\\,');
}

// RFC 5545 content-line folding by UTF-8 octets without splitting code points.
function foldLine(line) {
  let output = '', bytes = 0;
  for (const char of line) {
    const code = char.codePointAt(0);
    const size = code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
    if (bytes + size > 75) { output += '\r\n '; bytes = 1; }
    output += char;
    bytes += size;
  }
  return output;
}
function dateTime(iso) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(iso)) throw new Error('Unsupported calendar timestamp.');
  return iso.slice(0,19).replace(/[-:]/g,'')+'Z';
}
const dateOnly = iso => iso.slice(0,10).replace(/-/g,'');

/** Explicit snapshot of saved event occurrences, not synchronization or recurrence expansion. */
export function buildCalendarInterchange(events, owner, generatedAt = new Date()) {
  if (typeof owner !== 'string' || !owner || !Array.isArray(events) || !events.length || events.length > 1000
    || !(generatedAt instanceof Date) || !Number.isFinite(generatedAt.getTime())) throw new Error('Calendar export unavailable.');
  const stamp = dateTime(generatedAt.toISOString());
  const ids = new Set();
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//EYLO//Calendar snapshot//EN','CALSCALE:GREGORIAN'];
  for (const row of events) {
    if (row?.user_id !== owner || typeof row.id !== 'string' || !UUID.test(row.id) || ids.has(row.id.toLowerCase())
      || typeof row.title !== 'string' || typeof row.start_at !== 'string' || typeof row.end_at !== 'string') throw new Error('Calendar event identity could not be verified.');
    ids.add(row.id.toLowerCase());
    // Deliberately omit private descriptions, project fields and reminder settings.
    const event = normalizeCalendarEvent({ title:row.title, start_at:row.start_at, end_at:row.end_at, all_day:row.all_day===true });
    lines.push('BEGIN:VEVENT','UID:'+row.id.toLowerCase()+'@calendar.eyloai.vercel.app','DTSTAMP:'+stamp);
    if (event.all_day) {
      lines.push('DTSTART;VALUE=DATE:'+dateOnly(event.start_at),'DTEND;VALUE=DATE:'+dateOnly(event.end_at));
    } else {
      const start = dateTime(event.start_at), end = dateTime(event.end_at);
      if (start >= end) throw new Error('Event duration is shorter than calendar export precision.');
      lines.push('DTSTART:'+start,'DTEND:'+end);
    }
    lines.push('SUMMARY:'+escapeText(event.title),'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n')+'\r\n';
}
