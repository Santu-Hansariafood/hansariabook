import { escapeHtml } from "./html";

export const emailTheme = {
  canvas: "#f5f2ec",
  card: "#ffffff",
  line: "#e7e2d8",
  lineSoft: "#ece7dd",
  ink: "#0f1014",
  inkSoft: "#403d37",
  muted: "#6f6b62",
  faint: "#9c978c",
  night: "#0f1014",
  ivory: "#f4f1ea",
  sapphire: "#1d4ed8",
  sapphireSoft: "#eef4ff",
  sapphireLine: "#d5e0ff",
  fontBody: "'Segoe UI',Helvetica,Arial,sans-serif",
  fontHeading: "Georgia,'Times New Roman',serif",
};

interface BrandHeaderInput {
  companyName: string;
  companyTagline?: string;
  logoUrl?: string;
}

const brandLogo = (companyName: string, logoUrl?: string) =>
  logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(companyName)} logo" width="46" height="46" style="display:block;width:46px;height:46px;object-fit:contain;border-radius:12px;background:#ffffff;padding:5px">`
    : "";

const brandTitle = (companyName: string, companyTagline?: string) =>
  `<div style="font-family:${emailTheme.fontHeading};font-size:21px;font-weight:700;color:${emailTheme.ivory}">${escapeHtml(companyName)}</div>` +
  (companyTagline
    ? `<div style="margin-top:4px;font-family:${emailTheme.fontBody};font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:${emailTheme.faint}">${escapeHtml(companyTagline)}</div>`
    : "");

/** Compact charcoal brand header, reused where a full email shell is not needed. */
export const renderBrandHeader = ({
  companyName,
  companyTagline,
  logoUrl,
}: BrandHeaderInput) => {
  const logo = brandLogo(companyName, logoUrl);
  return [
    `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>`,
    logo
      ? `<td style="width:60px;vertical-align:middle;padding-right:14px">${logo}</td>`
      : "",
    `<td style="vertical-align:middle">${brandTitle(companyName, companyTagline)}</td>`,
    `</tr></table>`,
  ].join("");
};

/** Escaped key/value rows with fine hairline dividers. */
export const renderDetailRows = (
  rows: Array<{ label: string; value: string }>,
) => {
  if (!rows.length) return "";
  const body = rows
    .map(
      (row) =>
        `<tr>` +
        `<td style="padding:11px 0;border-bottom:1px solid ${emailTheme.lineSoft};font-family:${emailTheme.fontBody};font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:${emailTheme.faint};vertical-align:top;width:44%">${escapeHtml(row.label)}</td>` +
        `<td style="padding:11px 0;border-bottom:1px solid ${emailTheme.lineSoft};font-family:${emailTheme.fontBody};font-size:14px;font-weight:600;color:${emailTheme.ink};vertical-align:top">${escapeHtml(row.value)}</td>` +
        `</tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;margin:18px 0 6px">${body}</table>`;
};

export interface BrandedEmailOptions {
  companyName?: string;
  companyTagline?: string;
  logoUrl?: string;
  preheader?: string;
  eyebrow?: string;
  heading?: string;
  bodyHtml: string;
  footerHtml?: string;
}

export const renderBrandedEmail = ({
  companyName = "Hansaria Book",
  companyTagline,
  logoUrl,
  preheader,
  eyebrow,
  heading,
  bodyHtml,
  footerHtml,
}: BrandedEmailOptions) => {
  const logo = brandLogo(companyName, logoUrl);
  const preheaderHtml = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}</div>`
    : "";
  const headerRow = [
    `<tr><td style="background:${emailTheme.night};padding:26px 30px">`,
    logo
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>` +
        `<td style="width:60px;vertical-align:middle;padding-right:14px">${logo}</td>` +
        `<td style="vertical-align:middle">${brandTitle(companyName, companyTagline)}</td>` +
        `</tr></table>`
      : brandTitle(companyName, companyTagline),
    `</td></tr>`,
  ].join("");
  const eyebrowHtml = eyebrow
    ? `<div style="margin-bottom:10px;font-family:${emailTheme.fontBody};font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:${emailTheme.sapphire}">${escapeHtml(eyebrow)}</div>`
    : "";
  const headingHtml = heading
    ? `<h1 style="margin:0 0 16px;font-family:${emailTheme.fontHeading};font-size:24px;line-height:1.3;font-weight:600;color:${emailTheme.ink}">${escapeHtml(heading)}</h1>`
    : "";
  const footer =
    footerHtml || `This message was sent by ${escapeHtml(companyName)}.`;

  return [
    `<!DOCTYPE html>`,
    `<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>`,
    `<body style="margin:0;padding:0;background:${emailTheme.canvas}">`,
    preheaderHtml,
    `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;background:${emailTheme.canvas}"><tr>`,
    `<td align="center" style="padding:28px 14px">`,
    `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;max-width:600px;background:${emailTheme.card};border:1px solid ${emailTheme.line};border-radius:18px;overflow:hidden">`,
    headerRow,
    `<tr><td style="height:3px;background:${emailTheme.sapphire};font-size:0;line-height:0">&nbsp;</td></tr>`,
    `<tr><td style="padding:32px 30px 8px">`,
    eyebrowHtml,
    headingHtml,
    `<div style="font-family:${emailTheme.fontBody};font-size:15px;line-height:1.62;color:${emailTheme.inkSoft}">${bodyHtml}</div>`,
    `</td></tr>`,
    `<tr><td style="padding:22px 30px 28px">`,
    `<div style="border-top:1px solid ${emailTheme.line};padding-top:18px;font-family:${emailTheme.fontBody};font-size:12px;line-height:1.6;color:${emailTheme.faint};text-align:center">${footer}</div>`,
    `</td></tr>`,
    `</table>`,
    `</td></tr></table>`,
    `</body></html>`,
  ].join("");
};
