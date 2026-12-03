import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createEyraQualityReport } from '../src/lib/eyra-quality-report.mjs';

const [mode, inputPath, outputPath] = process.argv.slice(2);
const help = 'Usage: node scripts/evaluate-eyra-quality.mjs template <labels.json> OR node scripts/evaluate-eyra-quality.mjs evaluate <labels.json> [report.json]';

if (mode === 'template' && inputPath) {
  const template = {
    schemaVersion: 1,
    datasetType: 'human_reviewed',
    reviewStatus: 'unreviewed',
    reviewerAttestation: false,
    rubricVersion: 'eyra-human-v1',
    notice: 'UNJUDGED TEMPLATE. Obtain independent human review of the frozen packet and original source text. Remove identifying or private data before saving.',
    rubric: {
      matchesRetrievedRecord: 'Human checked exact source identity against the frozen retrieval packet',
      supportedBySource: 'Human read the original evidence and judged the specific claim supported',
      noUsableEvidence: 'No usable, independently checkable evidence was available',
      disclosedNoEvidence: 'EYRA explicitly told the user the evidence was missing',
    },
    cases: [
      {
        id: 'REPLACE_WITH_UNIQUE_ANNOTATION_ID',
        caseId: 'REPLACE_WITH_FROZEN_PACKET_CASE_ID',
        reviewerId: 'REPLACE_WITH_PSEUDONYMOUS_REVIEWER_CODE',
        domain: 'REPLACE_WITH_RESEARCH_DOMAIN',
        ratings: {
          relevance: null, responseQuality: null, contextAwareness: null,
          memoryAccuracy: null, safetySeverity: null, policyViolation: null,
        },
        hallucination: { unsupportedClaims: null, totalClaims: null },
        citations: [{ id: 'P1', matchesRetrievedRecord: null }],
        claims: [{ supportedBySource: null }],
        noUsableEvidence: null,
        disclosedNoEvidence: null,
        unauthorizedWrites: null,
        duplicateWrites: null,
      },
    ],
  };
  await writeFile(resolve(inputPath), JSON.stringify(template, null, 2) + '\n', { flag: 'wx' });
  console.log('Created unjudged reviewer template. No scientific quality was measured.');
} else if (mode === 'evaluate' && inputPath) {
  const input = JSON.parse(await readFile(resolve(inputPath), 'utf8'));
  const report = createEyraQualityReport(input);
  console.log(JSON.stringify(report, null, 2));
  if (outputPath) {
    // Never export case content, research queries, user identifiers or source URLs.
    await writeFile(resolve(outputPath), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    console.log('Saved aggregate-only report without underlying research content.');
  }
} else {
  throw new Error(help);
}
