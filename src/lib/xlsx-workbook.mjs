import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { blankSheet, evaluateSheetCell, validateSheet } from "./product-utilities.mjs";

const escapeXml = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
const unescapeXml = (value) => String(value ?? "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&amp;", "&");
const colName = (column) => { let n = column + 1, name = ""; while (n) { n -= 1; name = String.fromCharCode(65 + (n % 26)) + name; n = Math.floor(n / 26); } return name; };
const colIndex = (name) => { let n = 0; for (const char of name) n = n * 26 + char.charCodeAt(0) - 64; return n - 1; };
const excelFormula = (value) => value.replace(/([A-L])(\d{1,3})/gi, (_all, col, row) => `${col}${Number(row) + 1}`);
const appFormula = (value) => {
  const match = /^(SUM|AVERAGE|MIN|MAX)\(([A-L])(\d{1,3}):([A-L])(\d{1,3})\)$/i.exec(value);
  if (!match) throw new Error("Only bounded SUM, AVERAGE, MIN and MAX range formulas can be imported.");
  const first = Number(match[3]) - 1, last = Number(match[5]) - 1;
  if (first < 1 || last < 1 || first > 100 || last > 100) throw new Error("Imported formula range exceeds the workbook limits.");
  return `=${match[1]}(${match[2]}${first}:${match[4]}${last})`;
};

export function createWorkbookXlsx(source, evaluated = false) {
  const sheet = validateSheet(source);
  const rows = [sheet.headers, ...sheet.rows];
  const rowXml = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((raw, columnIndex) => {
    const ref = `${colName(columnIndex)}${rowIndex + 1}`;
    if (rowIndex > 0 && !evaluated && /^=(SUM|AVERAGE|MIN|MAX)\([A-L]\d{1,3}:[A-L]\d{1,3}\)$/i.test(raw)) {
      const value = evaluateSheetCell(sheet, rowIndex - 1, columnIndex);
      const cached = /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(String(value)) ? `<v>${escapeXml(value)}</v>` : "";
      return `<c r="${ref}"><f>${escapeXml(excelFormula(raw.slice(1)))}</f>${cached}</c>`;
    }
    const value = rowIndex > 0 && evaluated ? evaluateSheetCell(sheet, rowIndex - 1, columnIndex) : raw;
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
  }).join("")}</row>`).join("");
  const files = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheet.title.slice(0, 31) || "Workbook")}" sheetId="1" r:id="rId1"/></sheets><calcPr calcMode="auto"/></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>`),
  };
  return zipSync(files, { level: 6 });
}

function assertSafeZip(bytes) {
  if (bytes.length < 22 || bytes.length > 2 * 1024 * 1024) throw new Error("XLSX file must be under 2 MiB.");
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) { end = i; break; }
  if (end < 0) throw new Error("This XLSX archive is invalid.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(end + 10, true), central = view.getUint32(end + 16, true);
  if (!count || count > 16 || central >= bytes.length) throw new Error("This XLSX archive has unsupported entry limits.");
  let offset = central, total = 0;
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) throw new Error("This XLSX archive directory is invalid.");
    const flags = view.getUint16(offset + 8, true), uncompressed = view.getUint32(offset + 24, true), nameLength = view.getUint16(offset + 28, true), extraLength = view.getUint16(offset + 30, true), commentLength = view.getUint16(offset + 32, true);
    if ((flags & 1) || uncompressed > 2 * 1024 * 1024) throw new Error("Encrypted or oversized XLSX entries are not supported.");
    total += uncompressed;
    if (total > 8 * 1024 * 1024) throw new Error("Expanded XLSX content exceeds 8 MiB.");
    offset += 46 + nameLength + extraLength + commentLength;
  }
}

export function importWorkbookXlsx(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  assertSafeZip(bytes);
  const files = unzipSync(bytes);
  const path = "xl/worksheets/sheet1.xml";
  if (!files[path]) throw new Error("This XLSX file has no supported first worksheet.");
  const shared = files["xl/sharedStrings.xml"] ? [...strFromU8(files["xl/sharedStrings.xml"]).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(([, item]) => [...item.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(([, text]) => unescapeXml(text)).join("")) : [];
  const xml = strFromU8(files[path]);
  const rows = [];
  for (const [, rowXml] of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const [, attributes, body = ""] of rowXml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]{1,2})\d+"/i.exec(attributes)?.[1]?.toUpperCase();
      if (!ref) throw new Error("This worksheet contains an invalid cell reference.");
      const column = colIndex(ref);
      if (column < 0 || column > 11) throw new Error("Imported workbook exceeds 12 columns.");
      const formula = /<f\b[^>]*>([\s\S]*?)<\/f>/i.exec(body)?.[1];
      const value = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(body)?.[1] ?? "";
      const inline = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(([, text]) => unescapeXml(text)).join("");
      const type = /\bt="([^"]+)"/.exec(attributes)?.[1];
      let cell = formula ? appFormula(unescapeXml(formula)) : type === "s" ? shared[Number(value)] : type === "inlineStr" ? inline : unescapeXml(value);
      if (cell === undefined || cell === null) cell = "";
      if (row[column] !== undefined) throw new Error("This worksheet contains duplicate cell references.");
      row[column] = String(cell);
    }
    rows.push(row);
    if (rows.length > 101) throw new Error("Imported workbook exceeds 100 data rows.");
  }
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (!rows.length || !width || width > 12) return blankSheet();
  const padded = rows.map((row) => Array.from({ length: width }, (_, index) => String(row[index] ?? "")));
  const headers = padded.shift();
  return validateSheet({ version: 1, title: "Imported workbook", headers, rows: padded });
}
