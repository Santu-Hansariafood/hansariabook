import Tenant from "../models/Tenant";
import {
  deleteCompanyLogo,
  getCompanyLogoUrl,
  uploadCompanyLogo,
} from "../services/companyLogoService";
import { isValidEmailAddress } from "../utils/employeeFieldValidation";

const getCompanyBranding = async (tenantId: string) => {
  const tenant = await Tenant.findOne({
    _id: tenantId,
    isActive: true,
  })
    .select("_id name tagline address email phone logoPath")
    .lean();
  if (!tenant) {
    throw { statusCode: 404, message: "Company details are not available" };
  }
  return {
    id: tenant._id.toString(),
    name: tenant.name,
    tagline: tenant.tagline ?? "",
    address: tenant.address ?? "",
    email: tenant.email ?? "",
    phone: tenant.phone ?? "",
    logoUrl: tenant.logoPath ? getCompanyLogoUrl(tenant.logoPath) : "",
  };
};

export const readCompanyBranding = async (req, res) => {
  if (!req.user.tenantId) {
    throw { statusCode: 403, message: "A company is required" };
  }
  res.status(200).json({
    success: true,
    data: await getCompanyBranding(req.user.tenantId),
  });
};

export const updateCompanyBranding = async (req, res) => {
  const tenantId = req.user.tenantId;
  if (!tenantId) {
    throw { statusCode: 403, message: "A company is required" };
  }
  const current = await Tenant.findOne({
    _id: tenantId,
    isActive: true,
  }).select("_id name tagline address email phone logoPath");
  if (!current) {
    throw { statusCode: 404, message: "Company details are not available" };
  }

  const readText = (field: string, existing: string, maxLength: number) => {
    const value = req.body?.[field];
    if (value === undefined) return existing;
    if (typeof value !== "string" || value.trim().length > maxLength) {
      throw {
        statusCode: 400,
        message: `${field} must be ${maxLength} characters or fewer`,
      };
    }
    return value.trim();
  };

  const name = readText("name", current.name, 120);
  const tagline = readText("tagline", current.tagline ?? "", 160);
  const address = readText("address", current.address ?? "", 500);
  const email = readText("email", current.email ?? "", 254).toLowerCase();
  const phone = readText("phone", current.phone ?? "", 40);
  const removeLogo = req.body?.removeLogo;
  if (removeLogo !== undefined && !["true", "false"].includes(removeLogo)) {
    throw { statusCode: 400, message: "Logo removal value is invalid" };
  }
  if (!name) {
    throw { statusCode: 400, message: "Company name is required" };
  }
  if (/[\r\n]/.test(name) || /[\r\n]/.test(tagline)) {
    throw {
      statusCode: 400,
      message: "Company name and tagline must each be a single line",
    };
  }
  if (email && !isValidEmailAddress(email)) {
    throw { statusCode: 400, message: "Enter a valid company email address" };
  }
  if (removeLogo === "true" && req.file) {
    throw {
      statusCode: 400,
      message: "Upload a replacement logo or remove the current logo, not both",
    };
  }

  const previousLogoPath = current.logoPath;
  const uploadedLogoPath = req.file
    ? await uploadCompanyLogo(tenantId, {
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
      })
    : undefined;
  const update = {
    $set: {
      name,
      tagline,
      address,
      email,
      phone,
      ...(uploadedLogoPath && { logoPath: uploadedLogoPath }),
    },
    ...(removeLogo === "true" && { $unset: { logoPath: 1 } }),
  };

  let updated;
  try {
    updated = await Tenant.findOneAndUpdate(
      { _id: tenantId, isActive: true },
      update,
      { new: true, runValidators: true },
    )
      .select("_id name tagline address email phone logoPath")
      .lean();
  } catch (error) {
    if (uploadedLogoPath) {
      try {
        await deleteCompanyLogo(uploadedLogoPath);
      } catch (cleanupError) {
        console.error(
          "Unable to clean up replacement company logo after branding update failure:",
          cleanupError,
        );
      }
    }
    throw error;
  }
  if (!updated) {
    if (uploadedLogoPath) await deleteCompanyLogo(uploadedLogoPath);
    throw { statusCode: 404, message: "Company details are not available" };
  }

  const nextLogoPath = updated.logoPath;
  if (
    previousLogoPath &&
    previousLogoPath !== nextLogoPath
  ) {
    try {
      await deleteCompanyLogo(previousLogoPath);
    } catch (cleanupError) {
      console.error(
        "Unable to remove the previous company logo after branding update:",
        cleanupError,
      );
    }
  }

  res.status(200).json({
    success: true,
    data: {
      id: updated._id.toString(),
      name: updated.name,
      tagline: updated.tagline ?? "",
      address: updated.address ?? "",
      email: updated.email ?? "",
      phone: updated.phone ?? "",
      logoUrl: updated.logoPath ? getCompanyLogoUrl(updated.logoPath) : "",
    },
  });
};
