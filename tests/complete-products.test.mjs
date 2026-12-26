import test from "node:test";
import assert from "node:assert/strict";
import { PRODUCT_TOOLS } from "../src/lib/product-registry.mjs";
import { PRODUCT_DESTINATIONS, PROJECT_DESTINATIONS, productNames, projectDestination } from "../src/lib/product-destinations.mjs";
import { DIRECTORY, resolveDirectoryTool } from "../src/lib/product-directory.mjs";
import {
  WORKBENCH_TOOLS,
  createWorkbenchRecord,
  readWorkbench,
  validateWorkbenchRecord,
  workbenchPatch,
  parseFormDefinition,
  validateFormAnswers,
  previewWorkbenchRecord,
} from "../src/lib/product-workbench.mjs";
import {
  blankSheet,
  validateSheet,
  importSheetCsv,
  evaluateSheetCell,
  sheetCsv,
  searchCanonicalMemory,
  searchCanonicalMemoryPage,
  runRecoveryChecks,
  createPersonalToken,
} from "../src/lib/product-utilities.mjs";
import {
  createResearchRecord,
  exportResearchRecords,
  importResearchRecords,
} from "../src/lib/research-records.mjs";
import {
  encryptOfflineSnapshot,
  decryptOfflineSnapshot,
  validateOfflineSnapshot,
  clearOfflineVaults,
  OFFLINE_PREFIX,
} from "../src/lib/offline-vault.mjs";
const project = "10000000-0000-4000-8000-000000000001";
const record = (tool) => {
  const row = {
    ...createWorkbenchRecord(tool),
    title: "User authored fixture",
  };
  const values = {
    spaces: { project_ids: [project] },
    skills: {
      baseline: "1",
      current: "3",
      target: "4",
      practice: "Two supplied practice sessions",
    },
    interview: {
      role: "Research role",
      question: "Explain your evidence",
      answer: "My supplied answer",
      seconds: "30",
    },
    workflows: { steps: "Review sources\n\nDraft methods" },
    studio: { purpose: "Explain methods", content: "User authored text" },
    methodology: {
      question: "What changed?",
      approach: "Describe supplied measurements",
    },
    ethics: {
      retention: "Delete identifiable data after the consented period",
    },
    conferences: {
      website: "https://example.org/official-fixture",
      date: "2026-12-05",
      deadline: "2026-12-01",
    },
    forms: { definition: "Name | text | required\nCount | number | optional" },
  };
  return { ...row, ...values[tool] };
};

test("canonical 77-product inventory has unique discoverable destinations", () => {
  assert.equal(PRODUCT_DESTINATIONS.length, 77);
  assert.deepEqual(
    PRODUCT_DESTINATIONS.map(([id]) => id),
    Array.from({ length: 77 }, (_, index) => index + 1),
  );
  assert.equal(new Set(PRODUCT_DESTINATIONS.map(([, name]) => name)).size, 77);
  for (const [id, name, slug] of PRODUCT_DESTINATIONS) {
    assert.match(slug, /^[a-z0-9-]+$/);
    const matches = DIRECTORY.filter(item => item.slug === slug);
    assert.ok(matches.length > 0, `PDT-${String(id).padStart(3, "0")} ${name} must be discoverable`);
    assert.ok(resolveDirectoryTool(slug), `${name} must resolve from the directory`);
    assert.ok(productNames(slug).includes(name), `${name} must be searchable by its canonical name`);
  }
  for (const destination of PROJECT_DESTINATIONS) {
    assert.ok(resolveDirectoryTool(destination.slug), `${destination.title} must resolve from the directory`);
    assert.match(projectDestination(destination.slug, project), new RegExp(`^/projects/${project}`));
  }
});

test("all22 requested product identities have a unique reachable work category", () => {
  assert.equal(PRODUCT_TOOLS.length, 22);
  assert.equal(new Set(PRODUCT_TOOLS.map((p) => p.id)).size, 22);
  assert.deepEqual(
    PRODUCT_TOOLS.map((p) => p.id),
    [
      4, 5, 12, 15, 20, 22, 25, 32, 34, 35, 37, 39, 42, 43, 46, 52, 53, 61, 64,
      68, 71, 76,
    ],
  );
});
for (const tool of Object.keys(WORKBENCH_TOOLS))
  test(`${tool}: bounded private record roundtrip and meaningful preview`, () => {
    const row = record(tool);
    validateWorkbenchRecord(tool, row);
    const doc = { version: 1, records: [row] };
    assert.equal(
      readWorkbench({ product_workbench: { [tool]: doc } }, tool).records[0].id,
      row.id,
    );
    assert.ok(
      previewWorkbenchRecord(tool, row, { [project]: "Owned project" }).length >
        0,
    );
    const prior = { product_workbench: { other: { preserved: true } } };
    assert.equal(
      workbenchPatch(prior, tool, doc).product_workbench.other.preserved,
      true,
    );
    assert.throws(
      () =>
        readWorkbench(
          {
            product_workbench: { [tool]: { version: 1, records: [row, row] } },
          },
          tool,
        ),
      /Duplicate/,
    );
  });
test("method planning, ethics approval references and conference dates do not fabricate acceptance", () => {
  assert.match(
    previewWorkbenchRecord("methodology", {
      ...record("methodology"),
      objective: "causal",
    }),
    /do not establish causation/,
  );
  assert.throws(() =>
    validateWorkbenchRecord("ethics", {
      ...record("ethics"),
      participants: "yes",
      consent: "not_applicable",
    }),
  );
  assert.throws(() =>
    validateWorkbenchRecord("ethics", {
      ...record("ethics"),
      approval: "approved",
    }),
  );
  assert.throws(() =>
    validateWorkbenchRecord("ethics", {
      ...record("ethics"),
      reference: "https://secret:password@example.org",
    }),
  );
  assert.throws(() =>
    validateWorkbenchRecord("conferences", {
      ...record("conferences"),
      deadline: "2026-12-10",
    }),
  );
  assert.throws(() =>
    validateWorkbenchRecord("conferences", {
      ...record("conferences"),
      date: "2026-02-30",
    }),
  );
  assert.throws(() =>
    validateWorkbenchRecord("skills", { ...record("skills"), current: "6" }),
  );
  assert.throws(() =>
    validateWorkbenchRecord("workflows", {
      ...record("workflows"),
      steps: Array(21).fill("Task").join("\n"),
    }),
  );
});
test("private forms validate required, numeric/date types, definition stability and answer identity", () => {
  const definition =
    "Name | text | required\nCount | number | required\nDay | date | optional";
  assert.equal(parseFormDefinition(definition).length, 3);
  assert.deepEqual(
    validateFormAnswers(definition, {
      field_0: "Alice",
      field_1: "1.5",
      field_2: "2026-11-13",
    }),
    { field_0: "Alice", field_1: "1.5", field_2: "2026-11-13" },
  );
  for (const answers of [
    { field_1: "1" },
    { field_0: "A", field_1: "Infinity" },
    { field_0: "A", field_1: "2", field_2: "2026-02-30" },
  ])
    assert.throws(() => validateFormAnswers(definition, answers));
  assert.throws(() => parseFormDefinition("Same\nSame"));
  const row = record("forms");
  assert.throws(() =>
    validateWorkbenchRecord("forms", {
      ...row,
      responses: [
        { id: crypto.randomUUID(), definition: "Other", answers: {} },
      ],
    }),
  );
});
test("workbook safe aggregates, cycles, invalid references and unsupported scripts", () => {
  const sheet = {
    version: 1,
    title: "Values",
    headers: ["A", "B", "C"],
    rows: [
      ["0.1", "2", "=SUM(B1:B2)"],
      ["0.2", "3", "=AVERAGE(B1:B2)"],
      ["=SUM(A1:A2)", "=MAX(B1:B2)", "=MIN(B1:B2)"],
    ],
  };
  validateSheet(sheet);
  assert.equal(evaluateSheetCell(sheet, 0, 2), "5");
  assert.equal(evaluateSheetCell(sheet, 1, 2), "2.5");
  assert.equal(evaluateSheetCell(sheet, 2, 1), "3");
  assert.equal(evaluateSheetCell(sheet, 2, 2), "2");
  sheet.rows[0][0] = "=SUM(A1:A2)";
  assert.equal(evaluateSheetCell(sheet, 0, 0), "#CYCLE!");
  sheet.rows[0][0] = "=SUM(A1:A99)";
  assert.equal(evaluateSheetCell(sheet, 0, 0), "#REF!");
  sheet.rows[0][0] = '=fetch("https://example.org")';
  assert.equal(evaluateSheetCell(sheet, 0, 0), "#FORMULA!");
  sheet.rows[0][0] = "text";
  sheet.rows[0][2] = "=SUM(A1:A2)";
  assert.equal(evaluateSheetCell(sheet, 0, 2), "#VALUE!");
});
test("workbook CSV imports preserve quoted content and exports protect formulas", () => {
  const sheet = importSheetCsv(
    'Label,Value\n"comma, quote""",2\n=HYPERLINK(x),3',
  );
  assert.equal(sheet.rows[0][0], 'comma, quote"');
  assert.ok(sheetCsv(sheet).includes('"\'=HYPERLINK(x)"'));
  assert.throws(() => validateSheet({ ...blankSheet(), headers: ["A", "A"] }));
  assert.throws(() =>
    validateSheet({ ...blankSheet(), rows: [["mismatched"]] }),
  );
  assert.throws(() => importSheetCsv("A\n" + Array(101).fill("1").join("\n")));
});
test("canonical memory requires all query words and retains exact source identity", () => {
  const source = [
    {
      id: "note-id",
      title: "Methods",
      text: "A supplied uncertainty observation",
      kind: "Note",
      href: "/notes?focus=note-id",
    },
  ];
  assert.equal(
    searchCanonicalMemory("supplied uncertainty", source)[0].href,
    source[0].href,
  );
  assert.equal(searchCanonicalMemory("supplied invented", source).length, 0);
  assert.equal(searchCanonicalMemory("", source).length, 0);
});
test("canonical memory excerpts retain literal late matches and bounded original context", () => {
  const text = "intro ".repeat(200) + "C++ (trial) result" + " conclusion".repeat(100);
  const row = { id: "n", title: "Methods", text, kind: "Note", href: "/notes?focus=n" };
  const result = searchCanonicalMemory("c++ (trial)", [row])[0];
  assert.ok(result.snippet.includes("C++ (trial) result"));
  assert.ok(result.snippet.startsWith("…"));
  assert.ok(result.snippet.endsWith("…"));
  assert.ok(result.snippet.length <= 600);
  assert.equal(result.href, row.href);
  assert.ok(text.includes(result.snippet.slice(1, -1)));
  assert.equal(searchCanonicalMemory("methods", [{ ...row, text: "Short source" }])[0].snippet, "Short source");
});
test("read-only recovery retries transient responses and rejects HTML200", async () => {
  const calls = [];
  let count = 0;
  const results = await runRecoveryChecks(async (path, options) => {
    calls.push({ path, options });
    if (path.includes("capabilities") && ++count < 2)
      return new Response("{}", { status: 503 });
    return path.includes("capabilities")
      ? Response.json({ ai: false })
      : new Response("<html/>", { headers: { "content-type": "text/html" } });
  });
  assert.equal(results[0].attempts, 2);
  assert.equal(results[0].status, "responding");
  assert.equal(results[1].status, "failed");
  assert.equal(results[1].attempts, 3);
  assert.ok(calls.every((c) => !c.options.method && !c.options.body));
});
test("personal tokens are unpredictable secrets with only a SHA-256 digest for persistence", async () => {
  const a = await createPersonalToken(),
    b = await createPersonalToken();
  assert.match(a.raw, /^eylo_pat_[a-f0-9]{64}$/);
  assert.match(a.hash, /^[a-f0-9]{64}$/);
  assert.notEqual(a.raw, b.raw);
  assert.notEqual(a.hash, a.raw);
});
test("encrypted offline snapshot roundtrip, wrong passphrase, tampering and owner substitution", async () => {
  const snapshot = {
    owner_id: project,
    notes: [
      {
        user_id: project,
        data: {
          title: "Private offline title",
          content: "confidential canary",
        },
      },
    ],
    projects: [],
    created_at: "2026-11-13",
  };
  const vault = await encryptOfflineSnapshot(
    snapshot,
    "Long private passphrase",
  );
  assert.equal(JSON.stringify(vault).includes("confidential"), false);
  assert.deepEqual(
    await decryptOfflineSnapshot(vault, "Long private passphrase"),
    snapshot,
  );
  await assert.rejects(() =>
    decryptOfflineSnapshot(vault, "Different passphrase"),
  );
  await assert.rejects(() =>
    decryptOfflineSnapshot(
      { ...vault, owner_id: "other-owner" },
      "Long private passphrase",
    ),
  );
  await assert.rejects(() =>
    decryptOfflineSnapshot(
      { ...vault, ciphertext: "bad" },
      "Long private passphrase",
    ),
  );
  assert.throws(() =>
    validateOfflineSnapshot({
      ...snapshot,
      notes: [{ user_id: "foreign", data: {} }],
    }),
  );
  await assert.rejects(() => encryptOfflineSnapshot(snapshot, "short"));
});
test("signout cache clearing targets only encrypted EYLO snapshots", () => {
  const map = new Map([
    [OFFLINE_PREFIX + "owner", "cipher"],
    ["other-app", "keep"],
  ]);
  const storage = {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i],
    removeItem: (key) => map.delete(key),
  };
  clearOfflineVaults(storage);
  assert.equal(map.has("other-app"), true);
  assert.equal(map.size, 1);
});

test("operation retry metadata survives reload without storing source text or crossing accounts", async () => {
  const { pendingProductOperation, verifyProductOperationResult } =
    await import("../src/lib/product-operation-recovery.mjs");
  const saved = new Map(),
    storage = {
      getItem: (key) => saved.get(key) || null,
      setItem: (key, value) => saved.set(key, value),
    };
  const source = {
    id: crypto.randomUUID(),
    title: "Private canary title",
    steps: "Private canary steps",
  };
  const owner = "00000000-0000-4000-8000-000000000001";
  const first = await pendingProductOperation(
      storage,
      owner,
      project,
      "workflows",
      source,
    ),
    retry = await pendingProductOperation(
      storage,
      owner,
      project,
      "workflows",
      source,
    );
  assert.equal(first.id, retry.id);
  assert.equal(first.expectedTasks, 1);
  assert.equal(retry.expectedTasks, 1);
  assert.equal([...saved.values()].join("").includes("Private canary"), false);
  await assert.rejects(
    () =>
      pendingProductOperation(storage, owner, project, "workflows", {
        ...source,
        steps: "Changed step",
      }),
    /different draft/,
  );
  const other = await pendingProductOperation(
    storage,
    "00000000-0000-4000-8000-000000000002",
    project,
    "workflows",
    source,
  );
  assert.notEqual(first.id, other.id);
  assert.throws(() => verifyProductOperationResult("workflows", first, {}));
  assert.throws(() =>
    verifyProductOperationResult("workflows", first, {
      id: first.id,
      task_ids: [],
    }),
  );
  assert.doesNotThrow(() =>
    verifyProductOperationResult("workflows", first, {
      id: first.id,
      task_ids: [crypto.randomUUID()],
    }),
  );
});
test("workbook evaluation stops excessive dependency chains instead of freezing the editor", () => {
  const sheet = {
    version: 1,
    title: "Bounded chain",
    headers: Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i)),
    rows: Array.from({ length: 100 }, () => Array(12).fill("")),
  };
  for (let index = 0; index < 1199; index++) {
    const next = index + 1;
    const ref =
      String.fromCharCode(65 + (next % 12)) + (Math.floor(next / 12) + 1);
    sheet.rows[Math.floor(index / 12)][index % 12] = `=SUM(${ref}:${ref})`;
  }
  sheet.rows[99][11] = "1";
  validateSheet(sheet);
  assert.equal(evaluateSheetCell(sheet, 0, 0), "#BUDGET!");
  assert.equal(evaluateSheetCell(sheet, 99, 11), "1");
});
test("unrecognized prototype names cannot select a workbench product", () => {
  for (const tool of ["__proto__", "constructor", "toString"])
    assert.throws(() => readWorkbench({}, tool), /Unknown product/);
});


test("spreadsheet formulas support scientific notation and chained small values", () => {
  const sheet = {
    ...blankSheet(),
    rows: [
      ["1e-8", "2e-8", "=SUM(A1:B1)"],
      ["=AVERAGE(C1:C1)", "=MIN(A1:B1)", "=MAX(A1:B1)"],
      ["1e309", "=SUM(A3:A3)", ""],
    ],
  };
  assert.ok(Math.abs(Number(evaluateSheetCell(sheet, 0, 2)) - 3e-8) < 1e-20);
  assert.equal(evaluateSheetCell(sheet, 1, 0), evaluateSheetCell(sheet, 0, 2));
  assert.equal(evaluateSheetCell(sheet, 1, 1), "1e-8");
  assert.equal(evaluateSheetCell(sheet, 1, 2), "2e-8");
  assert.equal(evaluateSheetCell(sheet, 2, 1), "#VALUE!");
});

test("CSV export neutralizes leading line feed spreadsheet injection", () => {
  const sheet = { ...blankSheet(), rows: [["\nunsafe", "\n=SUM(A1:A1)", "ordinary"]] };
  const csv = sheetCsv(sheet);
  assert.ok(csv.includes("\"'\nunsafe\""));
  assert.ok(csv.includes("\"'\n=SUM(A1:A1)\""));
  assert.ok(csv.includes('"ordinary"'));
});


test("all nine workbenches reject array-shaped records and case-equivalent record identities", () => {
  for (const tool of Object.keys(WORKBENCH_TOOLS)) {
    const row = { ...record(tool), id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    const upper = { ...row, id: row.id.toUpperCase() };
    const wrap = records => ({ product_workbench: { [tool]: { version: 1, records } } });
    assert.throws(() => validateWorkbenchRecord(tool, Object.assign([], row)), /supported record identity/);
    assert.throws(() => readWorkbench(wrap([row, upper]), tool), /Duplicate saved record/);
    assert.throws(() => readWorkbench(wrap(Array(1)), tool), /supported record identity/);
    assert.throws(() => readWorkbench({ product_workbench: { [tool]: Object.assign([], { version: 1, records: [row] }) } }, tool), /Unsupported saved workspace/);
    assert.deepEqual(readWorkbench(wrap([upper]), tool).records, [upper]);
  }
});

test("spaces and forms require literal project identities and form definitions", () => {
  const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const row = record("spaces");
  for (const project_ids of [Array(1), [id, id.toUpperCase()], [[id]]]) {
    assert.throws(() => validateWorkbenchRecord("spaces", { ...row, project_ids }), /distinct owned projects/);
  }
  assert.deepEqual(validateWorkbenchRecord("spaces", { ...row, project_ids: [id.toUpperCase()] }).project_ids, [id.toUpperCase()]);
  const many = Array.from({ length: 51 }, (_, i) => "aaaaaaaa-aaaa-4aaa-8aaa-" + String(i).padStart(12, "0"));
  const records = [many.slice(0, 20), many.slice(20, 40), many.slice(40)].map((project_ids, i) => ({ ...row, id: many[i], project_ids }));
  assert.throws(() => readWorkbench({ product_workbench: { spaces: { version: 1, records } } }, "spaces"), /50 distinct/);
  const form = record("forms");
  for (const value of [[form.definition], { toString: () => form.definition }, null]) {
    assert.throws(() => parseFormDefinition(value), /must be text/);
  }
  const response = Object.assign([], { id, definition: form.definition, answers: { field_0: "Synthetic" } });
  assert.throws(() => validateWorkbenchRecord("forms", { ...form, responses: [response] }), /unique IDs/);
});


test("spreadsheet PRODUCT rejects intermediate underflow and preserves genuine zero", () => {
  for (const [left, right, expected] of [
    ["1e-200", "1e-200", "#VALUE!"],
    ["-1e-200", "1e-200", "#VALUE!"],
    ["1e200", "1e200", "#VALUE!"],
    ["0", "1e-200", "0"],
    ["5e-324", "1", "5e-324"],
    ["2", "3", "6"],
  ]) {
    const sheet = { ...blankSheet(), rows: [[left, right, "=PRODUCT(A1:B1)"], ["=SUM(C1:C1)", "", ""]] };
    assert.equal(evaluateSheetCell(sheet, 0, 2), expected);
    assert.equal(evaluateSheetCell(sheet, 1, 0), expected);
    assert.ok(sheetCsv(sheet, true).includes('"' + expected + '"'));
  }
});


test("workflow operation receipt confirms the complete distinct task set", async () => {
  const { pendingProductOperation, verifyProductOperationResult } =
    await import("../src/lib/product-operation-recovery.mjs");
  const saved = new Map();
  const storage = { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) };
  const owner = "00000000-0000-4000-8000-000000000001";
  const record = { id: crypto.randomUUID(), steps: "Review evidence\n \n Draft methods" };
  const operation = await pendingProductOperation(storage, owner, project, "workflows", record);
  const retry = await pendingProductOperation(storage, owner, project, "workflows", record);
  assert.equal(operation.expectedTasks, 2);
  assert.deepEqual(retry, operation);
  assert.deepEqual(Object.keys(JSON.parse(saved.get(operation.key))).sort(), ["digest", "id"]);
  const one = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const two = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const valid = { id: operation.id, task_ids: [one, two] };
  assert.equal(verifyProductOperationResult("workflows", operation, valid), valid);
  for (const ids of [[one], [one, one], [one, one.toUpperCase()], Array(2), [one, null], [one, two, crypto.randomUUID()]]) {
    assert.throws(() => verifyProductOperationResult("workflows", operation, { ...valid, task_ids: ids }), /confirm the created tasks/);
  }
  assert.throws(() => verifyProductOperationResult("workflows", { id: operation.id }, valid), /confirm the created tasks/);
  assert.throws(() => verifyProductOperationResult("workflows", operation, Object.assign([], valid)), /confirm this operation identity/);
  await assert.rejects(() => pendingProductOperation(storage, owner, project, "workflows", { ...record, steps: " " }), /Invalid workflow steps/);
});


test("workflow preview and receipt reject whitespace that disagrees with database task parsing", async () => {
  const { pendingProductOperation, parseWorkflowTaskTitles } =
    await import("../src/lib/product-operation-recovery.mjs");
  const owner = "00000000-0000-4000-8000-000000000001";
  const saved = new Map();
  const storage = { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) };
  const draft = { ...record("workflows"), steps: "  Review sources\r\n\t \r\n\tDraft methods " };
  assert.deepEqual(parseWorkflowTaskTitles(draft.steps), ["Review sources", "Draft methods"]);
  assert.equal(previewWorkbenchRecord("workflows", draft), "1. Create task: Review sources\n2. Create task: Draft methods");
  assert.equal((await pendingProductOperation(storage, owner, project, "workflows", draft)).expectedTasks, 2);
  assert.deepEqual(parseWorkflowTaskTitles("Ανάλυση\u00a0δεδομένων"), ["Ανάλυση\u00a0δεδομένων"]);
  for (const steps of ["Review\n\u00a0\nDraft", "\u2003Review", "Draft\uFEFF", "Task\n\v\nNext", "Task\f", "a\0b", "a".repeat(161), Array(21).fill("a").join("\n")]) {
    const invalid = { ...record("workflows"), steps };
    const before = saved.size;
    assert.throws(() => validateWorkbenchRecord("workflows", invalid), /Invalid workflow steps/);
    assert.throws(() => previewWorkbenchRecord("workflows", invalid), /Invalid workflow steps/);
    await assert.rejects(() => pendingProductOperation(storage, owner, project, "workflows", invalid), /Invalid workflow steps/);
    assert.equal(saved.size, before);
  }
});

test("Memory paginates all loaded matches without losing original source identity", () => {
  const rows = Array.from({ length: 137 }, (_, i) => ({ id: "n"+i, title: "Research", text: "Matching field methods "+i, kind: "Note", href: "/notes?focus=n"+i }));
  rows.push({ id: "unmatched", title: "Research", text: "Other", kind: "Note", href: "/notes?focus=unmatched" });
  const first = searchCanonicalMemoryPage("field methods", rows);
  assert.equal(first.total, 137);
  assert.equal(first.pages, 6);
  assert.equal(first.items.length, 25);
  const all = Array.from({ length: first.pages }, (_, i) => searchCanonicalMemoryPage("field methods", rows, i+1)).flatMap(p => p.items);
  assert.deepEqual(all.map(r => r.id), rows.slice(0,137).map(r => r.id));
  assert.equal(all.at(-1).href, "/notes?focus=n136");
  assert.equal(searchCanonicalMemoryPage("field methods", rows, 999).page, 6);
  assert.equal(searchCanonicalMemoryPage("field methods", rows, 0).page, 1);
  assert.equal(searchCanonicalMemoryPage("field methods", rows, 1, 999).pageSize, 100);
  assert.deepEqual(searchCanonicalMemoryPage("absent", rows, 9), { items: [], total: 0, page: 1, pageSize: 25, pages: 1 });
  assert.equal(searchCanonicalMemoryPage("  ", rows).total, 0);
  assert.equal(searchCanonicalMemory("field methods", rows).length, 100);
});


test("research record snapshots import only into the matching project and reject unsafe merges", () => {
  const row = {
    ...createResearchRecord("journal", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "2026-12-01"),
    title: "Imported observation",
    observation: "A supplied observation",
  };
  const projectDoc = { id: project, title: "Owned project", research_journal: [row] };
  const snapshot = exportResearchRecords("journal", projectDoc);
  const next = {
    ...createResearchRecord("journal", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "2026-12-02"),
    title: "Second observation",
    observation: "Another supplied observation",
  };
  const patch = importResearchRecords("journal", { id: project, research_journal: [row] }, { ...snapshot, records: [next] });
  assert.equal(patch.research_journal.length, 2);
  assert.throws(
    () => importResearchRecords("journal", { id: "20000000-0000-4000-8000-000000000001", research_journal: [] }, snapshot),
    /does not match/,
  );
  assert.throws(
    () => importResearchRecords("experiments", { id: project, experiment_records: [] }, snapshot),
    /does not match/,
  );
  assert.throws(
    () => importResearchRecords("journal", projectDoc, snapshot),
    /already saved/,
  );
  assert.throws(
    () => importResearchRecords("journal", { id: project, research_journal: [] }, { ...snapshot, records: [{ ...next, source_url: "https://user:password@example.org/source" }] }),
    /ambiguous source URL/,
  );
});
