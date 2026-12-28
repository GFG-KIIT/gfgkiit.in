import "server-only";
import { site } from "../content";
import { siteUrl } from "../env";

/** A mail is a list of plain parts. The HTML and the text version both come from it, so they can't say different things. */
export type Part =
  | { p: string }
  /** The ticket: what, then when and where. */
  | { ticket: string; rows: [label: string, value: string][]; crossed?: boolean }
  | { button: string; href: string }
  /** Someone's own words, line breaks kept. */
  | { quote: string }
  | { list: string[] };
export type Letter = { subject: string; /** The grey line an inbox shows after the subject. */ preview: string; hello: string; parts: Part[]; why: string };

export const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lines = (text: string) => escape(text).replace(/\r\n?|\n/g, "<br>");

const font = `font-family:'Zalando Sans',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
const [ink, quiet, line, bottle, paper] = ["#0c1310", "#434f49", "#d3dad6", "#0b4a2b", "#f3f6f4"];
const text = `margin:0 0 18px;${font};font-size:16px;line-height:1.55;color:${ink}`;

function partHtml(part: Part): string {
  if ("p" in part) return `<p style="${text}">${lines(part.p)}</p>`;
  if ("quote" in part) return `<div style="${text};padding:2px 0 2px 16px;border-left:3px solid ${bottle};overflow-wrap:anywhere;word-break:break-word">${lines(part.quote)}</div>`;
  if ("list" in part) return `<ul style="margin:0 0 18px;padding:0 0 0 20px">${part.list.map((item) => `<li style="${text};margin:0 0 6px">${lines(item)}</li>`).join("")}</ul>`;
  // A link inside a coloured cell. Works in Outlook, and still reads as a link when colours are stripped.
  if ("button" in part) return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 24px"><tr><td bgcolor="${bottle}" style="border-radius:999px;background:${bottle}"><a href="${escape(part.href)}" style="display:inline-block;padding:14px 26px;${font};font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${escape(part.button)}</a></td></tr></table>`;
  const rows = part.rows.map(([label, value]) => `<tr><td valign="top" style="padding:0 14px 8px 0;${font};font-size:15px;line-height:1.45;color:${quiet};white-space:nowrap">${escape(label)}</td><td valign="top" width="100%" style="padding:0 0 8px;${font};font-size:15px;line-height:1.45;color:${ink};overflow-wrap:anywhere;word-break:break-word">${lines(value)}</td></tr>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px;border:1px solid ${line};border-radius:20px;border-collapse:separate;background:${paper}" bgcolor="${paper}"><tr><td style="padding:20px 22px 16px;border-bottom:2px dashed ${line};${font};font-size:21px;line-height:1.25;font-weight:600;color:${ink};overflow-wrap:anywhere;word-break:break-word${part.crossed ? ";text-decoration:line-through" : ""}">${escape(part.ticket)}</td></tr><tr><td style="padding:16px 22px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr></table>`;
}
function partText(part: Part): string {
  if ("p" in part) return part.p;
  if ("quote" in part) return part.quote.split(/\r\n?|\n/).map((l) => `> ${l}`).join("\n");
  if ("list" in part) return part.list.map((l) => `- ${l}`).join("\n");
  if ("button" in part) return `${part.button}:\n${part.href}`;
  return [part.ticket, ...part.rows.map(([label, value]) => `${label}: ${value}`)].join("\n");
}

const from = `${site.longName}, ${site.place}`;
/** No pictures at all: nothing to block, nothing that tells us who opened it. */
export const toHtml = (l: Letter) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><meta name="format-detection" content="telephone=no,date=no,address=no"><title>${escape(l.subject)}</title></head>
<body style="margin:0;padding:0;background:#e3e9e5" bgcolor="#e3e9e5"><div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#e3e9e5">${escape(l.preview)}${"&#8199;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#e3e9e5" style="background:#e3e9e5"><tr><td align="center" style="padding:24px 12px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;table-layout:fixed">
<tr><td style="padding:0 8px 14px;${font};font-size:17px;font-weight:600"><a href="${siteUrl()}" style="color:${bottle};text-decoration:none">${site.name}</a></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:24px;padding:30px 24px 14px;text-align:left"><p style="${text}">${escape(l.hello)}</p>${l.parts.map(partHtml).join("")}<p style="${text}">${site.name}</p></td></tr>
<tr><td style="padding:18px 8px 0;${font};font-size:15px;line-height:1.5;color:${quiet}">${escape(l.why)}<br>${escape(from)}</td></tr>
</table></td></tr></table></body></html>
`;
export const toText = (l: Letter) => `${[l.hello, ...l.parts.map(partText), site.name].join("\n\n")}\n\n-- \n${l.why}\n${from}\n`;
