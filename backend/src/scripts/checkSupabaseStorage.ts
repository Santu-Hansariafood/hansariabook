import "../config/loadEnvironment";
import { getSupabaseClient } from "../services/supabaseClient";

const expectedBuckets = [
  {
    id: "attendance-face-images",
    public: false,
    fileSizeLimit: 5 * 1024 * 1024,
    mimeTypes: ["image/jpeg"],
  },
  {
    id: "employee-face-profiles",
    public: false,
    fileSizeLimit: 5 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
  },
  {
    id: "employee-profile-photos",
    public: false,
    fileSizeLimit: 5 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
  },
  {
    id: "office-policies",
    public: false,
    fileSizeLimit: 5 * 1024 * 1024,
    mimeTypes: ["application/pdf"],
  },
  {
    id: "company-logos",
    public: true,
    fileSizeLimit: 2 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png"],
  },
];

const verifyStorage = async () => {
  const storage = getSupabaseClient().storage;
  for (const expected of expectedBuckets) {
    const { data, error } = await storage.getBucket(expected.id);
    if (error || !data) {
      throw new Error(
        `Supabase bucket "${expected.id}" is missing or inaccessible. Run its setup SQL and check server credentials.`,
      );
    }

    const actualMimeTypes = [...(data.allowed_mime_types ?? [])].sort();
    const expectedMimeTypes = [...expected.mimeTypes].sort();
    if (
      data.public !== expected.public ||
      data.file_size_limit !== expected.fileSizeLimit ||
      actualMimeTypes.join(",") !== expectedMimeTypes.join(",")
    ) {
      throw new Error(
        `Supabase bucket "${expected.id}" has unexpected visibility or upload limits. Re-run the matching setup SQL.`,
      );
    }
    console.log(`Supabase bucket ready: ${expected.id}`);
  }
  console.log("Supabase URL, service credentials, and required storage buckets are ready.");
};

verifyStorage().catch((error) => {
  console.error("Supabase storage check failed:", error);
  process.exitCode = 1;
});
