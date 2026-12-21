<div align="center">
  <a href="https://eyloai.vercel.app/">
    <img src="public/brand/eylo-identity-logo.svg" alt="EYLO" width="420">
  </a>

  <h1>EYLO</h1>
  <p><strong>From questions to clarity. From knowledge to action.</strong></p>
  <p>A connected research, learning and productivity workspace for students, academics and researchers.</p>
  <p>
    <a href="https://eyloai.vercel.app/">Explore EYLO</a> ·
    <a href="https://eyloai.vercel.app/discover">Discover research</a> ·
    <a href="https://eyloai.vercel.app/company">About EYLO</a> ·
    <a href="https://eyloai.vercel.app/contact">Contact</a>
  </p>
</div>

---

## Founder, ownership & citation

EYLO and EYRA originate from the project vision of [@panagiotagrosdouli](https://github.com/panagiotagrosdouli), the founder and owner of this repository.

Copyright © 2026 panagiotagrosdouli. All rights reserved in original material to the extent owned by the rights holder. See the [founder attribution and intellectual property notice](COPYRIGHT.md) for scope and third-party rights.

**Proprietary material — all legally held rights reserved.** See [LICENSE](LICENSE) for restrictions on unauthorized reuse and applicable legal exceptions. This public repository is not generally licensed as open source.

If you reference EYLO in research, publications, or software documentation, please cite the project using [CITATION.cff](CITATION.cff). Citation does not grant reuse permission.

## What is EYLO?

Research rarely ends with finding a paper. It involves understanding evidence, connecting ideas, learning new concepts, finding collaborators and turning questions into meaningful work.

EYLO brings these activities into one connected environment. It combines scholarly discovery, AI-assisted reasoning through **EYRA**, and a private workspace for organizing knowledge and managing projects.

Our goal is to make the journey from curiosity to a source-backed next step more accessible, organized and transparent.

## The EYLO ecosystem

| Area | Explore |
| --- | --- |
| **Research** | Scholarly discovery, literature reviews, research gaps, a personal knowledge graph and research data analysis. |
| **People & opportunities** | Researcher and institution discovery, academic career and PhD search, and funding exploration. |
| **Library & knowledge** | Saved papers, notes, files, documents and ideas, organized around your research. |
| **Project workspace** | Projects, tasks, milestones, research records, decisions, thesis writing and research budgets. |
| **Learning** | Study planning, learning workspaces, flashcards and quizzes. |
| **Personal productivity** | Calendar, time tracking, goals, habits and notifications. |
| **Collaboration** | Meeting and collaboration tools designed to support connected work. |
| **EYRA** | AI-assisted analysis, research planning and context-aware workspace workflows. |

These are product areas represented in the repository, not a guarantee of full production availability. Some tools are embedded in other workspaces, require an account or plan, or depend on configured providers. See [development status](#development-status).

### Start exploring

Public entry points do not require an EYRA subscription or a workspace account:

- [Research discovery](https://eyloai.vercel.app/discover) — explore scholarly records.
- [Researchers](https://eyloai.vercel.app/academics) — find researchers and institutions.
- [Academic opportunities](https://eyloai.vercel.app/careers) — explore career and PhD opportunities.

[Create a workspace](https://eyloai.vercel.app/register) to access personal collections and authenticated tools. Funding search, saving records and EYRA workspace actions require authentication; feature access also depends on service availability and entitlements.

## Meet EYRA

<div align="center">
  <img src="public/brand/eyra-identity-light.webp" alt="EYRA — The Intelligence Behind EYLO" width="480">
</div>

EYRA is EYLO's AI-assisted research and workspace layer. Its purpose is to help users interpret available context, ask better questions, compare evidence and plan their next actions.

The implementation uses the OpenAI Responses API through authenticated server-side endpoints, with structured outputs and scoped workspace tools. Action permissions and review boundaries are part of the design. AI-generated interpretations and proposed actions must be reviewed by users; a suggested action is not evidence that it has been executed.

Learn more in the [EYRA architecture](docs/EYRA_AGENT_ARCHITECTURE.md) and [action permission matrix](docs/EYRA_ACTION_PERMISSION_MATRIX.md).

## Evidence and scientific integrity

EYLO connects scholarly metadata from OpenAlex, arXiv, Europe PMC, Crossref and Semantic Scholar. Discovery groups and deduplicates results and provides links back to source records. Researcher discovery uses OpenAlex; official US funding records come from Grants.gov.

Our design principles:

- Keep retrieved evidence, AI inference and uncertainty distinguishable.
- Preserve source links and bibliographic provenance where available.
- Treat citation counts as context, not as a measure of scientific quality.
- Make missing or unavailable sources visible rather than imply complete coverage.
- Keep user-owned workspace records subject to authentication and access controls.

EYLO is a research aid, not a systematic-review protocol, a substitute for scientific judgment or a guarantee of complete literature or funding coverage. Verify citations, full-text claims, funding eligibility and AI outputs at their original sources.

## Development status

**EYLO is under active development.** Public entry points are published, but the latest documented platform verification (14–15 December 2026) records a **NO-GO** decision for full release readiness. The product inventory tracks 77 product entries as partial at that checkpoint; this does not mean 77 independently completed or production-verified products.

Remaining work includes hosted database reconciliation, isolated staging and two-account access-control testing, provider reliability, billing and entitlement acceptance, CI verification and researcher-led evaluation.

- [Latest dated product verification (14–15 December 2026)](docs/integration/verification-20261214.md)
- [Launch readiness gate](docs/LAUNCH_READINESS_GATE.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Discovery evaluation protocol](docs/DISCOVERY_EVALUATION.md)

Provider availability and metadata quality affect search results. The Research Data Lab processes CSV contents in browser memory; optional file metadata may be synced to the authenticated catalog. Scheduled monitoring, institution analytics, AI and billing depend on server configuration. No claim is made about scientific benchmark performance, institutional adoption or commercial readiness.

## Technical architecture

```mermaid
flowchart LR
    U[User] --> W[React workspace]
    W --> S[Supabase Auth and Postgres]
    W --> A[Vercel API functions]
    A --> R[Scholarly providers]
    A --> E[OpenAI Responses API]
    A --> F[Grants.gov]
    A --> B[Stripe]
    A --> S
```

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, React Router, Tailwind CSS, TanStack Query |
| Authentication & data | Supabase Auth, PostgreSQL, row-level security |
| AI | OpenAI Responses API, server-side orchestration and structured outputs |
| Discovery | Same-origin scholarly retrieval gateway, with local/development fallback |
| Funding | Authenticated API backed by Grants.gov |
| Billing | Stripe Checkout, verified webhooks and server-controlled entitlements |
| Hosting | Vercel and serverless functions |
| Quality | Node test runner, TypeScript checks, ESLint, browser E2E and GitHub Actions |

### Repository layout

| Directory | Purpose |
| --- | --- |
| [`src/`](src/) | Application UI, workspace routes and client logic |
| [`api/`](api/) | Vercel API entry points |
| [`server/`](server/) | Server-side integrations and application logic |
| [`supabase/`](supabase/) | Database migrations and security contracts |
| [`tests/`](tests/) | Automated regression and browser tests |
| [`docs/`](docs/) | Architecture, evaluation, security and release documentation |
| [`scripts/`](scripts/) | Development, verification and release tooling |

## Getting started for developers

Use Node.js 24.24.0 from `.nvmrc` and npm. Authenticated functionality requires Supabase. See the [upgrade and verification report](docs/release/full-update-20261221.md) for local test coverage and outstanding release gates.

```bash
git clone https://github.com/panagiotagrosdouli/eyloai.git
cd eyloai
cp .env.example .env.local
npm ci
npm run dev
```

Set the public browser configuration in `.env.local`:

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

See [`.env.example`](.env.example) for server-side configuration. Never expose OpenAI, Stripe, cron or Supabase service-role secrets through `VITE_*` variables.

During development, same-origin `/api/*` requests are handled by the repository's Vercel API handlers and aliases. Server credentials remain in the Node process. Missing credentials may make dependent features unavailable. `npm run preview` serves only the static production build.

### Validation

```bash
npm run check
```

This runs import checks, type checking, lint, Node tests and the production build. For configuration and deployment checks:

```bash
npm run config:check
npm run release:probe -- https://eyloai.vercel.app
```

The configuration check reports missing variable names without printing secret values. The release probe checks deployment identity, capabilities and a scholarly query. Passing local checks does not replace hosted acceptance.

See [production troubleshooting](docs/PRODUCTION_TROUBLESHOOTING.md) and [release readiness](docs/PRODUCTION_READINESS.md).

## Roadmap

The next priorities are reliable discovery and citation verification, stronger EYRA action safeguards, connected research and learning workflows, privacy and cross-account isolation, and independently reviewed product readiness. Scientific evaluation, accessible design and dependable execution take priority over unsupported feature claims.

See the [master roadmap](docs/EYLO_MASTER_ROADMAP.md) for the broader direction.

## Contributing & collaboration

Changes should improve user value, evidence integrity, accessibility and maintainability. Keep pull requests focused, explain the user problem, include loading, empty and error states, and run the relevant validation checks.

EYLO welcomes conversations about research technology, academic collaboration, AI engineering and product design. The [company site](https://eyloai.vercel.app/company) provides information about the project; the [contact page](https://eyloai.vercel.app/contact) is a starting point for collaboration. Expressions of interest are not advertised job vacancies.

For security vulnerabilities, use the private reporting process in [SECURITY.md](SECURITY.md), not a public issue containing sensitive details.

---

<div align="center">
  <strong>EYLO — Make knowledge easier to navigate.</strong>
  <br>
  <a href="https://eyloai.vercel.app/">eyloai.vercel.app</a>
</div>

## Hosted acceptance

The release decision remains NO-GO. A green GitHub status alone cannot establish Preview availability. See the [staging setup, rollback and 77-product matrix](docs/release/hosted-acceptance-20261221.md).

## Acceptance status

Production remains blocked. Review the current [product matrix and prerequisites](docs/release/continuation-20261221.md) before testing.
