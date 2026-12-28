# EYLO workspace audit, 28 December 2026

Base 7c6d5c15 plus the discovery deadline changes. See current-product-acceptance-matrix.json for all test paths. This inventory establishes source coverage. Hosted acceptance remains open. Private routes require authenticated, owner-scoped data and separate two-account verification. AI requires explicit EYRA_AI_PROVIDER and provider acceptance.

| Route | Expected workflow | Current source and status | Configuration or evidence needed | Test reference |
|---|---|---|---|---|
| / | Public entry | src/pages/Landing.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /academics | Research Collaboration Matcher | src/pages/PublicResearchers.jsx / Partially implemented | Public browser smoke | tests/researcher-shortlist.test.mjs |
| /account-deletion | EYLO Export Center | src/pages/AccountDeletion.jsx / Partially implemented | Public browser smoke | tests/account-deletion-api.test.mjs |
| /activity | EYLO Activity History | src/pages/ActivityHistory.jsx / Partially implemented | Supabase Auth, RLS | tests/activity-history.test.mjs |
| /auth/callback | Authentication callback | src/pages/AuthCallback.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /automations | EYLO Automations | src/pages/TaskAutomations.jsx / Partially implemented | Supabase Auth, RLS | tests/complete-products.test.mjs |
| /battlefield | Research landscape alias | src/App.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /briefing | Executive briefing | src/pages/ExecutiveBriefing.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /calendar | EYLO Calendar | src/pages/Calendar.jsx / Partially implemented | Supabase Auth, RLS | tests/calendar-interchange.test.mjs |
| /careers | EYLO Career | src/pages/PublicCareers.jsx / Partially implemented | Public browser smoke | tests/career-plan.test.mjs |
| /challenges | Challenges | src/pages/Challenges.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /collaboration/:tool | EYLO Teams, EYLO Connect, EYLO Community, EYLO Feedback, Peer Review Workspace | src/pages/CollaborationTools.jsx / Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented | Supabase Auth, RLS | tests/complete-products.test.mjs |
| /company | Company information | src/pages/CompanyPage.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /company/:section | Company information sections | src/pages/CompanyPage.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /contact | Contact surface | src/pages/Contact.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /cv-builder | EYLO CV Builder | src/pages/CvBuilder.jsx / Partially implemented | Supabase Auth, RLS | tests/cv-builder.test.mjs |
| /discover | EYLO Discover | src/pages/PublicDiscovery.jsx / Partially implemented | Public browser smoke | tests/arxiv-feed.test.mjs |
| /documents/:id | EYLO Create, EYLO Document Editor | src/pages/DocumentEditor.jsx / Partially implemented, Partially implemented | Supabase Auth, RLS | tests/eylo-files.test.mjs |
| /documents/new | EYLO Create, EYLO Document Editor | src/pages/DocumentEditor.jsx / Partially implemented, Partially implemented | Supabase Auth, RLS | tests/eylo-files.test.mjs |
| /dreamteam | Team matching alias | src/App.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /files | EYLO Files | src/pages/EyloFiles.jsx / Partially implemented | Supabase Auth, RLS | tests/eylo-files.test.mjs |
| /find-phd | Career search alias | src/App.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /find-researchers | Research Collaboration Matcher | src/pages/PublicResearchers.jsx / Partially implemented | Public browser smoke | tests/researcher-shortlist.test.mjs |
| /flashcards | EYLO Flashcards | src/pages/Flashcards.jsx / Partially implemented | Supabase Auth, RLS | tests/flashcards-workspace.test.mjs |
| /forgot-password | Password recovery | src/pages/ForgotPassword.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /foryou | EYLO Discover | src/pages/ForYou.jsx / Partially implemented | Supabase Auth, RLS | tests/arxiv-feed.test.mjs |
| /future | Scenario simulator alias | src/App.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /futureme | Professional path alias | src/App.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /grant-builder | Grant proposal builder | src/pages/GrantBuilder.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /habits | EYLO Life | src/pages/Habits.jsx / Partially implemented | Supabase Auth, RLS | tests/goal-milestone-overview.test.mjs |
| /history | Search history | src/pages/History.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /home | EYLO Personal Dashboard, EYLO Discover, EYLO Onboarding, Research Intelligence | src/pages/Home.jsx / Partially implemented, Partially implemented, Partially implemented, Partially implemented | Supabase Auth, RLS | tests/workspace-dashboard.test.mjs |
| /ideas | Idea vault | src/pages/IdeaVault.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /impact | Impact simulator alias | src/App.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /institution | Institutional Portal | src/pages/InstitutionAdmin.jsx / Partially implemented | Supabase Auth, RLS | tests/analytics-availability.test.mjs |
| /knowledge-graph | EYLO Knowledge Graph, Citation Network | src/pages/ResearchKnowledgeGraph.jsx / Partially implemented, Partially implemented | Supabase Auth, RLS | tests/research-graph-export.test.mjs |
| /labs/data | Scientific Figures, Survey Analytics, Data Catalog | src/pages/ResearchDataLab.jsx / Partially implemented, Partially implemented, Partially implemented | Supabase Auth, RLS | tests/research-data-comparison.test.mjs |
| /labs/impact | Impact predictor | src/pages/ImpactPredictor.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /labs/professional-path | EYLO Career | src/pages/FutureMe.jsx / Partially implemented | Supabase Auth, RLS | tests/career-plan.test.mjs |
| /labs/research-landscape | Research landscape | src/pages/ResearchBattlefield.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /labs/scenario | Scenario simulator | src/pages/FutureSimulator.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /labs/team | Research Collaboration Matcher | src/pages/DreamTeam.jsx / Partially implemented | Supabase Auth, RLS | tests/researcher-shortlist.test.mjs |
| /labs/voice | EYLO Voice | src/pages/VoiceAssistant.jsx / Partially implemented | Supabase Auth, RLS | tests/voice-workspace-lifecycle.test.mjs |
| /learn | EYLO Learn | src/pages/Learn.jsx / Partially implemented | Supabase Auth, RLS | tests/e2e-learning-integration.mjs |
| /library | Saved research library | src/pages/Library.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /life | EYLO Life | src/pages/Life.jsx / Partially implemented | Supabase Auth, RLS | tests/goal-milestone-overview.test.mjs |
| /life/goals | EYLO Life | src/pages/LifeGoals.jsx / Partially implemented | Supabase Auth, RLS | tests/goal-milestone-overview.test.mjs |
| /literature-review | Literature Review Studio | src/pages/LiteratureReview.jsx / Partially implemented | Supabase Auth, RLS | tests/literature-review-draft.test.mjs |
| /login | Sign-in | src/pages/Login.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /meetings | EYLO Meetings AI, Academic Supervisor | src/pages/Meetings.jsx / Partially implemented, Partially implemented | Supabase Auth, RLS | tests/meeting-links.test.mjs |
| /notes | EYLO Notes, EYLO Auto-Save | src/pages/Notes.jsx / Partially implemented, Partially implemented | Supabase Auth, RLS | tests/notes-portable-export.test.mjs |
| /notifications | EYLO Notifications | src/pages/Notifications.jsx / Partially implemented | Supabase Auth, RLS | tests/scheduled-monitoring.test.mjs |
| /offline | EYLO Offline | src/pages/OfflineWorkspace.jsx / Partially implemented | Public browser smoke | tests/complete-products.test.mjs |
| /opportunities | Opportunity discovery | src/pages/Opportunities.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /pitchdeck | EYLO Presentations, Research-to-Product Studio | src/pages/PitchDeckBuilder.jsx / Partially implemented, Partially implemented | Supabase Auth, RLS | tests/pitch-deck-edit.test.mjs |
| /plans | Public plan information | src/components/marketing/PublicPlans.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /pricing | Authenticated plan management | src/pages/Pricing.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /profile | Account profile | src/pages/Profile.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /projects | Project Templates | src/pages/Projects.jsx / Partially implemented | Supabase Auth, RLS | tests/project-budget.test.mjs |
| /projects/:id | Evidence Ledger, Academic Writing Assistant, Project Intelligence, Knowledge Timeline, Research-to-Product Studio | src/pages/ProjectDetail.jsx / Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented | Supabase Auth, RLS | tests/evidence-matrix-studio.test.mjs |
| /projects/:id/budget | Research Budget | src/pages/ResearchBudget.jsx / Partially implemented | Supabase Auth, RLS | tests/e2e-learning-integration.mjs |
| /projects/:id/decisions | Decision Workspace | src/pages/ProjectDecisions.jsx / Partially implemented | Supabase Auth, RLS | tests/decision-workspace.test.mjs |
| /projects/:id/research/:workspace | Experiment Lab, Research Journal, Publication Tracker | src/pages/ProjectResearchRecords.jsx / Partially implemented, Partially implemented, Partially implemented | Supabase Auth, RLS | tests/e2e-learning-integration.mjs |
| /projects/:id/spreadsheet | EYLO Spreadsheets | src/components/products/PersonalTools.jsx / Partially implemented | Supabase Auth, RLS | tests/complete-products.test.mjs |
| /projects/:id/thesis | Thesis Studio | src/pages/ThesisStudio.jsx / Partially implemented | Supabase Auth, RLS | tests/e2e-learning-integration.mjs |
| /projects/:id/workbench/:tool | EYLO Spaces, EYLO Skills, EYLO Interview Simulator, EYLO Workflow Builder, EYLO Automations, EYLO Studio, Methodology Coach, Research Ethics, Conference Hub, Smart Forms | src/pages/ProductWorkbench.jsx / Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented | Supabase Auth, RLS | tests/complete-products.test.mjs |
| /quiz-generator | EYLO Quiz Generator | src/pages/QuizGenerator.jsx / Partially implemented | Supabase Auth, RLS | tests/e2e-learning-integration.mjs |
| /radar | EYLO Research Radar | src/pages/OpportunityRadar.jsx / Partially implemented | Supabase Auth, RLS | tests/monitor-edge-provider-safety.test.mjs |
| /register | Account registration | src/pages/Register.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /research-gaps | Research Intelligence | src/pages/ResearchGaps.jsx / Partially implemented | Supabase Auth, RLS | tests/discovery-candidate-budget.test.mjs |
| /research-journey | Research journey | src/pages/ResearchJourney.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /researchers | Research Collaboration Matcher, Academic Supervisor | src/pages/Researchers.jsx / Partially implemented, Partially implemented | Supabase Auth, RLS | tests/researcher-shortlist.test.mjs |
| /reset-password | Password reset | src/pages/ResetPassword.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /roadmap | Development roadmap | src/pages/MasterDevelopmentRoadmap.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /search | EYLO Discover, Research Intelligence | src/pages/PublicDiscovery.jsx / Partially implemented, Partially implemented | Public browser smoke | tests/arxiv-feed.test.mjs |
| /settings | EYLO Export Center | src/pages/Settings.jsx / Partially implemented | Supabase Auth, RLS | tests/account-deletion-api.test.mjs |
| /start | Getting started | src/pages/GettingStarted.jsx / Needs acceptance | Public browser smoke | Manual verification pending |
| /study-planner | EYLO Study Planner | src/pages/StudyPlanner.jsx / Partially implemented | Supabase Auth, RLS | tests/notes-workspace.test.mjs |
| /time-tracker | Time Tracker | src/pages/TimeTracker.jsx / Partially implemented | Supabase Auth, RLS | tests/time-tracker-data.test.mjs |
| /tools | EYLO Spaces, EYLO Memory, EYLO Skills, EYLO Interview Simulator, EYLO Spreadsheets, EYLO Translate, EYLO Workflow Builder, EYLO Automations, EYLO Teams, EYLO Connect, EYLO Community, EYLO Studio, EYLO Admin Operations, EYLO Self-Healing, EYLO Feedback, Methodology Coach, Peer Review Workspace, Business Intelligence, Research Ethics, Conference Hub, Smart Forms, API & Developer Hub | src/pages/ProductTools.jsx / Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented | Supabase Auth, RLS | tests/complete-products.test.mjs |
| /tools/:tool | EYLO Spaces, EYLO Memory, EYLO Skills, EYLO Interview Simulator, EYLO Spreadsheets, EYLO Translate, EYLO Workflow Builder, EYLO Automations, EYLO Teams, EYLO Connect, EYLO Community, EYLO Studio, EYLO Admin Operations, EYLO Self-Healing, EYLO Feedback, Methodology Coach, Peer Review Workspace, Business Intelligence, Research Ethics, Conference Hub, Smart Forms, API & Developer Hub | src/pages/ProductTools.jsx / Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented, Partially implemented | Supabase Auth, RLS | tests/complete-products.test.mjs |
| /voice | Voice alias | src/App.jsx / Needs acceptance | Supabase Auth, RLS | Manual verification pending |
| /workspace/careers | EYLO Career | src/pages/Careers.jsx / Partially implemented | Supabase Auth, RLS | tests/career-plan.test.mjs |
| /workspace/literature-search | EYLO Discover | src/pages/Home.jsx / Partially implemented | Supabase Auth, RLS | tests/arxiv-feed.test.mjs |
| /workspace/search | EYLO Universal Search | src/pages/UniversalSearch.jsx / Partially implemented | Supabase Auth, RLS | tests/universal-search.test.mjs |

## Product inventory

| Product | Routes or embedded source | Baseline status | Source files found | Test files found |
|---|---|---|---|---|
| EYLO Life | /life, /life/goals, /habits | Partially implemented | 9/9 | 4/4 |
| EYLO Calendar | /calendar | Partially implemented | 4/4 | 3/3 |
| EYLO Notes | /notes | Partially implemented | 4/4 | 2/2 |
| EYLO Spaces | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 4/4 | 4/4 |
| EYLO Memory | /tools, /tools/:tool | Partially implemented | 4/4 | 4/4 |
| EYLO Notifications | /notifications | Partially implemented | 2/2 | 1/1 |
| EYLO Personal Dashboard | /home | Partially implemented | 3/3 | 1/1 |
| EYLO Learn | /learn | Partially implemented | 2/2 | 3/3 |
| EYLO Study Planner | /study-planner | Partially implemented | 3/3 | 2/2 |
| EYLO Flashcards | /flashcards | Partially implemented | 4/4 | 2/2 |
| EYLO Quiz Generator | /quiz-generator | Partially implemented | 3/3 | 3/3 |
| EYLO Skills | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 4/4 | 4/4 |
| EYLO Career | /workspace/careers, /labs/professional-path, /careers | Partially implemented | 12/12 | 4/4 |
| EYLO CV Builder | /cv-builder | Partially implemented | 4/4 | 2/2 |
| EYLO Interview Simulator | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 4/4 | 4/4 |
| EYLO Files | /files | Partially implemented | 3/3 | 1/1 |
| EYLO Create | /documents/new, /documents/:id | Partially implemented | 1/1 | 1/1 |
| EYLO Document Editor | /documents/new, /documents/:id | Partially implemented | 1/1 | 1/1 |
| EYLO Presentations | /pitchdeck | Partially implemented | 5/5 | 5/5 |
| EYLO Spreadsheets | /tools, /tools/:tool, /projects/:id/spreadsheet | Partially implemented | 4/4 | 4/4 |
| EYLO Universal Search | /workspace/search | Partially implemented | 4/4 | 1/1 |
| EYLO Translate | /tools, /tools/:tool | Partially implemented | 4/4 | 5/5 |
| EYLO Knowledge Graph | /knowledge-graph | Partially implemented | 4/4 | 2/2 |
| EYLO Agent | server/eyra-hybrid-memory-ranking.mjs | Partially implemented | 9/9 | 8/8 |
| EYLO Workflow Builder | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 4/4 | 4/4 |
| EYLO Automations | /tools, /tools/:tool, /projects/:id/workbench/:tool, /automations | Partially implemented | 6/6 | 4/4 |
| EYLO Research Radar | /radar | Partially implemented | 4/4 | 7/7 |
| EYLO Voice | /labs/voice | Partially implemented | 1/1 | 1/1 |
| EYLO Smart Import | src/components/library/ReferenceImportPreview.jsx | Partially implemented | 3/3 | 2/2 |
| EYLO AI Verification | src/lib/citation-verification.mjs | Partially implemented | 5/5 | 5/5 |
| EYLO Export Center | /account-deletion, /settings | Partially implemented | 4/4 | 5/5 |
| EYLO Teams | /tools, /tools/:tool, /collaboration/:tool | Partially implemented | 3/3 | 4/4 |
| EYLO Meetings AI | /meetings | Partially implemented | 3/3 | 5/5 |
| EYLO Connect | /tools, /tools/:tool, /collaboration/:tool | Partially implemented | 3/3 | 4/4 |
| EYLO Community | /tools, /tools/:tool, /collaboration/:tool | Partially implemented | 3/3 | 4/4 |
| EYLO Discover | /home, /search, /foryou, /discover, /workspace/literature-search | Partially implemented | 5/5 | 16/16 |
| EYLO Studio | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 4/4 | 4/4 |
| EYLO Activity History | /activity | Partially implemented | 1/1 | 1/1 |
| EYLO Admin Operations | /tools, /tools/:tool | Partially implemented | 3/3 | 4/4 |
| EYLO Feature Health | src/components/system/ServiceStatus.jsx | Partially implemented | 1/1 | 3/3 |
| EYLO Auto-Save | /notes | Partially implemented | 2/2 | 1/1 |
| EYLO Self-Healing | /tools, /tools/:tool | Partially implemented | 3/3 | 4/4 |
| EYLO Offline | /offline | Partially implemented | 3/3 | 4/4 |
| EYLO Accessibility | src/components/ProtectedRoute.jsx | Partially implemented | 2/2 | 1/1 |
| EYLO Onboarding | /home | Partially implemented | 3/3 | 1/1 |
| EYLO Feedback | /tools, /tools/:tool, /collaboration/:tool | Partially implemented | 3/3 | 4/4 |
| EYLO AI Workspace Command Center | src/components/eyra/EyraCommandCenter.jsx | Partially implemented | 2/2 | 2/2 |
| Evidence Ledger | /projects/:id | Partially implemented | 4/4 | 3/3 |
| Research Reproducibility Studio | src/components/projects/ReproducibilityReview.jsx | Partially implemented | 5/5 | 3/3 |
| Research Collaboration Matcher | /researchers, /labs/team, /academics, /find-researchers | Partially implemented | 5/5 | 2/2 |
| Academic Writing Assistant | /projects/:id | Partially implemented | 4/4 | 4/4 |
| Methodology Coach | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 3/3 | 4/4 |
| Peer Review Workspace | /tools, /tools/:tool, /collaboration/:tool | Partially implemented | 3/3 | 4/4 |
| Project Intelligence | /projects/:id | Partially implemented | 9/9 | 18/18 |
| Knowledge Timeline | /projects/:id | Partially implemented | 1/1 | 14/14 |
| Decision Workspace | /projects/:id/decisions | Partially implemented | 2/2 | 1/1 |
| Research-to-Product Studio | /projects/:id, /pitchdeck | Partially implemented | 4/4 | 15/15 |
| Research Intelligence | /home, /search, /research-gaps | Partially implemented | 9/9 | 19/19 |
| Thesis Studio | /projects/:id/thesis | Partially implemented | 4/4 | 3/3 |
| Experiment Lab | /projects/:id/research/:workspace | Partially implemented | 2/2 | 4/4 |
| Business Intelligence | /tools, /tools/:tool | Partially implemented | 3/3 | 4/4 |
| Literature Review Studio | /literature-review | Partially implemented | 7/7 | 5/5 |
| Citation Network | /knowledge-graph | Partially implemented | 3/3 | 2/2 |
| Research Ethics | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 3/3 | 4/4 |
| Scientific Figures | /labs/data | Partially implemented | 8/8 | 7/7 |
| Research Journal | /projects/:id/research/:workspace | Partially implemented | 2/2 | 3/3 |
| Academic Supervisor | /researchers, /meetings | Partially implemented | 4/4 | 1/1 |
| Conference Hub | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 4/4 | 4/4 |
| Publication Tracker | /projects/:id/research/:workspace | Partially implemented | 2/2 | 4/4 |
| Research Budget | /projects/:id/budget | Partially implemented | 4/4 | 3/3 |
| Smart Forms | /tools, /tools/:tool, /projects/:id/workbench/:tool | Partially implemented | 3/3 | 4/4 |
| Survey Analytics | /labs/data | Partially implemented | 4/4 | 5/5 |
| Data Catalog | /labs/data | Partially implemented | 7/7 | 5/5 |
| Project Templates | /projects | Partially implemented | 3/3 | 15/15 |
| Time Tracker | /time-tracker | Partially implemented | 2/2 | 1/1 |
| API & Developer Hub | /tools, /tools/:tool | Partially implemented | 3/3 | 4/4 |
| Institutional Portal | /institution | Partially implemented | 1/1 | 1/1 |
