const DAY_MS = 86400000;

// Date signals are UTC calendar-day estimates, not official closing times.
// Reject ambiguous or multiple dates rather than guessing a deadline.
export function fundingCalendarDay(value, source) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2}))?$/.exec(text);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (!iso && (!us || source !== 'Grants.gov')) return null;
  const [year, month, day] = iso ? iso.slice(1,4).map(Number) : [Number(us[3]), Number(us[1]), Number(us[2])];
  if (year < 1000 || year > 9999) return null;
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  if (iso?.[4] !== undefined) {
    if (+iso[4] > 23 || +iso[5] > 59 || +(iso[6] || 0) > 59) return null;
    // The EU portal writes the offset without a colon.
    const instant = Date.parse(text.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
    if (!Number.isFinite(instant)) return null;
    return Math.floor(instant / DAY_MS);
  }
  return time / DAY_MS;
}

export function fundingDaysUntil(value, now = Date.now(), source) {
  const day = fundingCalendarDay(value, source);
  return day === null || !Number.isFinite(now) ? null : day - Math.floor(now / DAY_MS);
}

export function fundingDeadlineState(record, now = Date.now()) {
  const days = fundingDaysUntil(record?.deadline, now, record?.source);
  const status = typeof record?.status === 'string' ? record.status.trim().toLowerCase() : '';
  const open = status === 'open' || status === 'posted';
  return {
    days,
    dateState: days === null ? 'unknown' : days < 0 ? 'expired' : 'active',
    expiring: open && days !== null && days >= 0 && days <= 60,
  };
}

export function fundingDateSignals(record, now = Date.now()) {
  const deadline = fundingDeadlineState(record, now);
  const opened = fundingDaysUntil(record?.open_date, now, record?.source);
  return {
    deadline_days: deadline.days,
    is_expiring: deadline.expiring,
    is_new: opened !== null && opened <= 0 && opened >= -7,
  };
}

/** EU records carry a full timestamp; people only need its calendar date. */
export function fundingDeadlineLabel(value) {
  const text = String(value ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}T/.test(text) ? text.slice(0, 10) : text;
}
