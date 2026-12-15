import { useState } from 'react';
import { buildCalendarInterchange } from '@/lib/calendar-interchange.mjs';

export default function CalendarInterchange({events, owner, disabled=false}) {
  const [notice,setNotice] = useState('');
  const exportMonth = () => {
    setNotice('');
    if (disabled || !events.length || !owner) return;
    if (!window.confirm('Download the saved events in this displayed month? The file contains event titles, times and stable event identifiers. Review before sharing or importing.')) return;
    try {
      const payload = buildCalendarInterchange(events,owner);
      const url = URL.createObjectURL(new Blob([payload],{type:'text/calendar;charset=utf-8'}));
      const link = document.createElement('a');
      link.href=url;link.download='eylo-calendar.ics';document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setNotice('Calendar download requested. No external calendar has been changed.');
    } catch { setNotice('Calendar export could not be verified. Reload and review saved events.'); }
  };
  return <section className="my-4 space-y-2 rounded-lg border border-border p-3" aria-label="Calendar export">
    <h3 className="text-sm font-semibold">Export displayed month</h3>
    <p className="text-xs text-muted-foreground">Download {events.length} loaded saved event occurrences as an iCalendar file for manual import in a compatible calendar. Titles, times and stable event IDs are included; descriptions, projects, reminders and repeat rules are omitted. Unsaved edits are not included. No account connection or synchronization.</p>
    <button type="button" disabled={disabled||!owner||!events.length} onClick={exportMonth} className="min-h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-50">Export calendar (.ics)</button>
    {notice&&<p role="status" className="text-xs">{notice}</p>}
  </section>;
}
