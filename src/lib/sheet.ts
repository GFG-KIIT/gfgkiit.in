import "server-only";
import { deflateRawSync } from "node:zlib";

/** Lists as files: one list as CSV, or several as the tabs of one Excel workbook. Both open in Excel and in Google Sheets. */
export type Cell = string | number | null | undefined;
export type Tab = { name: string; head: string[]; rows: Cell[][] };

const headers = (type: string, file: string) => ({
  "Content-Type": type, "Content-Disposition": `attachment; filename="${file}"`,
  "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex",
});
/** Somebody without the right gets the same answer as for a list that doesn't exist. */
export const noSuchList = () => new Response("That page isn't here, or isn't open to you.", { status: 404, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });

/** Spreadsheets run a cell that starts like a formula. A quote mark in front turns it back into text. */
const csvCell = (value: Cell) => {
  const text = String(value ?? "");
  return `"${(typeof value !== "number" && /^\s*[=+\-@\t\r\n＝＋－＠]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};
/** The mark at the front tells Excel this is UTF-8, or Hindi names turn into noise. */
export const csvFile = (file: string, { head, rows }: Omit<Tab, "name">) =>
  new Response(`\uFEFF${[head, ...rows].map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`, { headers: headers("text/csv; charset=utf-8", file) });

// An .xlsx is a zip of small XML files. Every cell is written as text or a number, never as a formula. ------------------

const xml = (text: string) => text.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const cell = (value: Cell, style = "") =>
  value === null || value === undefined || value === "" ? `<c${style}/>` : typeof value === "number" ? `<c${style}><v>${value}</v></c>`
    // 32,767 letters is the most Excel takes in one cell.
    : `<c${style} t="inlineStr"><is><t xml:space="preserve">${xml(value.slice(0, 32_000))}</t></is></c>`;
const row = (cells: Cell[], style?: string) => `<row>${cells.map((c) => cell(c, style)).join("")}</row>`;
const start = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", pack = "http://schemas.openxmlformats.org/package/2006";
function sheetXml({ head, rows }: Tab) {
  const wide = head.map((h, i) => Math.min(60, Math.max(h.length, ...rows.slice(0, 200).map((r) => String(r[i] ?? "").length)) + 3));
  return `${start}<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${row(head, ' s="1"')}${rows.map((r) => row(r)).join("")}</sheetData></worksheet>`;
}
function workbook(tabs: Tab[]): [name: string, text: string][] {
  return [
    ["[Content_Types].xml", `${start}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${tabs.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${start}<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${start}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${tabs.map((t, i) => `<sheet name="${xml(t.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${start}<Relationships xmlns="${pack}/relationships">${tabs.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${tabs.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    // Two looks: plain, and bold for the first row.
    ["xl/styles.xml", `${start}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs></styleSheet>`],
    ...tabs.map((t, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(t)]),
  ];
}

const table = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (data: Buffer) => { let c = 0xffffffff; for (const byte of data) c = table[(c ^ byte) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files: [name: string, text: string][]) {
  const body: Buffer[] = [], index: Buffer[] = [];
  let at = 0;
  for (const [file, text] of files) {
    const name = Buffer.from(file), data = Buffer.from(text), small = deflateRawSync(data);
    // Shared by both headers: version, UTF-8 names, deflate, 1 January 1980, checksum, sizes, length of the name, nothing extra.
    const facts = Buffer.alloc(26);
    [20, 0x0800, 8, 0, 0x21].forEach((n, i) => facts.writeUInt16LE(n, i * 2));
    [crc(data), small.length, data.length].forEach((n, i) => facts.writeUInt32LE(n, 10 + i * 4));
    facts.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    const local = Buffer.concat([Buffer.from("PK\x03\x04"), facts, name, small]);
    index.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), facts, place, name]));
    body.push(local);
    at += local.length;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, list, end]);
}
export const excelFile = (file: string, tabs: Tab[]) =>
  new Response(new Uint8Array(zip(workbook(tabs))), { headers: headers("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", file) });
