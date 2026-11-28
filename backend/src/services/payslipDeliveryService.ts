import PayrollRun from "../models/PayrollRun";
import Payslip from "../models/Payslip";
import { sendEmail } from "./emailService";
import { buildPayslipPdf } from "./payslipPdfService";
import { getOrCreatePayslipTemplate } from "./payslipTemplateService";
import { getPayslipPassword } from "./payslipSecurityService";
import { escapeHtml } from "../utils/html";

type PayslipDeliverySummary = {
  sent: number;
  failed: number;
  heldForDateOfBirth: number;
};

const employeePopulate = {
  path: "employeeId",
  select: "name employeeCode email dateOfBirth",
  populate: [
    { path: "departmentId", select: "name" },
    { path: "designationId", select: "title" },
  ],
};

const issuePayslip = async (
  payslip,
  template,
): Promise<"sent" | "alreadySent" | "failed" | "held"> => {
  const employee = payslip.employeeId;
  if (!employee || typeof employee === "string") {
    payslip.isActive = false;
    payslip.emailStatus = "FAILED";
    payslip.emailError = "Employee profile is not available";
    await payslip.save();
    console.error(
      `Payslip ${payslip._id} is held because the employee profile is unavailable.`,
    );
    return "failed";
  }
  if (!employee.dateOfBirth) {
    payslip.isActive = false;
    payslip.emailStatus = "HELD_DOB";
    payslip.emailError = "Employee date of birth is not on file";
    await payslip.save();
    console.warn(
      `Payslip ${payslip._id} is held until the employee date of birth is added.`,
    );
    return "held";
  }

  payslip.isActive = true;
  if (payslip.emailStatus === "SENT") {
    await payslip.save();
    return "alreadySent";
  }
  if (!employee.email?.trim()) {
    payslip.emailStatus = "FAILED";
    payslip.emailError = "Employee registered email is missing";
    await payslip.save();
    console.warn(
      `Payslip ${payslip._id} is available in the portal but cannot be emailed without a registered address.`,
    );
    return "failed";
  }
  const deliveryStartedAt = new Date();
  const claim = await Payslip.updateOne(
    {
      _id: payslip._id,
      $or: [
        { emailStatus: { $in: ["PENDING", "FAILED", "HELD_DOB"] } },
        { emailStatus: { $exists: false } },
        {
          emailStatus: "SENDING",
          emailDeliveryStartedAt: {
            $lt: new Date(deliveryStartedAt.getTime() - 5 * 60 * 1000),
          },
        },
        { emailStatus: "SENDING", emailDeliveryStartedAt: { $exists: false } },
      ],
    },
    {
      $set: {
        emailStatus: "SENDING",
        isActive: true,
        emailDeliveryStartedAt: deliveryStartedAt,
      },
      $unset: { emailError: 1 },
    },
  );
  if (claim.modifiedCount !== 1) return "alreadySent";
  payslip.emailStatus = "SENDING";
  payslip.emailDeliveryStartedAt = deliveryStartedAt;
  payslip.isActive = true;
  payslip.emailError = undefined;
  try {
    const pdf = await buildPayslipPdf({
      payslip: payslip.toObject(),
      template,
      userPassword: getPayslipPassword(employee.dateOfBirth),
    });
    const payrollRun = payslip.payrollRunId;
    const period =
      payrollRun && typeof payrollRun !== "string"
        ? `${String(payrollRun.month).padStart(2, "0")}/${payrollRun.year}`
        : "payroll period";
    const companyName = template.companyName || "Company";
    const companyTagline = template.companyTagline || "";
    const logoHtml = template.logoUrl
      ? `<img src="${escapeHtml(template.logoUrl)}" alt="${escapeHtml(companyName)} logo" width="56" style="display:block;max-width:56px;max-height:56px;object-fit:contain;background:#fff;padding:6px;border-radius:8px">`
      : "";
    const brandHtml = `<div style="font-family:Arial,sans-serif;color:#21352a"><div style="border-bottom:2px solid #14532d;padding:12px 0">${logoHtml}<strong style="font-size:20px;color:#173a29">${escapeHtml(companyName)}</strong>${companyTagline ? `<div style="margin-top:4px;color:#516458">${escapeHtml(companyTagline)}</div>` : ""}</div>`;
    const safeEmployeeName = escapeHtml(employee.name);
    await sendEmail({
      to: employee.email.trim(),
      subject: `${companyName} payslip - ${period}`,
      text: `Hello ${employee.name},\n\nYour approved payslip for ${period} is attached as a password-protected PDF. Open it with your date of birth in DDMMYYYY format. The actual password is not included in this email.\n\nRegards,\n${companyName}${companyTagline ? `\n${companyTagline}` : ""}`,
      html: `${brandHtml}<p>Hello ${safeEmployeeName},</p><p>Your approved payslip for <strong>${escapeHtml(period)}</strong> is attached as a password-protected PDF.</p><p>Open it with your date of birth in DDMMYYYY format. The actual password is not included in this email.</p><p>Regards,<br>${escapeHtml(companyName)}${companyTagline ? `<br>${escapeHtml(companyTagline)}` : ""}</p></div>`,
      attachments: [
        {
          filename: pdf.filename,
          content: pdf.buffer,
          contentType: "application/pdf",
        },
      ],
    });
    payslip.emailStatus = "SENT";
    payslip.emailSentAt = new Date();
    payslip.emailDeliveryStartedAt = undefined;
    await payslip.save();
    return "sent";
  } catch (error) {
    payslip.emailStatus = "FAILED";
    payslip.emailError =
      error instanceof Error
        ? error.message.slice(0, 240)
        : "Payslip email delivery failed";
    payslip.emailDeliveryStartedAt = undefined;
    await payslip.save();
    console.error(
      `Unable to email payslip ${payslip._id} to employee ${employee._id}:`,
      error,
    );
    return "failed";
  }
};

const issuePayslipBatch = async (
  payslips,
  template,
): Promise<PayslipDeliverySummary> => {
  const summary: PayslipDeliverySummary = {
    sent: 0,
    failed: 0,
    heldForDateOfBirth: 0,
  };
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < payslips.length) {
      const payslip = payslips[nextIndex];
      nextIndex += 1;
      const result = await issuePayslip(payslip, template);
      if (result === "sent") summary.sent += 1;
      else if (result === "held") summary.heldForDateOfBirth += 1;
      else if (result === "failed") summary.failed += 1;
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(5, payslips.length) }, () => worker()),
  );
  return summary;
};

const issuePayslipCursor = async (
  query,
  template,
): Promise<PayslipDeliverySummary> => {
  const summary: PayslipDeliverySummary = {
    sent: 0,
    failed: 0,
    heldForDateOfBirth: 0,
  };
  let batch = [];
  const record = (partial: PayslipDeliverySummary) => {
    summary.sent += partial.sent;
    summary.failed += partial.failed;
    summary.heldForDateOfBirth += partial.heldForDateOfBirth;
  };
  for await (const payslip of query.cursor({ batchSize: 25 })) {
    batch.push(payslip);
    if (batch.length === 25) {
      record(await issuePayslipBatch(batch, template));
      batch = [];
    }
  }
  if (batch.length > 0) record(await issuePayslipBatch(batch, template));
  return summary;
};

export const issueApprovedPayslips = async (
  tenantId,
  payrollRunId,
): Promise<PayslipDeliverySummary> => {
  const payrollRun = await PayrollRun.findOne({
    _id: payrollRunId,
    tenantId,
    isActive: true,
    status: { $in: ["APPROVED", "LOCKED", "PAID"] },
  }).select("_id");
  if (!payrollRun) {
    throw {
      statusCode: 409,
      message: "Payslips can only be issued after payroll is approved",
    };
  }
  const template = await getOrCreatePayslipTemplate(tenantId);
  const query = Payslip.find({ tenantId, payrollRunId })
    .populate("payrollRunId", "month year")
    .populate(employeePopulate);
  return issuePayslipCursor(query, template);
};

export const releaseHeldPayslipsForEmployee = async (tenantId, employeeId) => {
  const approvedRunIds = await PayrollRun.find({
    tenantId,
    isActive: true,
    status: { $in: ["APPROVED", "LOCKED", "PAID"] },
  }).distinct("_id");
  const query = Payslip.find({
    tenantId,
    employeeId,
    payrollRunId: { $in: approvedRunIds },
    isActive: false,
    emailStatus: "HELD_DOB",
  })
    .populate("payrollRunId", "month year")
    .populate(employeePopulate);
  const template = await getOrCreatePayslipTemplate(tenantId);
  return issuePayslipCursor(query, template);
};
