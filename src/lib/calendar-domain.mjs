const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECURRENCES = ['none', 'daily', 'weekly', 'monthly'];

function invalid(message) {
  return Object.assign(new Error(message), { code: 'CALENDAR_VALIDATION' });
}

function bounded(value, max, label, required = false) {
  const result = String(value ?? '').trim();
  if (required && !result) throw invalid(`${label} is required.`);
  if (result.length > max) throw invalid(`${label} must be ${max} characters or fewer.`);
  return result;
}

function validInstant(value, label, required = false) {
  const text = bounded(value, 40, label, required);
  if (text && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/.test(text) || !Number.isFinite(Date.parse(text)))) {
    throw invalid(`${label} must be a valid date and time with a timezone.`);
  }
  if (text && new Date(`${text.slice(0, 10)}T00:00:00Z`).toISOString().slice(0, 10) !== text.slice(0, 10)) {
    throw invalid(`${label} must contain a real calendar date.`);
  }
  return text ? new Date(text).toISOString() : null;
}

export function normalizeCalendarEvent(input = {}) {
  const title = bounded(input.title, 160, 'Event title', true);
  const description = bounded(input.description, 4000, 'Description');
  const start = validInstant(input.start_at, 'Start time', true);
  const end = validInstant(input.end_at, 'End time', true);
  if (Date.parse(end) <= Date.parse(start)) throw invalid('End time must be after the start time.');
  const allDay = input.all_day === true;
  if (allDay && (![start, end].every(value => value.endsWith('T00:00:00.000Z')))) {
    throw invalid('All-day events require UTC midnight boundaries; the end date is exclusive.');
  }
  const reminder = validInstant(input.reminder_at, 'Reminder time');
  if (reminder && Date.parse(reminder) >= Date.parse(end)) throw invalid('Reminder must be before the event ends.');
  const recurrence = RECURRENCES.includes(input.recurrence) ? input.recurrence : 'none';
  const projectId = bounded(input.project_id, 64, 'Project ID');
  if (projectId && !UUID.test(projectId)) throw invalid('Project ID is invalid.');
  return {
    title,
    description,
    all_day: allDay,
    start_at: start,
    end_at: end,
    reminder_at: reminder,
    recurrence,
    project_id: projectId || null,
    project_title: bounded(input.project_title, 160, 'Project title'),
  };
}

// Timed events use the viewer's local calendar; all-day dates are floating
// dates encoded at UTC midnight. Never shift a conference deadline by timezone.
export function eventOccursOnDay(event, year, month, day) {
  const create = event.all_day === true
    ? (y, m, d) => Date.UTC(y, m, d)
    : (y, m, d) => new Date(y, m, d).getTime();
  const from = create(year, month, day), to = create(year, month, day + 1);
  const start = Date.parse(event.start_at), end = Date.parse(event.end_at);
  return Number.isFinite(start) && start < to && (Number.isFinite(end) && end > start ? end > from : start >= from);
}
export function eventsForMonth(events, year, month) {
  const days = new Date(year, month + 1, 0).getDate();
  return [...events].filter(event => Array.from({length: days}, (_, index) => index + 1)
    .some(day => eventOccursOnDay(event, year, month, day)))
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at));
}
export function calendarEventLabel(event, locale) {
  if (event.all_day !== true) return new Date(event.start_at).toLocaleString(locale);
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const start = formatter.format(new Date(event.start_at));
  const last = formatter.format(new Date(Date.parse(event.end_at) - 86400000));
  return `${start}${start === last ? '' : ` – ${last}`} · All day`;
}

export function nextEventStart(startAt, recurrence) {
  const date = new Date(startAt);
  if (Number.isNaN(date.getTime())) throw invalid('A valid event start time is required.');
  if (recurrence === 'daily') date.setUTCDate(date.getUTCDate() + 1);
  else if (recurrence === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
  else if (recurrence === 'monthly') {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + 1);
    date.setUTCDate(Math.min(day, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()));
  } else throw invalid('Choose a supported recurrence frequency.');
  return date.toISOString();
}

/** Manual recurrence uses the same viewer-local calendar as timed event
 * editing; floating all-day boundaries remain UTC. A skipped wall-clock
 * time is rejected instead of silently shifting the event.
 */
export function nextCalendarOccurrence(event) {
  const source = normalizeCalendarEvent(event);
  const date = new Date(source.start_at);
  let start;
  if (source.all_day) {
    start = nextEventStart(source.start_at, source.recurrence);
  } else {
    // Use a UTC scratch date to do civil-calendar arithmetic without DST.
    const wall = new Date(0);
    wall.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
    wall.setUTCHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
    const nextWall = new Date(nextEventStart(wall.toISOString(), source.recurrence));
    const local = new Date(0);
    local.setFullYear(nextWall.getUTCFullYear(), nextWall.getUTCMonth(), nextWall.getUTCDate());
    local.setHours(nextWall.getUTCHours(), nextWall.getUTCMinutes(), nextWall.getUTCSeconds(), nextWall.getUTCMilliseconds());
    if (local.getFullYear() !== nextWall.getUTCFullYear() || local.getMonth() !== nextWall.getUTCMonth()
      || local.getDate() !== nextWall.getUTCDate() || local.getHours() !== nextWall.getUTCHours()
      || local.getMinutes() !== nextWall.getUTCMinutes() || local.getSeconds() !== nextWall.getUTCSeconds()
      || local.getMilliseconds() !== nextWall.getUTCMilliseconds()) {
      throw invalid('The next occurrence falls in a skipped local time. Create it manually at a valid time.');
    }
    start = local.toISOString();
  }
  const duration = Date.parse(source.end_at) - Date.parse(source.start_at);
  return normalizeCalendarEvent({
    ...source, start_at: start,
    end_at: new Date(Date.parse(start) + duration).toISOString(),
    reminder_at: null,
  });
}

export const CALENDAR_TARGET_ERROR = 'The requested private calendar event could not be loaded. Check access and retry.';

export async function loadExactCalendarEvent({ repository, id, ownerId }) {
  if (typeof id !== 'string' || !UUID.test(id) || typeof ownerId !== 'string' || !ownerId.trim()) throw invalid(CALENDAR_TARGET_ERROR);
  try {
    const event = await repository.get(id, ownerId);
    if (event?.id !== id || (event.user_id != null && event.user_id !== ownerId)
      || !Number.isFinite(Date.parse(event.updated_date))) throw invalid(CALENDAR_TARGET_ERROR);
    normalizeCalendarEvent(event);
    return event;
  } catch {
    throw invalid(CALENDAR_TARGET_ERROR);
  }
}

// All-day dates are floating UTC calendar dates, not viewer-local instants.
export function calendarEventViewDate(event) {
  const date = new Date(event.start_at);
  if (!Number.isFinite(date.getTime())) throw invalid('Event start date is invalid.');
  return event.all_day === true
    ? new Date(date.getUTCFullYear(), date.getUTCMonth(), 1)
    : new Date(date.getFullYear(), date.getMonth(), 1);
}

export const toLocalInput = value => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

export function changeCalendarMode(editor, allDay) {
  if (editor.all_day === allDay) return editor;
  if (!allDay) {
    const midnight = value => value ? value + 'T00:00' : '';
    return { ...editor, all_day: false, start_at: midnight(editor.start_at), end_at: midnight(editor.end_at) };
  }
  const start = editor.start_at.slice(0, 10);
  let end = editor.end_at.slice(0, 10);
  // A timed event ending exactly at midnight already has an exclusive end.
  if (end && (end === start || editor.end_at.slice(11) !== '00:00')) {
    const boundary = new Date(end + 'T00:00:00Z');
    boundary.setUTCDate(boundary.getUTCDate() + 1);
    end = boundary.toISOString().slice(0, 10);
  }
  return { ...editor, all_day: true, start_at: start, end_at: end };
}

export function calendarDraftPayload(editor, selected) {
  const instant = field => {
    const value = editor[field];
    if (!value) return null;
    if (editor.all_day && field !== 'reminder_at') return value + 'T00:00:00Z';
    // Minute inputs hide seconds and cannot distinguish repeated fall-back times.
    if (selected && (field === 'reminder_at' || !selected.all_day)
      && value === toLocalInput(selected[field])) return selected[field];
    if (toLocalInput(value) !== value) throw invalid('Choose a valid local time. This time may be skipped by daylight saving.');
    return new Date(value).toISOString();
  };
  return normalizeCalendarEvent({
    ...editor, start_at: instant('start_at'), end_at: instant('end_at'), reminder_at: instant('reminder_at'),
  });
}
