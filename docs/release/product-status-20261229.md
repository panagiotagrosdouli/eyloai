# Product status, 29 December 2026

All 77 named products. **Accepted: 0 of 77.** "Route smoke" means the product route rendered a heading, supported the
keyboard skip link (except the open EYRA dialog), had no console or page errors, no horizontal overflow at 320, 390, 768
and 1440 px and no unnamed controls, using synthetic Auth and data. It does not verify the product workflow,
persistence, providers or isolation. Reproduce: `EYLO_DIRECTORY_ROUTES=1 npm run test:e2e:products`.

| ID | Product | Route | Implementation | Route smoke | Acceptance |
|---|---|---|---|---|---|
| PDT-001 | EYLO Life | `/life` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-002 | EYLO Calendar | `/calendar` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-003 | EYLO Notes | `/notes` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-004 | EYLO Spaces | `/tools/spaces` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-005 | EYLO Memory | `/tools/memory` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-006 | EYLO Notifications | `/notifications` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-007 | EYLO Personal Dashboard | `/home` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-008 | EYLO Learn | `/learn` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-009 | EYLO Study Planner | `/study-planner` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-010 | EYLO Flashcards | `/flashcards` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-011 | EYLO Quiz Generator | `/quiz-generator` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-012 | EYLO Skills | `/tools/skills` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-013 | EYLO Career | `/workspace/careers` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-014 | EYLO CV Builder | `/cv-builder` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-015 | EYLO Interview Simulator | `/tools/interview` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-016 | EYLO Files | `/files` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-017 | EYLO Create | `/documents/new` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-018 | EYLO Document Editor | `/documents/new` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-019 | EYLO Presentations | `/pitchdeck` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-020 | EYLO Spreadsheets | `/tools/spreadsheets` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-021 | EYLO Universal Search | `/workspace/search` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-022 | EYLO Translate | `/tools/translate` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-023 | EYLO Knowledge Graph | `/knowledge-graph` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-024 | EYLO Agent | `/home?eyra=open` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-025 | EYLO Workflow Builder | `/tools/workflows` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-026 | EYLO Automations | `/automations` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-027 | EYLO Research Radar | `/radar` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-028 | EYLO Voice | `/labs/voice` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-029 | EYLO Smart Import | `/workspace/careers` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-030 | EYLO AI Verification | `/tools/evidence-ledger` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-031 | EYLO Export Center | `/settings` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-032 | EYLO Teams | `/collaboration/teams` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-033 | EYLO Meetings AI | `/meetings` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-034 | EYLO Connect | `/collaboration/connect` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-035 | EYLO Community | `/collaboration/community` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-036 | EYLO Discover | `/search` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-037 | EYLO Studio | `/tools/studio` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-038 | EYLO Activity History | `/activity` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-039 | EYLO Admin Operations | `/tools/admin` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-040 | EYLO Feature Health | `/foryou` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-041 | EYLO Auto-Save | `/notes` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-042 | EYLO Self-Healing | `/tools/self-healing` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-043 | EYLO Offline | `/offline` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-044 | EYLO Accessibility | `/home` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-045 | EYLO Onboarding | `/home` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-046 | EYLO Feedback | `/collaboration/feedback` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-047 | EYLO AI Workspace Command Center | `/home?eyra=open` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-048 | Evidence Ledger | `/tools/evidence-ledger` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-049 | Research Reproducibility Studio | `/tools/reproducibility` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-050 | Research Collaboration Matcher | `/researchers` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-051 | Academic Writing Assistant | `/tools/evidence-ledger` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-052 | Methodology Coach | `/tools/methodology` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-053 | Peer Review Workspace | `/collaboration/peer-review` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-054 | Project Intelligence | `/tools/project-intelligence` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-055 | Knowledge Timeline | `/tools/project-timeline` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-056 | Decision Workspace | `/tools/decisions` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-057 | Research-to-Product Studio | `/tools/project-overview` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-058 | Research Intelligence | `/search` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-059 | Thesis Studio | `/tools/thesis-studio` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-060 | Experiment Lab | `/tools/experiments` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-061 | Business Intelligence | `/tools/business` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-062 | Literature Review Studio | `/literature-review` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-063 | Citation Network | `/knowledge-graph` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-064 | Research Ethics | `/tools/ethics` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-065 | Scientific Figures | `/labs/data` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-066 | Research Journal | `/tools/journal` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-067 | Academic Supervisor | `/researchers` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-068 | Conference Hub | `/tools/conferences` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-069 | Publication Tracker | `/tools/publications` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-070 | Research Budget | `/tools/research-budget` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-071 | Smart Forms | `/tools/forms` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-072 | Survey Analytics | `/labs/data` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-073 | Data Catalog | `/labs/data` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-074 | Project Templates | `/projects` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-075 | Time Tracker | `/time-tracker` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-076 | API & Developer Hub | `/tools/developer` | Partially implemented | PASS (synthetic) | NOT_RUN |
| PDT-077 | Institutional Portal | `/institution` | Partially implemented | PASS (synthetic) | NOT_RUN |
