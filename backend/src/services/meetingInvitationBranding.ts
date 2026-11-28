import { escapeHtml } from "../utils/html";

export interface MeetingCompanyBrand {
  name: string;
  tagline?: string;
  logoUrl?: string;
}

export const buildMeetingInvitationDescription = (
  company: MeetingCompanyBrand,
  notes: string,
) => {
  const logo = company.logoUrl
    ? `<img src="${escapeHtml(company.logoUrl)}" alt="${escapeHtml(company.name)} logo" width="56" style="display:block;max-width:56px;max-height:56px;object-fit:contain;background:#fff;padding:6px;border-radius:8px">`
    : "";
  const tagline = company.tagline
    ? `<div style="margin-top:4px;color:#516458;font-size:13px">${escapeHtml(company.tagline)}</div>`
    : "";
  const noteHtml = escapeHtml(notes).replace(/\r?\n/g, "<br>");
  const description = [
    `<div style="font-family:Arial,sans-serif;color:#21352a">`,
    `<table role="presentation" style="width:100%;border-bottom:2px solid #14532d;padding-bottom:12px"><tr>`,
    logo ? `<td style="width:72px;vertical-align:middle">${logo}</td>` : "",
    `<td style="vertical-align:middle"><div style="font-size:20px;font-weight:700;color:#173a29">${escapeHtml(company.name)}</div>${tagline}</td>`,
    `</tr></table>`,
    `<div style="margin-top:16px"><strong>Meeting details</strong></div>`,
    `<div style="margin-top:8px;line-height:1.55">${noteHtml || "Please join using the meeting link in this invitation."}</div>`,
    `</div>`,
  ].join("");
  if (Buffer.byteLength(description, "utf8") > 8000) {
    throw {
      statusCode: 400,
      message: "Shorten the meeting notes to fit the branded invitation",
    };
  }
  return description;
};
