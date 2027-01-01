// Saved workflow schedules. The database function run_scheduled_workflows
// applies the same rules once a day; keep both in step.
export const WORKFLOW_SCHEDULES = ['none', 'daily', 'weekly', 'monthly'];

const DAY_MS = 86_400_000;
const utcDay = value => new Date(value).toISOString().slice(0, 10);
const validDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && utcDay(value) === value;

/** Records saved before schedules existed have neither field: they stay manual. */
export function validateWorkflowSchedule(record) {
  const schedule = record.schedule ?? 'none';
  if (!WORKFLOW_SCHEDULES.includes(schedule)) throw new Error('Choose a supported schedule.');
  if (schedule !== 'none' && !validDay(record.schedule_start)) throw new Error('Choose the first date for this schedule.');
  return schedule;
}

// Like PostgreSQL date + interval: 31 January plus one month is 28 or 29 February.
function addMonths(day, months) {
  const [year, month, date] = day.split('-').map(Number);
  const lastDate = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return utcDay(Date.UTC(year, month - 1 + months, Math.min(date, lastDate)));
}

/** First scheduled day on or after `today` (YYYY-MM-DD, UTC), or '' for manual workflows. */
export function nextScheduledDay(record, today = utcDay(Date.now())) {
  const schedule = validateWorkflowSchedule(record);
  if (schedule === 'none') return '';
  const start = record.schedule_start;
  if (start >= today) return start;
  if (schedule === 'daily') return today;
  const elapsed = Math.round((Date.parse(today) - Date.parse(start)) / DAY_MS);
  if (schedule === 'weekly') return utcDay(Date.parse(start) + Math.ceil(elapsed / 7) * 7 * DAY_MS);
  const months = (Number(today.slice(0, 4)) - Number(start.slice(0, 4))) * 12
    + Number(today.slice(5, 7)) - Number(start.slice(5, 7));
  const candidate = addMonths(start, months);
  return candidate >= today ? candidate : addMonths(start, months + 1);
}

export function describeWorkflowSchedule(record) {
  const schedule = validateWorkflowSchedule(record);
  return schedule === 'none' ? 'Runs only when you confirm it'
    : `Runs automatically ${schedule} from ${record.schedule_start}`;
}
