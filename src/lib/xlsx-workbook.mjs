import { strToU8, zipSync } from "fflate";
import { evaluateWorkbookCell, isSupportedWorkbookFormula } from "./product-utilities.mjs";
import { validateWorkbook, workbookSheets } from "./multi-sheet-workbook.mjs";

const escapeXml = (value) => String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
const colName = (column) => { let n = column + 1, name = ""; while (n) { n -= 1; name = String.fromCharCode(65 + (n % 26)) + name; n = Math.floor(n / 26); } return name; };
const excelFormula = (value) => value.replace(/(^|[(!,:])([A-L])(\d{1,3})/gi, (_all, separator, col, row) => `${separator}${col}${Number(row) + 1}`);
function sheetXml(sheet, workbook, sheetIndex, evaluated) {
  const rows = [sheet.headers, ...sheet.rows];
  const rowXml = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((raw, columnIndex) => {
    const ref = `${colName(columnIndex)}${rowIndex + 1}`;
    if (rowIndex > 0 && !evaluated && isSupportedWorkbookFormula(raw)) {
      const value = evaluateWorkbookCell(workbook, sheetIndex, rowIndex - 1, columnIndex);
      const cached = /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(String(value)) ? `<v>${escapeXml(value)}</v>` : "";
      return `<c r="${ref}"><f>${escapeXml(excelFormula(raw.slice(1)))}</f>${cached}</c>`;
    }
    const value = rowIndex > 0 && evaluated ? evaluateWorkbookCell(workbook, sheetIndex, rowIndex - 1, columnIndex) : raw;
    if (rowIndex > 0 && /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(String(value)) && Number.isFinite(Number(value)) && String(value).replace(/[-.]/g, "").length <= 15 && String(Number(value)) === String(value)) return `<c r="${ref}"><v>${escapeXml(value)}</v></c>`;
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
  }).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>`;
}
export function createWorkbookXlsx(source, evaluated = false) {
  const sheets = workbookSheets(validateWorkbook(source));
  const files = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, i) => `<sheet name="${escapeXml(sheet.title.replace(/[\\/\[\]:*?]/g, "_").replace(/^\x27|\x27$/g, "").slice(0, 31) || "Workbook")}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets><calcPr calcMode="auto"/></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i) => `<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}</Relationships>`),
  };
  sheets.forEach((sheet, i) => { files[`xl/worksheets/sheet${i+1}.xml`] = strToU8(sheetXml(sheet, source, i, evaluated)); });
  return zipSync(files, { level: 6 });
}

