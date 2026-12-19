# EYLO cost policy

EYLO development and deployment under this directive is limited to a strict additional budget of EUR 0. No paid plan, paid API credit, paid add-on, automatic billing, or charge-generating resource is to be activated.

## Owner approval required

The following require separate explicit owner approval even if a provider advertises a free tier:

- production database migrations;
- production or hosted service deployment;
- activation of Stripe live or test billing;
- enabling a paid or metered AI provider;
- changing an existing subscription or plan;
- enabling automatic renewal or billing.

## External services

| Service | Free-tier / zero-cost use | Commercial eligibility | Charges / limits | Free alternative | Current configuration |
|---|---|---|---|---|---|
| GitHub | Public/private repositories and GitHub Actions subject to published account and Actions limits. | Commercial use on GitHub Free is subject to GitHub terms and plan limits. | Actions minutes/storage, private-runner and over-limit usage; confirm current limits before runs. | Local Git and local test runners. | Version control and CI/CD; no paid runner or add-on. |
| Supabase | Free hosted project for eligible usage; local Supabase/Docker for development. | Supabase terms and free-project eligibility apply. | Database, bandwidth, auth, Storage, edge-function and pause limits can change. | Local PostgreSQL/Supabase/Docker. | Production project must not be changed without authorization. |
| Vercel | Hobby for eligible non-commercial projects; published Hobby limits apply. | Hobby is not for commercial use; commercial eligibility may require a paid plan. | Bandwidth/build/runtime/team and usage limits. | GitHub Pages/Cloudflare Pages for compatible static content. | Existing Vercel configuration; no deployment or plan change. |
| Cloudflare Pages / Workers | Evaluate only against current free terms and technical compatibility. | Verify current commercial and usage terms. | Requests, CPU, bandwidth and product limits. | GitHub Pages and static hosting. | No account/resource change. |
| OpenAI | Optional existing integration; no credits or spend authorized. | Commercial use only under provider terms and purchased/credited usage where required. | Metered API spend and quota. | Ollama/open-weight local inference. | Do not enable unless the provider is explicitly selected and owner-approved spending controls are in place. |
| Ollama/open-weight models | Local inference can have no API charge, subject to local compute/electricity and model licenses. | Model and redistribution terms vary (Qwen, Llama, Gemma, Mistral and others). | Hardware/RAM/disk/GPU resources; model licenses; no cloud metering assumed. | Other self-hosted runtimes. | No Ollama requirement installed or enabled unless locally available. |
| Stripe | Test-mode may be available on free account features, but account/product/fee terms differ. | Live payments require separate commercial approval and may incur transaction fees. | Transaction fees, account reserves and add-on charges. | Manual/no paid payment path; preserve disabled-state behavior. | Existing integration must remain inactive unless explicitly authorized. |
| DNS/subdomains/certificates | Use a free subdomain or provider current free HTTPS option. | Domain/registry terms and commercial eligibility vary. | Renewal, premium DNS, certificates or domain registration. | GitHub Pages HTTPS, provider-managed HTTPS. | No domain purchase or DNS change. |
| Scholarly/public APIs | Many public APIs are free but have rate limits and terms. | Provider terms vary. | Request limits, blocking, attribution and upstream changes. | Cached/local fixtures and public source links. | Existing optional providers; no new credentials purchased.

## Safeguards

- Never silently fall back to an externally metered provider.
- OpenAI/Stripe and other potentially metered integrations require explicit opt-in.
- Local AI must be clearly labeled as local and not publicly hosted unless separately deployed and authorized.
- Application code must fail closed or use a free/local fallback when configuration is absent.
- No repository automation may install or activate a paid plan.
- CI/CD use must stay within documented free limits and should avoid unnecessary matrix/rerun cost.
