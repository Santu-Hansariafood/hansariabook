import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import Employee from "../models/Employee";
import Tenant from "../models/Tenant";
import User from "../models/User";
import {
  deleteCompanyLogo,
  getCompanyLogoUrl,
  uploadCompanyLogo,
} from "../services/companyLogoService";
import {
  getAdminManagedTenantIds,
  isAdminManagedTenant,
} from "../utils/adminTenantAccess";
import { isValidEmailAddress } from "../utils/employeeFieldValidation";
import {
  normalizeHrTenantIds,
  updateHrTenantAssignments,
} from "../utils/hrTenantAssignments";

const readPositiveInteger = (value, label, maximum) => {
  const amount =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : NaN;
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > maximum) {
    throw {
      statusCode: 400,
      message: `${label} must be a whole number between 1 and ${maximum}`,
    };
  }
  return amount;
};

const makeSlug = (name) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const isTransactionUnavailable = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 20;

export const listTenants = async (req, res) => {
  const managedTenantIds =
    req.user.role === "admin"
      ? await getAdminManagedTenantIds({
          userId: req.user.userId,
          tenantId: req.user.tenantId,
        })
      : null;
  const tenants = await Tenant.find(
    managedTenantIds ? { _id: { $in: managedTenantIds } } : {},
  )
    .select(
      "_id name tagline slug address email phone website logoPath isActive employeeLimit accessDurationDays accessExpiresAt accessConfigured",
    )
    .sort({ createdAt: -1 })
    .lean();
  const tenantIds = tenants.map((tenant) => tenant._id);
  const staff = await User.find({
    role: { $in: ["admin", "hr"] },
    isActive: true,
    $or: [
      { tenantId: { $in: tenantIds } },
      { role: "hr", tenantIds: { $in: tenantIds } },
    ],
  })
    .select("tenantId tenantIds name email role")
    .sort({ createdAt: 1 })
    .lean();
  const firstAdminByTenant = new Map();
  const hrsByTenant = new Map();
  for (const user of staff) {
    const primaryTenantId = user.tenantId.toString();
    if (
      user.role === "admin" &&
      !firstAdminByTenant.has(primaryTenantId)
    ) {
      firstAdminByTenant.set(primaryTenantId, user);
    }
    if (user.role === "hr") {
      const assignedTenantIds = normalizeHrTenantIds(user);
      for (const tenantId of assignedTenantIds) {
        const tenantHrs = hrsByTenant.get(tenantId) ?? [];
        tenantHrs.push({
          id: user._id.toString(),
          name: user.name,
          email: user.email,
        });
        hrsByTenant.set(tenantId, tenantHrs);
      }
    }
  }

  const data = await Promise.all(
    tenants.map(async (tenant) => {
      const activeEmployeeCount = await Employee.countDocuments({
        tenantId: tenant._id,
        isActive: true,
      });
      const admin = firstAdminByTenant.get(tenant._id.toString());
      return {
        ...tenant,
        logoUrl: tenant.logoPath ? getCompanyLogoUrl(tenant.logoPath) : "",
        activeEmployeeCount,
        admin: admin ? { name: admin.name, email: admin.email } : null,
        hrUsers: hrsByTenant.get(tenant._id.toString()) ?? [],
      };
    }),
  );
  res.status(200).json({ success: true, data });
};

export const listHrAccounts = async (req, res) => {
  const managedTenantIds =
    req.user.role === "admin"
      ? await getAdminManagedTenantIds({
          userId: req.user.userId,
          tenantId: req.user.tenantId,
        })
      : null;
  const hrUsers = await User.find({
    role: "hr",
    ...(managedTenantIds && {
      $or: [
        { tenantId: { $in: managedTenantIds } },
        { tenantIds: { $in: managedTenantIds } },
      ],
    }),
  })
    .select("_id name email tenantId tenantIds isActive")
    .sort({ name: 1 })
    .lean();
  const managedTenantSet = managedTenantIds
    ? new Set(managedTenantIds)
    : null;
  res.status(200).json({
    success: true,
    data: hrUsers.map((user) => ({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      isActive: user.isActive,
      tenantIds: normalizeHrTenantIds(user).filter(
        (tenantId) => !managedTenantSet || managedTenantSet.has(tenantId),
      ),
    })),
  });
};

export const updateTenantHrAssignments = async (req, res) => {
  const tenantId = req.params.id;
  const hrUserIds = req.body?.hrUserIds;
  if (
    !mongoose.isValidObjectId(tenantId) ||
    !Array.isArray(hrUserIds) ||
    hrUserIds.length > 500 ||
    hrUserIds.some(
      (id) => typeof id !== "string" || !mongoose.isValidObjectId(id),
    ) ||
    new Set(hrUserIds).size !== hrUserIds.length
  ) {
    throw {
      statusCode: 400,
      message: "Provide a valid list of unique HR account IDs",
    };
  }
  const normalizedTenantId = new mongoose.Types.ObjectId(tenantId).toString();
  const managedTenantIds =
    req.user.role === "admin"
      ? await getAdminManagedTenantIds({
          userId: req.user.userId,
          tenantId: req.user.tenantId,
        })
      : null;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const tenant = await Tenant.findById(tenantId)
        .select("_id createdBy")
        .session(session);
      if (!tenant) {
        throw { statusCode: 404, message: "Company not found" };
      }
      if (
        req.user.role === "admin" &&
        !isAdminManagedTenant(req.user, tenant)
      ) {
        throw {
          statusCode: 403,
          message: "You can only manage HR assignments for your companies",
        };
      }

      const revision = await Tenant.updateOne(
        { _id: tenant._id },
        { $inc: { hrAssignmentVersion: 1 } },
        { session },
      );
      if (revision.matchedCount !== 1) {
        throw { statusCode: 404, message: "Company not found" };
      }

      const currentlyAssigned = await User.find({
        role: "hr",
        $or: [{ tenantId: tenant._id }, { tenantIds: tenant._id }],
      })
        .select("_id tenantId tenantIds")
        .session(session);
      const requestedUsers = await User.find({
        _id: { $in: hrUserIds },
        role: "hr",
        ...(managedTenantIds && {
          $or: [
            { tenantId: { $in: managedTenantIds } },
            { tenantIds: { $in: managedTenantIds } },
          ],
        }),
      })
        .select("_id tenantId tenantIds")
        .session(session);
      if (requestedUsers.length !== hrUserIds.length) {
        throw {
          statusCode: 400,
          message: "One or more selected accounts are not HR users available to you",
        };
      }

      const requestedIds = new Set(hrUserIds);
      const usersById = new Map(
        [...currentlyAssigned, ...requestedUsers].map((user) => [
          user._id.toString(),
          user,
        ]),
      );
      const updates = [];
      for (const user of usersById.values()) {
        const tenantIds = normalizeHrTenantIds(user);
        const isAssigned = tenantIds.includes(normalizedTenantId);
        const shouldBeAssigned = requestedIds.has(user._id.toString());
        if (isAssigned === shouldBeAssigned) continue;

        const assignments = updateHrTenantAssignments(
          user,
          normalizedTenantId,
          shouldBeAssigned,
        );
        if (!assignments) {
          throw {
            statusCode: 409,
            message:
              "Each HR account must remain assigned to at least one company",
          };
        }
        updates.push({
          updateOne: {
            filter: { _id: user._id },
            update: { $set: assignments },
          },
        });
      }
      if (updates.length) await User.bulkWrite(updates, { session });
    });
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      throw {
        statusCode: 503,
        message:
          "HR assignment updates require MongoDB replica-set or sharded-cluster transaction support",
      };
    }
    throw error;
  } finally {
    await session.endSession();
  }
  res.status(200).json({
    success: true,
    data: { tenantId: normalizedTenantId, hrUserIds },
  });
};

export const updateTenantAccess = async (req, res) => {
  const tenantId = req.params.id;
  if (!mongoose.isValidObjectId(tenantId)) {
    throw { statusCode: 400, message: "A valid company ID is required" };
  }
  const employeeLimit = readPositiveInteger(
    req.body?.employeeLimit,
    "Employee limit",
    1000000,
  );
  const accessDurationDays = readPositiveInteger(
    req.body?.accessDurationDays,
    "Access duration",
    36500,
  );
  const grantedAt = new Date();
  const accessExpiresAt = new Date(
    grantedAt.getTime() + accessDurationDays * 24 * 60 * 60 * 1000,
  );
  const tenant = await Tenant.findByIdAndUpdate(
    tenantId,
    {
      $set: {
        employeeLimit,
        accessDurationDays,
        accessExpiresAt,
        accessConfigured: true,
        accessGrantedAt: grantedAt,
        accessUpdatedBy: req.user.userId,
      },
    },
    { new: true, runValidators: true },
  )
    .select(
      "_id employeeLimit accessDurationDays accessExpiresAt accessConfigured",
    )
    .lean();
  if (!tenant) throw { statusCode: 404, message: "Company not found" };
  res.status(200).json({ success: true, data: tenant });
};

export const createTenant = async (req, res) => {
  const {
    tenantName,
    companyTagline,
    companyAddress,
    companyEmail,
    companyPhone,
    companyWebsite,
    adminName,
    adminEmail,
  } = req.body;
  const name = typeof tenantName === "string" ? tenantName.trim() : "";
  const tagline =
    typeof companyTagline === "string" ? companyTagline.trim() : "";
  const address =
    typeof companyAddress === "string" ? companyAddress.trim() : "";
  const email =
    typeof companyEmail === "string" ? companyEmail.trim().toLowerCase() : "";
  const phone = typeof companyPhone === "string" ? companyPhone.trim() : "";
  const website =
    typeof companyWebsite === "string" ? companyWebsite.trim() : "";
  const normalizedAdminName =
    typeof adminName === "string" ? adminName.trim() : "";
  const normalizedEmail =
    typeof adminEmail === "string" ? adminEmail.trim().toLowerCase() : "";
  if (
    !name ||
    name.length > 120 ||
    /[\r\n]/.test(name) ||
    tagline.length > 160 ||
    /[\r\n]/.test(tagline) ||
    !normalizedAdminName ||
    normalizedAdminName.length > 120 ||
    !normalizedEmail ||
    !isValidEmailAddress(normalizedEmail)
  ) {
    throw {
      statusCode: 400,
      message:
        "Company name, admin name, and a valid administrator email are required",
    };
  }
  if (
    address.length > 500 ||
    phone.length > 40 ||
    website.length > 200 ||
    (email && !isValidEmailAddress(email))
  ) {
    throw {
      statusCode: 400,
      message: "Enter valid company contact details",
    };
  }
  if (website) {
    let parsedWebsite;
    try {
      parsedWebsite = new URL(website);
    } catch {
      throw { statusCode: 400, message: "Enter a valid company website URL" };
    }
    if (!["http:", "https:"].includes(parsedWebsite.protocol)) {
      throw { statusCode: 400, message: "Enter a valid company website URL" };
    }
  }
  if (await User.exists({ email: normalizedEmail })) {
    throw {
      statusCode: 409,
      message: "An account with this email already exists",
    };
  }

  const entitlement =
    req.user.role === "superadmin"
      ? {
          employeeLimit: readPositiveInteger(
            req.body?.employeeLimit,
            "Employee limit",
            1000000,
          ),
          accessDurationDays: readPositiveInteger(
            req.body?.accessDurationDays,
            "Access duration",
            36500,
          ),
        }
      : null;
  const tenantAccessFields = entitlement
    ? {
        ...entitlement,
        accessConfigured: true,
        accessGrantedAt: new Date(),
        accessExpiresAt: new Date(
          Date.now() + entitlement.accessDurationDays * 24 * 60 * 60 * 1000,
        ),
        accessUpdatedBy: req.user.userId,
      }
    : { accessConfigured: false };
  const baseSlug = makeSlug(name) || "workspace";
  const tenant = await Tenant.create({
    name,
    tagline,
    address,
    email,
    phone,
    website,
    slug: `${baseSlug}-${Date.now().toString(36)}`,
    activeEmployeeCount: 0,
    isActive: true,
    ...tenantAccessFields,
    createdBy: req.user.userId,
  });
  let logoPath = "";
  try {
    if (req.file) {
      logoPath = await uploadCompanyLogo(tenant._id.toString(), {
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
      });
      tenant.logoPath = logoPath;
      await tenant.save();
    }
    const admin = await User.create({
      tenantId: tenant._id,
      name: normalizedAdminName,
      email: normalizedEmail,
      password: await bcrypt.hash(randomBytes(32).toString("hex"), 12),
      role: "admin",
      isActive: true,
      createdBy: req.user.userId,
    });
    res.status(201).json({
      success: true,
      data: {
        tenant: {
          ...tenant.toObject(),
          logoUrl: logoPath ? getCompanyLogoUrl(logoPath) : "",
        },
        admin: {
          id: admin._id,
          name: admin.name,
          email: admin.email,
        },
      },
    });
  } catch (error) {
    if (logoPath) {
      try {
        await deleteCompanyLogo(logoPath);
      } catch (cleanupError) {
        console.error("Unable to clean up company logo after registration failure:", cleanupError);
      }
    }
    await Tenant.deleteOne({ _id: tenant._id });
    if (error?.code === 11000) {
      throw {
        statusCode: 409,
        message: "An account with this email already exists",
      };
    }
    throw error;
  }
};
