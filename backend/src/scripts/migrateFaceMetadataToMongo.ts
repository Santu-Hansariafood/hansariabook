import "../config/loadEnvironment";
import { createClient } from "@supabase/supabase-js";
import mongoose from "mongoose";
import { connectDatabase } from "../config/database";
import AttendanceFaceImageRegistry from "../models/AttendanceFaceImageRegistry";
import EmployeeFaceProfile from "../models/EmployeeFaceProfile";

const pageSize = 500;

const getSupabaseClient = () => {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required to migrate existing face metadata",
    );
  }
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
};

const migrateProfiles = async (
  client: ReturnType<typeof getSupabaseClient>,
) => {
  let offset = 0;
  let migrated = 0;
  while (true) {
    const { data, error } = await client
      .from("employee_face_profiles")
      .select(
        "tenant_id, employee_id, embedding, profile_image_path, consent_at, created_at",
      )
      .order("tenant_id", { ascending: true })
      .order("employee_id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) {
      throw new Error(`Unable to read legacy face profiles: ${error.message}`);
    }
    if (data.length === 0) break;

    await EmployeeFaceProfile.bulkWrite(
      data.map((profile) => ({
        updateOne: {
          filter: {
            tenantId: profile.tenant_id,
            employeeId: profile.employee_id,
          },
          update: {
            $setOnInsert: {
              embedding: profile.embedding,
              profileImagePath: profile.profile_image_path,
              consentAt: new Date(profile.consent_at),
              createdAt: new Date(profile.created_at),
            },
          },
          upsert: true,
        },
      })),
      { ordered: true },
    );
    migrated += data.length;
    offset += data.length;
    if (data.length < pageSize) break;
  }
  return migrated;
};

const migrateImageRegistry = async (
  client: ReturnType<typeof getSupabaseClient>,
) => {
  let offset = 0;
  let migrated = 0;
  while (true) {
    const { data, error } = await client
      .from("attendance_face_image_registry")
      .select("object_path, tenant_id, employee_id, created_at")
      .order("object_path", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) {
      throw new Error(
        `Unable to read legacy attendance image registry: ${error.message}`,
      );
    }
    if (data.length === 0) break;

    await AttendanceFaceImageRegistry.bulkWrite(
      data.map((image) => ({
        updateOne: {
          filter: { objectPath: image.object_path },
          update: {
            $setOnInsert: {
              objectPath: image.object_path,
              tenantId: image.tenant_id,
              employeeId: image.employee_id,
              createdAt: new Date(image.created_at),
            },
          },
          upsert: true,
        },
      })),
      { ordered: true },
    );
    migrated += data.length;
    offset += data.length;
    if (data.length < pageSize) break;
  }
  return migrated;
};

const migrate = async () => {
  const client = getSupabaseClient();
  await connectDatabase();
  await EmployeeFaceProfile.createIndexes();
  await AttendanceFaceImageRegistry.createIndexes();

  const profiles = await migrateProfiles(client);
  const images = await migrateImageRegistry(client);
  console.log(
    `Migrated ${profiles} face profiles and ${images} attendance image records to MongoDB. Supabase source records were left unchanged.`,
  );
};

migrate()
  .catch((error) => {
    console.error("Face metadata migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
