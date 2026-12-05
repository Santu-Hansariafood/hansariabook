import mongoose from "mongoose";
import { employeeFieldRegex } from "../utils/employeeFieldValidation";

const educationRecordSchema = new mongoose.Schema(
  {
    institution: { type: String, required: true, trim: true, maxlength: 160 },
    boardOrUniversity: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    passingYear: { type: Number, required: true, min: 1900 },
    marksOrGrade: { type: String, required: true, trim: true, maxlength: 32 },
  },
  { _id: false },
);

const additionalEducationRecordSchema = new mongoose.Schema(
  {
    qualification: {
      type: String,
      required: true,
      enum: [
        "HIGHER_SECONDARY",
        "GRADUATION",
        "MASTERS",
        "DIPLOMA",
        "ITI",
        "CERTIFICATE",
        "DOCTORATE",
        "OTHER",
      ],
    },
    customQualification: { type: String, trim: true, maxlength: 120 },
    institution: { type: String, required: true, trim: true, maxlength: 160 },
    boardOrUniversity: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    passingYear: { type: Number, required: true, min: 1900 },
    marksOrGrade: { type: String, required: true, trim: true, maxlength: 32 },
  },
  { _id: false },
);

const educationSchema = new mongoose.Schema(
  {
    secondary: { type: educationRecordSchema },
    higherSecondary: { type: educationRecordSchema },
    graduation: { type: educationRecordSchema },
    masters: { type: educationRecordSchema },
    additional: {
      type: [additionalEducationRecordSchema],
      default: [],
      validate: {
        validator: (records: unknown[]) => records.length <= 10,
        message: "At most 10 additional education records are allowed",
      },
    },
  },
  { _id: false },
);

const omitPrivateEmployeeFields = (_document, value) => {
  delete value.aadhaarEncrypted;
  delete value.panEncrypted;
  delete value.voterIdEncrypted;
  delete value.bankAccountEncrypted;
  delete value.education;
  delete value.attendanceSelfieConsentAt;
  return value;
};

const employeeSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    employeeCode: { type: String, required: true, trim: true },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      match: employeeFieldRegex.name,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
      minlength: 7,
      maxlength: 32,
      match: employeeFieldRegex.mobile,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: employeeFieldRegex.email,
    },
    aadhaarEncrypted: { type: String, required: true, select: false },
    panEncrypted: { type: String, required: true, select: false },
    voterIdEncrypted: { type: String, select: false },
    bankAccountEncrypted: { type: String, required: true, select: false },
    ifscCode: {
      type: String,
      required: true,
      match: employeeFieldRegex.ifsc,
    },
    bankDetails: {
      ifscCode: {
        type: String,
        required: true,
        match: employeeFieldRegex.ifsc,
      },
      bankName: { type: String, required: true, trim: true },
      branchName: { type: String, required: true, trim: true },
      address: { type: String, trim: true },
      city: { type: String, trim: true },
      district: { type: String, trim: true },
      state: { type: String, trim: true },
    },
    education: { type: educationSchema, select: false },
    dateOfBirth: { type: Date },
    gender: { type: String, enum: ["FEMALE", "MALE", "NON_BINARY", "OTHER"] },
    bloodGroup: {
      type: String,
      enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
    },
    address: { type: String, trim: true, maxlength: 1000 },
    village: { type: String, trim: true, maxlength: 120 },
    postOffice: { type: String, trim: true, maxlength: 120 },
    pinCode: { type: String, trim: true, match: employeeFieldRegex.pinCode },
    district: { type: String, trim: true, maxlength: 120 },
    state: { type: String, trim: true, maxlength: 120 },
    country: { type: String, trim: true, maxlength: 80, default: "India" },
    guardianName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      match: employeeFieldRegex.name,
    },
    emergencyContactNumber: {
      type: String,
      required: true,
      trim: true,
      minlength: 7,
      maxlength: 32,
      match: employeeFieldRegex.mobile,
    },
    highestEducation: {
      type: String,
      enum: ["NONE", "SECONDARY", "HIGHER_SECONDARY", "GRADUATION", "MASTERS"],
      default: "NONE",
    },
    pfUan: {
      type: String,
      trim: true,
      match: employeeFieldRegex.pfUan,
    },
    esicNumber: { type: String, trim: true, maxlength: 32 },
    insuranceProvider: { type: String, trim: true, maxlength: 120 },
    insurancePolicyNumber: { type: String, trim: true, maxlength: 64 },
    profilePhoto: { type: String, maxlength: 2048 },
    joiningDate: { type: Date, required: true },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: true,
    },
    designationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Designation",
      required: true,
    },
    reportingManagerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
    },
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shift",
      required: true,
    },
    employmentType: {
      type: String,
      required: true,
      enum: ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"],
    },
    attendanceMode: {
      type: String,
      enum: ["FACE_ONLY", "FACE_WITH_LOCATION"],
      default: "FACE_ONLY",
    },
    attendanceSelfieConsentAt: { type: Date },
    status: {
      type: String,
      required: true,
      enum: ["ACTIVE", "INACTIVE", "TERMINATED"],
      default: "ACTIVE",
    },
    isActive: { type: Boolean, required: true, default: true },
    policyDeliveryGeneration: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  {
    timestamps: true,
    toJSON: { transform: omitPrivateEmployeeFields },
    toObject: { transform: omitPrivateEmployeeFields },
  },
);

employeeSchema.index({ branchId: 1 });
employeeSchema.index({ departmentId: 1 });
employeeSchema.index({ tenantId: 1, isActive: 1, status: 1 });
employeeSchema.index(
  { tenantId: 1, employeeCode: 1 },
  { unique: true, name: "tenant_employee_code_unique" },
);
employeeSchema.index({ tenantId: 1, branchId: 1, isActive: 1 });
employeeSchema.index({ tenantId: 1, departmentId: 1, isActive: 1 });

export default mongoose.model("Employee", employeeSchema);
