# Flashcard review date integrity

The actual due-card queue now uses the same strict calendar-day parser as the loaded workload overview. Only absent/empty due dates or valid dates on/before the reference date are included. Invalid dates and malformed rows are excluded, and an invalid reference day cannot start a review. The existing workload overview already reports invalid date records; no dates are automatically changed or repaired. Valid unscheduled cards retain their previous ordering and grading/SM-2 behavior is unchanged.

Three new focused synchronous assertion-adapter cases cover malformed dates, workload agreement, leap days, year boundaries and invalid reference dates. Native CI and hosted acceptance remain pending. This change does not add a new scheduling algorithm, change storage or repair historical corrupted records.
