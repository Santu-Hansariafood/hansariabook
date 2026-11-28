import { escapeHtml } from "../utils/html";

interface EmployeeEmailSignatureInput {
  employee: {
    name: string;
    employeeCode: string;
    email?: string;
    mobile?: string;
    designation?: string;
    department?: string;
  };
  company: {
    name: string;
    tagline?: string;
    email?: string;
    phone?: string;
    logoUrl?: string;
  };
}

export const buildEmployeeEmailSignature = ({
  employee,
  company,
}: EmployeeEmailSignatureInput) => {
  const employeeRole = [employee.designation, employee.department]
    .filter(Boolean)
    .join(" · ");
  const employeeContacts = [employee.email, employee.mobile]
    .filter(Boolean)
    .join(" · ");
  const companyContacts = [company.email, company.phone]
    .filter(Boolean)
    .join(" · ");
  const logo = company.logoUrl
    ? `<img src="${escapeHtml(company.logoUrl)}" alt="${escapeHtml(company.name)} logo" style="display:block;max-width:112px;max-height:52px;width:auto;height:auto;margin:0 0 10px 0">`
    : "";
  const signatureHtml = `
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-family:Arial,sans-serif;color:#183752">
      <tr>
        <td style="padding:0 14px 0 0;vertical-align:top">${logo}</td>
        <td style="border-left:3px solid #06b6d4;padding:0 0 0 14px;vertical-align:top">
          <div style="font-size:16px;font-weight:700;line-height:1.4">${escapeHtml(employee.name)}</div>
          ${employeeRole ? `<div style="font-size:13px;color:#526b80;line-height:1.5">${escapeHtml(employeeRole)}</div>` : ""}
          ${employeeContacts ? `<div style="font-size:12px;line-height:1.6">${escapeHtml(employeeContacts)}</div>` : ""}
          <div style="font-size:13px;font-weight:700;line-height:1.5;margin-top:5px">${escapeHtml(company.name)}</div>
          ${company.tagline ? `<div style="font-size:12px;color:#526b80;line-height:1.5">${escapeHtml(company.tagline)}</div>` : ""}
          ${companyContacts ? `<div style="font-size:12px;color:#526b80;line-height:1.5">${escapeHtml(companyContacts)}</div>` : ""}
          <div style="font-size:11px;color:#7890a3;line-height:1.5">Employee ID: ${escapeHtml(employee.employeeCode)}</div>
        </td>
      </tr>
    </table>
  `;
  const signatureText = [
    employee.name,
    employeeRole,
    employeeContacts,
    company.name,
    company.tagline,
    companyContacts,
    `Employee ID: ${employee.employeeCode}`,
  ]
    .filter(Boolean)
    .join("\n");
  const subject = `${company.name} email signature`;
  const text = [
    `Hello ${employee.name},`,
    "",
    "Here is your email signature. Copy it into your email client's signature settings.",
    "",
    signatureText,
    "",
    `Regards,\n${company.name}`,
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;color:#263746;font-size:14px;line-height:1.6">
      <p>Hello ${escapeHtml(employee.name)},</p>
      <p>Here is your email signature. Copy it into your email client's signature settings.</p>
      ${signatureHtml}
      <p>Regards,<br>${escapeHtml(company.name)}</p>
    </div>
  `;

  return { subject, text, html, signatureHtml, signatureText };
};
