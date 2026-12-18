# Calendar browser download regression

A synthetic authenticated fixture in the existing Product Quality Playwright suite now checks the actual .ics download after editing a saved floating all-day event. It asserts the filename, iCalendar framing, stable UID, unchanged exclusive date boundaries, saved title and exclusion of owner ID, private description, unsaved draft and reminder/repeat rules. The draft is restored after the test. No external calendar or hosted account is contacted by this new test.

The test is added to the existing browser suite; the JavaScript source was syntax-checked, but the Playwright run remains pending until CI executes it. Import into external calendar clients and hosted acceptance remain separate.
