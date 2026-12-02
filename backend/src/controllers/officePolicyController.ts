import OfficePolicy from "../models/OfficePolicy";
import {
  enqueueCurrentOfficePolicyEmails,
  processPendingEmailOutbox,
} from "../services/emailOutboxService";
import { isEmailConfigured } from "../services/emailService";
import {
  deleteOfficePolicyPdf,
  getOfficePolicyPdfUrl,
  uploadOfficePolicyPdf,
} from "../services/officePolicyPdfService";
import {
  normalizePolicyPoints,
  validateOfficePolicyPdf,
} from "../services/officePolicyValidation";

export const getOfficePolicy = async (req, res) => {
  const policy = await OfficePolicy.findOne({
    tenantId: req.user.tenantId,
  }).lean();
  const pdfUrl =
    policy?.pdfStoragePath
      ? await getOfficePolicyPdfUrl(policy.pdfStoragePath)
      : undefined;
  res.status(200).json({
    success: true,
    data: {
      policy: policy ? { ...policy, ...(pdfUrl && { pdfUrl }) } : null,
      emailConfigured: isEmailConfigured(),
    },
  });
};

export const saveOfficePolicy = async (req, res) => {
  const content = normalizePolicyPoints(req.body?.content);
  const sendEmail = req.body?.sendEmail === "true" || req.body?.sendEmail === true;
  if (
    req.body?.sendEmail !== undefined &&
    !["true", "false", true, false].includes(req.body.sendEmail)
  ) {
    throw { statusCode: 400, message: "Choose whether to email the office policy" };
  }
  if (sendEmail && !isEmailConfigured()) {
    throw {
      statusCode: 503,
      message: "Email delivery is not configured; office policy was not changed",
    };
  }

  const existing = await OfficePolicy.findOne({ tenantId: req.user.tenantId });
  const uploadedPdf = req.file
    ? validateOfficePolicyPdf(req.file)
    : undefined;
  if (!existing?.pdfStoragePath && !uploadedPdf) {
    throw {
      statusCode: 400,
      message: "Upload a PDF office policy before publishing",
    };
  }

  const uploadedPath = uploadedPdf
    ? await uploadOfficePolicyPdf(req.user.tenantId, {
        buffer: req.file.buffer,
        filename: uploadedPdf.filename,
      })
    : undefined;
  const pdfStoragePath = uploadedPath ?? existing?.pdfStoragePath;
  const pdfFilename = uploadedPdf?.filename ?? existing?.pdfFilename;
  const pdfSize = uploadedPdf?.size ?? existing?.pdfSize;
  let policy;
  try {
    const policyChanged =
      !existing ||
      existing.content !== content ||
      Boolean(uploadedPath);
    if (!existing) {
      policy = await OfficePolicy.create({
        tenantId: req.user.tenantId,
        content,
        pdfStoragePath,
        pdfFilename,
        pdfSize,
        version: 1,
        updatedBy: req.user.userId,
      });
    } else if (policyChanged) {
      policy = await OfficePolicy.findOneAndUpdate(
        { _id: existing._id, tenantId: req.user.tenantId },
        {
          $set: {
            content,
            pdfStoragePath,
            pdfFilename,
            pdfSize,
            updatedBy: req.user.userId,
          },
          $inc: { version: 1 },
        },
        { new: true, runValidators: true },
      );
    } else {
      policy = existing;
    }
  } catch (error) {
    if (uploadedPath) {
      await deleteOfficePolicyPdf(uploadedPath);
    }
    throw error;
  }

  if (!policy) throw new Error("Office policy could not be saved");
  const queued = sendEmail
    ? await enqueueCurrentOfficePolicyEmails(
        req.user.tenantId,
        req.user.role === "hr" ? req.user.employeeIds : undefined,
        true,
      )
    : 0;
  if (queued > 0) {
    void processPendingEmailOutbox().catch((error) => {
      console.error("Unable to start office policy email delivery:", error);
    });
  }
  const policyWithPreview = policy.toObject
    ? policy.toObject()
    : { ...policy };
  const pdfUrl = policyWithPreview.pdfStoragePath
    ? await getOfficePolicyPdfUrl(
      policyWithPreview.pdfStoragePath,
    )
    : undefined;
  res.status(200).json({
    success: true,
    data: {
      policy: { ...policyWithPreview, ...(pdfUrl && { pdfUrl }) },
      queued,
      emailConfigured: isEmailConfigured(),
    },
    message: sendEmail
      ? queued
        ? `Office policy saved; ${queued} employee email(s) queued with the PDF attached.`
        : "Office policy saved; no active employees with email addresses were found."
      : "Office policy saved without sending email.",
  });
};
