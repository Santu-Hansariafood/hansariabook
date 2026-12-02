import { emailTheme } from "../utils/emailLayout";
import { escapeHtml } from "../utils/html";

export interface MeetingCompanyBrand {
  name: string;
  tagline?: string;
  logoUrl?: string;
}

export const buildMeetingInvitationDescription = (
  company: MeetingCompanyBrand,
  notes: string,
  agenda = "",
  meetingLink = "",
) => {
  const logo = company.logoUrl
    ? `<img src="${escapeHtml(company.logoUrl)}" alt="${escapeHtml(company.name)} logo" width="56" style="display:block;max-width:56px;max-height:56px;object-fit:contain;background:#fff;padding:6px;border-radius:8px">`
    : "";
  const tagline = company.tagline
    ? `<div style="margin-top:4px;font-family:${emailTheme.fontBody};font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:${emailTheme.muted}">${escapeHtml(company.tagline)}</div>`
    : "";
  const agendaHtml = agenda
    ? `<div><strong>Agenda:</strong> ${escapeHtml(agenda)}</div>`
    : "";
  const meetingLinkHtml = meetingLink
    ? `<div><strong>Meeting link:</strong> <a href="${escapeHtml(meetingLink)}">${escapeHtml(meetingLink)}</a></div>`
    : "";
  const noteHtml = escapeHtml(notes).replace(/\r?\n/g, "<br>");
  const meetingDetails = [
    agendaHtml,
    meetingLinkHtml,
    noteHtml || "Please join using the meeting link in this invitation.",
  ].join("<br>");
  const description = [
    `<div style="font-family:${emailTheme.fontBody};color:${emailTheme.inkSoft}">`,
    `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;border-bottom:2px solid ${emailTheme.sapphire};padding-bottom:12px"><tr>`,
    logo ? `<td style="width:72px;vertical-align:middle">${logo}</td>` : "",
    `<td style="vertical-align:middle"><div style="font-family:${emailTheme.fontHeading};font-size:20px;font-weight:700;color:${emailTheme.ink}">${escapeHtml(company.name)}</div>${tagline}</td>`,
    `</tr></table>`,
    `<div style="margin-top:16px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:${emailTheme.sapphire}">Meeting details</div>`,
    `<div style="margin-top:8px;line-height:1.6;color:${emailTheme.inkSoft}">${meetingDetails}</div>`,
    `</div>`,
  ].join("");
  if (Buffer.byteLength(description, "utf8") > 8000) {
    throw {
      statusCode: 400,
      message: "Shorten the meeting details to fit the branded invitation",
    };
  }
  return description;
};
