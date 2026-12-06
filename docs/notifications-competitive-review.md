# EYLO Notifications — category-control review

Reviewed 2026-12-06. Scope: alert preferences relevant to the per-type watchlist controls in this increment. Sources are official product documentation; no pricing or independent user-feedback review was part of this bounded slice.

| Product | Documented controls | Implication for EYLO |
|---|---|---|
| Slack | Conversation-level choices include all new posts, mentions only or mute; desktop/mobile delivery and notification schedules are separate settings. [Slack: conversation notification preferences](https://slack.com/help/articles/360056534254-Manage-notifications-for-specific-channels-and-direct-messages) · [Slack: notification preferences](https://slack.com/help/articles/201355156-Configure-your-Slack-notifications) | Keep content/category choice separate from delivery channel. A future increment can add per-watchlist controls and quiet hours if user research supports them. |
| Notion | Page notifications can target all comments or replies and mentions; database page updates can target all updates, important updates or replies and mentions. [Notion: inbox and notifications](https://www.notion.com/help/updates-and-notifications) | Make alert scope explicit and preserve a distinction between an underlying record and whether it produces an alert. |

## EYLO capability in this increment

EYLO Settings adds account-synced alert switches for papers, researchers, institutions and funding. Category selection is separate from the existing browser-notification opt-in. Monitoring discoveries remain saved when a category is disabled, and records marked as intentionally suppressed are not backfilled into alerts after re-enabling. The same account preference is read by the browser scanner and scheduled server scanner.

This does not add per-watchlist rules, quiet hours, mobile push or email digests. Account preferences use the existing owner-scoped `profiles` row; live RLS and hosted scheduler behavior remain unverified. Local automated checks are recorded in the full-platform tracker; browser acceptance could not run in this workspace because Playwright Chromium is absent.
