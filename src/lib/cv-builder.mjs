import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { jsPDF } from "jspdf";

export const CV_TAG = "eylo-cv-builder";
export const CV_TEMPLATES = Object.freeze({
  classic: "Classic",
  modern: "Modern",
  academic: "Academic",
});
export const EMPTY_CV = Object.freeze({
  template: "classic", name: "", headline: "", email: "", location: "", website: "", summary: "",
  skills: "", experience: "", education: "", publications: "", research: "", languages: "", qualifications: "",
});
const LIMIT = 12000;
export function validateCvDraft(value) {
  if (!value || typeof value !== "object") throw new Error("Enter CV details before saving.");
  const cv = {};
  for (const key of Object.keys(EMPTY_CV)) {
    const field = value[key] ?? (["research", "languages", "qualifications"].includes(key) ? "" : key === "template" ? "classic" : undefined);
    if (typeof field !== "string" || field.length > LIMIT) throw new Error(`${key} must be text under 12,000 characters.`);
    cv[key] = field.trim();
  }
  if (!Object.hasOwn(CV_TEMPLATES, cv.template)) throw new Error("Choose a supported CV template.");
  if (cv.name.length < 2 || cv.name.length > 160) throw new Error("Add a name between 2 and 160 characters.");
  if (cv.email && (cv.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cv.email))) throw new Error("Enter a valid email address or leave it blank.");
  if (cv.website && !/^https:\/\//i.test(cv.website)) throw new Error("Website links must use HTTPS.");
  return cv;
}
export function serializeCv(cv) {
  return JSON.stringify({ format: "eylo-cv", version: 2, cv: validateCvDraft(cv) }, null, 2);
}
export function parseCvNote(note) {
  if (!note || !Array.isArray(note.tags) || !note.tags.includes(CV_TAG)) return null;
  try {
    const data = JSON.parse(note.content);
    if (data?.format !== "eylo-cv" || ![1, 2].includes(data.version)) return null;
    return validateCvDraft(data.cv);
  } catch { return null; }
}
export function cvSections(cv) {
  const value = validateCvDraft(cv);
  return [
    ["Professional summary", value.summary], ["Skills", value.skills],
    ["Experience", value.experience], ["Education", value.education],
    ["Selected publications", value.publications], ["Research experience", value.research], ["Languages", value.languages], ["Qualifications", value.qualifications],
  ].filter(([, content]) => content);
}
export function cvPlainText(cv) {
  const value = Object.fromEntries(Object.keys(EMPTY_CV).map((key) => [key, typeof cv?.[key] === "string" ? cv[key].slice(0, LIMIT).trim() : ""]));
  const sections = [["Professional summary", value.summary], ["Skills", value.skills], ["Experience", value.experience], ["Education", value.education], ["Selected publications", value.publications], ["Research experience", value.research], ["Languages", value.languages], ["Qualifications", value.qualifications]].filter(([, body]) => body);
  return [value.name, value.headline, [value.email, value.location, value.website].filter(Boolean).join(" · "), ...sections.flatMap(([heading, body]) => [heading, body])].filter(Boolean).join("\n\n");
}
/** @param {any} cv @param {{regularFont?: ArrayBuffer, boldFont?: ArrayBuffer}} fonts */
export function createCvPdf(cv, { regularFont, boldFont } = {}) {
  if (!(regularFont instanceof ArrayBuffer) || !(boldFont instanceof ArrayBuffer)) throw new Error("Unicode fonts are required for CV PDF export.");
  const encode = bytes => { let binary = ""; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); };
  const value = validateCvDraft(cv);
  const accent = { classic: [35, 43, 52], modern: [37, 99, 235], academic: [30, 58, 95] }[value.template];
  const pdf = new jsPDF({ unit: "pt", format: "a4", putOnlyUsedFonts: true });
  for (const style of ["normal", "bold"]) {
    const font = style === "normal" ? regularFont : boldFont;
    const filename = `LiberationSans-${style}.ttf`;
    pdf.addFileToVFS(filename, encode(new Uint8Array(font)));
    pdf.addFont(filename, "LiberationSans", style);
  }
  const left = 48, width = 500;
  let y = 58;
  const write = (text, size, bold = false, color = [32, 38, 45]) => {
    pdf.setFont("LiberationSans", bold ? "bold" : "normal"); pdf.setFontSize(size);
    pdf.setTextColor(color[0], color[1], color[2]);
    for (const line of pdf.splitTextToSize(text, width)) { if (y > 780) { pdf.addPage(); y = 54; } pdf.text(line, left, y); y += size + 6; }
  };
  if (value.template === "modern") { pdf.setFillColor(accent[0], accent[1], accent[2]); pdf.rect(0, 0, 595, 12, "F"); y = 68; }
  write(value.name, value.template === "academic" ? 20 : 22, true, accent); if (value.headline) write(value.headline, 13, true, accent);
  write([value.email, value.location, value.website].filter(Boolean).join(" · "), 10);
  for (const [heading, body] of cvSections(value)) { y += 12; write(heading, 13, true, accent); if (value.template === "modern") { pdf.setDrawColor(accent[0], accent[1], accent[2]); pdf.line(left, y - 9, left + width, y - 9); } write(body, 10); }
  return pdf;
}
export async function createCvDocx(cv) {
  const value = validateCvDraft(cv);
  const accent = { classic: "232B34", modern: "2563EB", academic: "1E3A5F" }[value.template];
  const children = [new Paragraph({ children: [new TextRun({ text: value.name, bold: true, color: accent, size: 36 })], heading: HeadingLevel.TITLE })];
  if (value.headline) children.push(new Paragraph({ children: [new TextRun({ text: value.headline, bold: true })] }));
  const contact = [value.email, value.location, value.website].filter(Boolean).join(" · ");
  if (contact) children.push(new Paragraph(contact));
  for (const [heading, body] of cvSections(value)) {
    children.push(new Paragraph({ children: [new TextRun({ text: heading, bold: true, color: accent })], heading: HeadingLevel.HEADING_1 }));
    body.split("\n").filter(Boolean).forEach((line) => children.push(new Paragraph(line)));
  }
  return Packer.toBlob(new Document({ sections: [{ children }] }));
}
