import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createResearchRecord } from "../src/lib/research-records.mjs";
import { createDecisionDraft } from "../src/lib/decision-workspace.mjs";
import { buildProjectKnowledgeTimeline } from "../src/lib/project-knowledge-timeline.mjs";

const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("knowledge timeline joins dated project research records and decisions with source links", () => {
  const journal = { ...createResearchRecord("journal", id(1), "2026-11-02"), title: "Field note", observation: "Observation text stays in its source." };
  const experiment = { ...createResearchRecord("experiments", id(2), "2026-11-10"), title: "Pilot", hypothesis: "Test a measure", method: "Collect data", status: "running" };
  const publication = { ...createResearchRecord("publications", id(3), "2026-11-08"), title: "Manuscript", venue: "Journal" };
  const decision = { ...createDecisionDraft(id(4)), title: "Choose method", question: "Which design?", status: "decided", created_date: "2026-11-12T09:00:00.000Z", updated_date: "2026-11-13T09:00:00.000Z" };
  const project = { id: "project 1", updated_date: "2026-11-14T10:00:00Z", research_journal: [journal], experiment_records: [experiment], publication_records: [publication], decision_records: [decision] };
  const before = JSON.stringify(project);
  const timeline = buildProjectKnowledgeTimeline(project);
  assert.deepEqual(timeline.entries.map((entry) => entry.title), ["Choose method", "Pilot", "Manuscript", "Field note"]);
  assert.equal(timeline.entries[0].date, "2026-11-13");
  assert.equal(timeline.entries[0].href, "/projects/project%201/decisions");
  assert.ok(timeline.entries.some((entry) => entry.source === "Research Journal" && entry.href.endsWith("/research/journal")));
  assert.deepEqual(timeline.unavailable, []);
  assert.equal(JSON.stringify(project), before);
  assert.ok(timeline.entries.every((entry) => !Object.hasOwn(entry, "content") && !Object.hasOwn(entry, "observation")));
});

test("malformed source workspace is disclosed without discarding other timeline sources", () => {
  const journal = { ...createResearchRecord("journal", id(10), "2026-10-01"), title: "Valid entry", observation: "Text" };
  const result = buildProjectKnowledgeTimeline({ id: id(20), research_journal: [journal], experiment_records: [{ id: "bad" }] });
  assert.equal(result.entries.length, 1);
  assert.deepEqual(result.unavailable, ["Experiment Lab"]);
});

test("project Timeline tab renders the read-only source timeline", () => {
  const page = readFileSync(new URL("../src/pages/ProjectDetail.jsx", import.meta.url), "utf8");
  const component = readFileSync(new URL("../src/components/projects/ProjectKnowledgeTimeline.jsx", import.meta.url), "utf8");
  assert.match(page, /<ProjectKnowledgeTimeline project=\{project\} \/>/);
  assert.match(component, /Open source/);
  assert.match(component, /not an audit log/);
});
