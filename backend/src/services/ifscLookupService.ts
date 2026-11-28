import { isValidIfsc } from "../utils/employeeFieldValidation";
import type { EmployeeBankDetails } from "./employeeRegistrationService";

const lookupCache = new Map<
  string,
  { details: EmployeeBankDetails; expiresAt: number }
>();
const inFlightLookups = new Map<string, Promise<EmployeeBankDetails>>();
const CACHE_DURATION_MS = 24 * 60 * 60 * 1000;

const readText = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

const readIfscDetails = (payload: unknown, requestedIfsc: string) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw {
      statusCode: 502,
      message: "The IFSC lookup returned an invalid response",
    };
  }
  const record = payload as Record<string, unknown>;
  const ifscCode = readText(record.IFSC).toUpperCase();
  const bankName = readText(record.BANK);
  const branchName = readText(record.BRANCH);
  if (
    ifscCode !== requestedIfsc ||
    !bankName ||
    !branchName
  ) {
    throw {
      statusCode: 502,
      message: "The IFSC lookup returned incomplete branch details",
    };
  }
  return {
    ifscCode,
    bankName,
    branchName,
    address: readText(record.ADDRESS),
    city: readText(record.CITY),
    district: readText(record.DISTRICT),
    state: readText(record.STATE),
  } satisfies EmployeeBankDetails;
};

const requestIfscDetails = async (ifscCode: string) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    let response: Response;
    try {
      response = await fetch(`https://ifsc.razorpay.com/${ifscCode}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
    } catch {
      throw {
        statusCode: 503,
        message: "IFSC lookup is temporarily unavailable; try again",
      };
    }
    if (response.status === 404) {
      throw { statusCode: 404, message: "IFSC code was not found" };
    }
    if (!response.ok) {
      throw {
        statusCode: 503,
        message: "IFSC lookup is temporarily unavailable; try again",
      };
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw {
        statusCode: 502,
        message: "The IFSC lookup returned an invalid response",
      };
    }
    return readIfscDetails(payload, ifscCode);
  } finally {
    clearTimeout(timeout);
  }
};

export const lookupIfsc = async (value: unknown) => {
  if (typeof value !== "string") {
    throw { statusCode: 400, message: "IFSC code must be a text value" };
  }
  const ifscCode = value.trim().toUpperCase();
  if (!isValidIfsc(ifscCode)) {
    throw { statusCode: 400, message: "Enter a valid 11-character IFSC code" };
  }

  const cached = lookupCache.get(ifscCode);
  if (cached && cached.expiresAt > Date.now()) return cached.details;
  if (cached) lookupCache.delete(ifscCode);

  const existingLookup = inFlightLookups.get(ifscCode);
  if (existingLookup) return existingLookup;

  const lookup = requestIfscDetails(ifscCode)
    .then((details) => {
      lookupCache.set(ifscCode, {
        details,
        expiresAt: Date.now() + CACHE_DURATION_MS,
      });
      return details;
    })
    .finally(() => inFlightLookups.delete(ifscCode));
  inFlightLookups.set(ifscCode, lookup);
  return lookup;
};
