import moment from 'moment';

export function parseMeetingDate(value) {
  if (typeof value !== 'string') return null;

  const date = value.trim();
  if (!date) return null;

  // Meeting dates are stored as SQL date values or ISO timestamps. Keep this
  // parser strict so malformed/provider-localized values never fall through
  // Moment's browser-dependent Date parsing.
  const parsed = moment(date, moment.ISO_8601, true);
  return parsed.isValid() ? parsed : null;
}

export function upcomingMeetingPlans(meetings, today = moment()) {
  const startOfToday = moment(today).startOf('day');
  return (Array.isArray(meetings) ? meetings : [])
    .map(meeting => ({ meeting, date: parseMeetingDate(meeting?.date) }))
    .filter(({ date }) => date?.isSameOrAfter(startOfToday))
    .sort((a, b) => a.date.valueOf() - b.date.valueOf())
    .slice(0, 3)
    .map(({ meeting }) => meeting);
}
