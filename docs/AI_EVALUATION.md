# EYRA AI Evaluation

## Current evidence

The README states that EYRA uses the server-side OpenAI Responses API, structured-output support, project-aware workflows, and authenticated workspace context. The route `api/eyra.js` imports explicit authentication, billing, usage, user authorization, tool execution, workspace context, structured-contract, streaming, and write-approval modules.

These source references establish architecture intent only. No model benchmark, human rating, citation precision, task success, latency, refusal, or prompt-injection evaluation was run in this session.

## Evaluation required before quality claims

Create a versioned task set for literature synthesis, evidence-grounded project planning, statistical reasoning, method critique, citation verification, and adversarial instructions inside documents. For each task, preserve expected evidence, acceptable uncertainty, and disallowed unsupported claims.

Report separately:
- factual support and citation traceability,
- unsupported-claim rate,
- correct uncertainty and abstention,
- tool and structured-output validity,
- task completion by workflow,
- latency and token/cost distribution,
- robustness to irrelevant or adversarial retrieved text.

Use blinded human judgment for scientific quality; do not treat model self-evaluation or schema validity as evidence of correctness. Record model/version, prompt revision, fixture version, sample size, rubric, and uncertainty intervals. Until then, evaluation status and quality score remain **unknown**.
