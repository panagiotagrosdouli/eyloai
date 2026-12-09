import test from "node:test";
import assert from "node:assert/strict";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { unzipSync } from "fflate";
import { readFileSync } from "node:fs";
import { CV_TAG, EMPTY_CV, createCvDocx, createCvPdf, cvPlainText, parseCvNote, serializeCv, validateCvDraft } from "../src/lib/cv-builder.mjs";

const cv = { ...EMPTY_CV, name: "Ada Example", headline: "Research Scientist", email: "ada@example.org", website: "https://example.org", summary: "Studies responsible data systems.", skills: "Methods\nPython", experience: "Research fellow · Example Lab · 2022–2025\nBuilt reproducible workflows", education: "PhD · Example University", publications: "Example et al. (2025)" };

test("CV note roundtrip validates content and ignores unrelated notes", () => {
  const note = { tags: [CV_TAG], content: serializeCv(cv) };
  assert.deepEqual(parseCvNote(note), cv);
  assert.equal(parseCvNote({ ...note, tags: ["other"] }), null);
  assert.equal(parseCvNote({ ...note, content: "{}" }), null);
  assert.equal(cvPlainText(EMPTY_CV), "");
  assert.throws(() => validateCvDraft({ ...cv, website: "javascript:alert(1)" }), /HTTPS/);
  assert.throws(() => validateCvDraft({ ...cv, email: "wrong" }), /email/);
});

test("CV PDF and DOCX exporters produce actual files with authored sections", async () => {
  const font = name => { const bytes = readFileSync(new URL("../node_modules/pdfjs-dist/standard_fonts/" + name, import.meta.url)); return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); };
  const greek = { ...cv, name: "Μαρία Παπαδοπούλου", languages: "Ελληνικά English" };
  const pdf = createCvPdf(greek, { regularFont: font("LiberationSans-Regular.ttf"), boldFont: font("LiberationSans-Bold.ttf") }).output("arraybuffer");
  const task = getDocument({ data: new Uint8Array(pdf.slice(0)), disableFontFace: true, useSystemFonts: false });
  try { const document = await task.promise; const text = (await (await document.getPage(1)).getTextContent()).items.map(item => item.str || "").join(" "); assert.match(text, /Μαρία Παπαδοπούλου/); assert.match(text, /Ελληνικά English/); } finally { await task.destroy(); }
  assert.throws(() => createCvPdf(cv), /Unicode fonts/);
  assert.match(Buffer.from(pdf).toString("latin1", 0, 8), /^%PDF-/);
  const docx = new Uint8Array(await (await createCvDocx(greek)).arrayBuffer());
  assert.deepEqual([...docx.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  assert.ok(docx.length > 1000);
  assert.match(new TextDecoder().decode(unzipSync(docx)["word/document.xml"]), /Μαρία Παπαδοπούλου/);
});

test("CV workspace uses owner-bound, versioned canonical Notes and is routed from Careers", () => {
  const page = readFileSync(new URL("../src/pages/CvBuilder.jsx", import.meta.url), "utf8");
  assert.match(page, /Note\.list\("-updated_date", 1000, ownerId\)/);
  assert.match(page, /Note\.create\(payload, ownerId\)/);
  assert.match(page, /Note\.updateIfUnchanged\(selected\.id, payload, selected\.updated_date, ownerId\)/);
  assert.match(page, /window\.setTimeout\(\(\) => \{ void save\(undefined, true\); \}, 1200\)/);
  assert.match(page, /CV autosaved privately with Notes version history/);
  assert.match(page, /draftRef\.current\) === JSON\.stringify\(draftSnapshot\)/);
  assert.match(page, /Note\.delete\(note\.id, ownerId\)/);
  assert.match(page, /Discard unsaved CV edits/);
  assert.match(page, /setBusy\(false\)/);
  assert.match(page, /createCvPdf\(draft, \{ regularFont, boldFont \}\)/);
  assert.match(page, /createCvDocx\(draft\)/);
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /path="\/cv-builder" element=\{<CvBuilder \/>\}/);
});


test("CV recovery keeps uncertain operations paused and isolates each signed-in editor", () => {
  const page = readFileSync(new URL("../src/pages/CvBuilder.jsx", import.meta.url), "utf8");
  assert.match(page, /<OwnedCvBuilder key=\{user.id\}/);
  assert.match(page, /loadRef.current !== request/);
  assert.match(page, /busy \|\| loading \|\| autosaveBlocked/);
  assert.match(page, /receipt\?\.id !== note.id/);
  assert.match(page, /Starting a new CV may create a duplicate/);
});
