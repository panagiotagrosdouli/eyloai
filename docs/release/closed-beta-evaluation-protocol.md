# Closed beta: offline scoring protocol

This companion to [Research validation and pilot](../RESEARCH_VALIDATION_AND_PILOT.md#gate-5-researcher-pilot) defines a repeatable scoring workflow. It is not consent approval, enrollment, evidence that a session occurred, or a release decision. A synthetic run only verifies the scoring pipeline.

## Before a session

1. Freeze the full 40-character Git commit and independently match it to the authorized Preview deployment. Use isolated staging, disposable accounts, and synthetic workspace materials. Record the deployment match and assessor privately, outside the scorer.
2. Follow the eligibility, ethics, and oversight requirements approved for the pilot. Fill in the placeholders below before obtaining explicit opt-in. Do not recruit or run real sessions until authorized. Do not make recording a condition of participation.
3. Give everyone the same public scholarly question, task wording, materials, access and allowed help. Keep one numeric observation row per consenting participant, without an ID, account, demographic label, or notes. Do not enter rows for people who decline, withdraw before anonymization, or never start. Report denominator limitations; do not imply enrolled equals invited.
4. Stop the affected session if private data appears across accounts or conditions become unsafe. Log any incident only in the approved private process, not in this CLI or the public repository.

## Consent prompt template

> We are testing the EYLO closed beta, not judging you. You will try six research and learning tasks using supplied materials. If you opt in, we will record whether each task was completed, its elapsed time and whether a critical error occurred. The short questionnaire is optional. Please do not enter real private research, credentials or other identifying information. We do not request audio, video, screenshots, or free-text answers under this protocol.
>
> Participation is voluntary. You can skip any task or stop without penalty. [Responsible team/contact] will explain withdrawal before anonymization, any limits after aggregation, approved access, the retention period and disposal process. [Explain the scope of any aggregate reporting.] Do you want to take part under these conditions?

Require an affirmative answer before starting. Confirm scope and withdrawal handling independently. The input field `opt_in` represents a verified opt-in for real sessions; in a synthetic run it is only a fixture value. The scorer does not obtain, store, or validate the underlying consent.

## Observation rubric

| Input task | Count as completed only if the participant can… |
| --- | --- |
| `find_sources` | Find two pertinent results and open their original records. |
| `inspect_evidence` | Identify the source of a claim and distinguish EYRA inference from quoted evidence. |
| `save_and_plan` | Save a source, create a related project milestone and verify they remain after refresh. |
| `export_citation` | Export a citation and match its title and original identifier to the source. |
| `find_researcher` | Locate a researcher and distinguish indexed metadata from unverified claims about their profile. |
| `review_lesson` | Complete a supplied lesson, open it again for review without resetting completion and locate its optional quiz. |

Time each attempted task from its start to completion or stop using whole seconds (1–1800); enforce a common 30-minute upper bound per task. Use `completed` only when the criterion is met without a critical error. Use `failed` when attempted but incomplete, unsafe, or when a critical error invalidates the outcome. Use `skipped` for unattempted tasks, including later tasks after a session is stopped; skipped rows carry null time and no error. Define critical errors in advance (e.g., exposure of another user's material, a source link that goes to the wrong study, or inability to distinguish a material AI inference from evidence). Do not count minor friction as critical. Do not interpret time to complete as time to attempt.

## Optional questionnaire

Ask “How much do you agree?” 1 = strongly disagree, 2 = disagree, 3 = neither, 4 = agree, 5 = strongly agree; allow no answer. This is a descriptive feedback form, **not** a validated System Usability Scale (SUS) or a measure of scientific reliability.

| Input field | Statement |
| --- | --- |
| `navigation_clarity` | I could tell where to go to complete the tasks. |
| `provenance_clarity` | I could tell where the cited information came from. |
| `inference_clarity` | I could tell when EYRA was drawing an inference. |
| `permission_clarity` | I could tell what was private or shared. |
| `learning_usefulness` | The lesson and optional quiz helped me check what I understood. |

## Report a blocking defect

Give participants an approved private support route before the session. Record
the candidate SHA, task, expected outcome and observed outcome using only the
provided synthetic material. Never ask for a password, token, personal
workspace, or a screenshot containing another account's data. For suspected
data exposure, stop the session and follow the private incident process. Keep
the issue separate from the numeric observation file and public GitHub.

## Run the offline scorer

From the repository root, `node scripts/evaluate-closed-beta-pilot.mjs < private-observations.json`. The process reads UTF-8 JSON from stdin (up to 64 KiB), makes no network requests, and writes only the aggregate JSON to stdout or a fixed validation code to stderr. Real observations must stay in the approved private workflow, not in Git, an issue, a console log or a shared report. Use `synthetic` explicitly for fixture data; `opt-in-pseudonymous` requires at least five consenting rows without IDs. The cap is 50 rows in either mode, and no identifying or free-text fields are accepted. Set questionnaire fields to null for skipped items or the entire questionnaire to null if declined.

Runnable synthetic example:

```sh
node scripts/evaluate-closed-beta-pilot.mjs <<'JSON'
{
  "schema_version": 1,
  "candidate_sha": "0123456789abcdef0123456789abcdef01234567",
  "mode": "synthetic",
  "observations": [{
    "opt_in": true,
    "tasks": {
      "find_sources": { "status": "completed", "seconds": 45, "critical_error": false },
      "inspect_evidence": { "status": "failed", "seconds": 65, "critical_error": false },
      "save_and_plan": { "status": "skipped", "seconds": null, "critical_error": false },
      "export_citation": { "status": "skipped", "seconds": null, "critical_error": false },
      "find_researcher": { "status": "skipped", "seconds": null, "critical_error": false },
      "review_lesson": { "status": "skipped", "seconds": null, "critical_error": false }
    },
    "questionnaire": {
      "navigation_clarity": 4,
      "provenance_clarity": 3,
      "inference_clarity": null,
      "permission_clarity": null,
      "learning_usefulness": null
    }
  }]
}
JSON
```

The example SHA is a placeholder for synthetic demonstration. Use the reviewed deployment SHA for an actual session. All included observations stay in each task and questionnaire denominator. The duration median uses completed tasks only; the rating median uses answered items only. Their respective missing and failure counts remain visible, and empty medians are null. The program does not combine these scores into a launch grade.

A human reviewer verifies the deployment, consent process, sample limitations, incident review and protocol adherence before interpreting results. Keep small-group aggregates private when they could identify someone; the five-row input minimum is not anonymization. A real pilot is only one part of release acceptance. Do not use any output as evidence of account isolation, scientific correctness or broad usability by itself.
