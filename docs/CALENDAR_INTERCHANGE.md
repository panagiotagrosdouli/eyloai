# Calendar interoperability — candidate

The Calendar workspace exports the currently displayed month's loaded, saved event occurrences to a local iCalendar (.ics) snapshot. The user must confirm before export. Timed events are normalized to UTC, all-day dates remain floating with exclusive end dates, and text values are escaped and folded as specified in [RFC 5545](https://datatracker.ietf.org/doc/html/rfc5545). Stable saved event UUIDs form the exported UIDs; titles and dates are included. No owner ID, project metadata, description, reminders, repeat rules, attendee details or credentials are included.

This does not implement external account linking, two-way sync, recurring series, reminder delivery, or verify imports into Google Calendar, Outlook or Apple Calendar. Users must review privacy and import manually. Import clients may handle duplicates differently. The snapshot is limited to loaded saved occurrences; no unsaved draft is included.

Acceptance: regression cases for UTC, all-day dates, text injection, multibyte folding, duplicate/foreign IDs and invalid times; actual browser download and target-calendar import remain required. No database or infrastructure change.
