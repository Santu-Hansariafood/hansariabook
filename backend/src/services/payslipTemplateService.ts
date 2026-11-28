import PayslipTemplate from "../models/PayslipTemplate";
import Tenant from "../models/Tenant";
import { getCompanyLogoUrl } from "./companyLogoService";

const legacySystemGeneratedFooter =
  "This is a computer-generated payslip and does not require a signature.";
const legacyDefaultAccentColor = "#eab308";
const legacyDefaultHeaderColor = "#14532d";

export const normalizePayslipFooterNote = (value: unknown) => {
  const note = String(value ?? "").trim();
  return note === legacySystemGeneratedFooter ? "" : note.slice(0, 240);
};

export const defaultPayslipTemplate = {
  companyName: "Hansaria Book",
  companyTagline: "Attendance Management",
  companyAddress: "",
  companyEmail: "",
  companyPhone: "",
  logoUrl: "/logo/hansariabook.png",
  accentColor: "#06b6d4",
  headerColor: "#183752",
  documentTitle: "Salary Statement",
  footerNote: "",
  currency: "INR",
  showAttendance: true,
  showEmployeeCode: true,
};

const sanitizeHex = (value, fallback) => {
  if (typeof value !== "string") return fallback;
  const hex = value.trim();
  return /^#([0-9a-fA-F]{6})$/.test(hex) ? hex.toLowerCase() : fallback;
};

export const getOrCreatePayslipTemplate = async (tenantId) => {
  const [existing, company] = await Promise.all([
    PayslipTemplate.findOne({ tenantId }),
    Tenant.findById(tenantId)
      .select("name tagline address email phone logoPath")
      .lean(),
  ]);
  if (!company) {
    throw { statusCode: 404, message: "Company details are not available" };
  }
  const companyIdentity = {
    companyName: company.name || defaultPayslipTemplate.companyName,
    companyTagline: company.tagline ?? "",
    companyAddress: company.address ?? "",
    companyEmail: company.email ?? "",
    companyPhone: company.phone ?? "",
    logoUrl: company.logoPath ? getCompanyLogoUrl(company.logoPath) : "",
  };
  if (existing) {
    let hasLegacyDefaults = false;
    const footerNote = normalizePayslipFooterNote(existing.footerNote);
    if (footerNote !== existing.footerNote) {
      existing.footerNote = footerNote;
      hasLegacyDefaults = true;
    }
    if (existing.accentColor === legacyDefaultAccentColor) {
      existing.accentColor = defaultPayslipTemplate.accentColor;
      hasLegacyDefaults = true;
    }
    if (existing.headerColor === legacyDefaultHeaderColor) {
      existing.headerColor = defaultPayslipTemplate.headerColor;
      hasLegacyDefaults = true;
    }
    if (hasLegacyDefaults) {
      await existing.save();
    }
    return { ...existing.toObject(), ...companyIdentity };
  }
  return PayslipTemplate.create({
    tenantId,
    ...defaultPayslipTemplate,
    ...companyIdentity,
  });
};

export const updatePayslipTemplate = async (tenantId, payload, updatedBy) => {
  const current = await getOrCreatePayslipTemplate(tenantId);
  const next = {
    companyName: current.companyName,
    companyTagline: current.companyTagline,
    companyAddress: current.companyAddress,
    companyEmail: current.companyEmail,
    companyPhone: current.companyPhone,
    logoUrl: current.logoUrl,
    accentColor: sanitizeHex(payload.accentColor, current.accentColor),
    headerColor: sanitizeHex(payload.headerColor, current.headerColor),
    documentTitle: String(payload.documentTitle ?? current.documentTitle).slice(
      0,
      60,
    ),
    footerNote: normalizePayslipFooterNote(
      payload.footerNote ?? current.footerNote,
    ),
    currency: String(payload.currency ?? current.currency)
      .slice(0, 8)
      .toUpperCase(),
    showAttendance:
      payload.showAttendance !== undefined
        ? Boolean(payload.showAttendance)
        : current.showAttendance,
    showEmployeeCode:
      payload.showEmployeeCode !== undefined
        ? Boolean(payload.showEmployeeCode)
        : current.showEmployeeCode,
    updatedBy,
  };
  return PayslipTemplate.findOneAndUpdate(
    { tenantId },
    { $set: next },
    { new: true, upsert: true, runValidators: true },
  );
};
