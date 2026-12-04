import { api } from "./api";
import type {
  Employee,
  AttendanceMode,
  BloodGroup,
  EmployeeBankDetails,
  FaceProfileStatus,
  PaginatedResult,
  UpcomingBirthday,
} from "../types";

export interface EmployeeEducationRecordInput {
  institution: string;
  boardOrUniversity: string;
  passingYear: string;
  marksOrGrade: string;
}

export type EmployeeEducationQualification =
  | "HIGHER_SECONDARY"
  | "GRADUATION"
  | "MASTERS"
  | "DIPLOMA"
  | "ITI"
  | "CERTIFICATE"
  | "DOCTORATE"
  | "OTHER";

export type EmployeeHighestEducation =
  | "NONE"
  | "SECONDARY"
  | "HIGHER_SECONDARY"
  | "GRADUATION"
  | "MASTERS";

export interface EmployeeAdditionalEducationInput extends EmployeeEducationRecordInput {
  qualification: EmployeeEducationQualification;
  customQualification: string;
}

export interface EmployeeEducationInput {
  secondary: EmployeeEducationRecordInput;
  higherSecondary: EmployeeEducationRecordInput;
  graduation: EmployeeEducationRecordInput;
  masters: EmployeeEducationRecordInput;
  additional: EmployeeAdditionalEducationInput[];
}

export interface EmployeeInput {
  name: string;
  mobile: string;
  email: string;
  guardianName: string;
  emergencyContactNumber: string;
  aadhaarNumber: string;
  panNumber: string;
  voterId?: string;
  bankAccountNumber: string;
  ifscCode: string;
  highestEducation: EmployeeHighestEducation | "";
  education: EmployeeEducationInput;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: BloodGroup | "";
  address?: string;
  village?: string;
  postOffice?: string;
  pinCode?: string;
  district?: string;
  state?: string;
  country?: string;
  pfUan?: string;
  esicNumber?: string;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  joiningDate: string;
  branchId: string;
  departmentId: string;
  designationId: string;
  shiftId: string;
  employmentType: string;
  attendanceMode: AttendanceMode;
}

export interface EmployeeListFilters {
  status?: Employee["status"];
  departmentId?: string;
  shiftId?: string;
}

type EmployeeEducationRecordData = Omit<
  Partial<EmployeeEducationRecordInput>,
  "passingYear"
> & { passingYear?: string | number };

export interface EmployeeEditDetails extends Employee {
  education?: {
    secondary?: EmployeeEducationRecordData;
    higherSecondary?: EmployeeEducationRecordData;
    graduation?: EmployeeEducationRecordData;
    masters?: EmployeeEducationRecordData;
    additional?: Array<
      EmployeeEducationRecordData &
        Partial<
          Pick<
            EmployeeAdditionalEducationInput,
            "qualification" | "customQualification"
          >
        >
    >;
  } | null;
  hasAadhaar: boolean;
  hasPan: boolean;
  hasVoterId: boolean;
  hasBankAccount: boolean;
}

export type EmployeeUpdateInput = EmployeeInput & {
  replaceEducation?: boolean;
};

export interface EmployeeSalaryInput {
  salaryType: "MONTHLY";
  basicSalary: number;
  hra: number;
  conveyance: number;
  specialAllowance: number;
  pfDeduction: number;
  employerPfContribution: number;
  esiDeduction: number;
  ptDeduction: number;
}

export interface EmployeeProfilePhotoUpdate {
  profilePhoto: string;
  faceProfile: FaceProfileStatus | null;
}

export interface EmployeeImportRow {
  rowNumber: number;
  name: string;
  mobile: string;
  email: string;
  guardianName: string;
  emergencyContactNumber: string;
  aadhaarNumber: string;
  panNumber: string;
  voterId?: string;
  bankAccountNumber: string;
  ifscCode: string;
  secondaryInstitution: string;
  secondaryBoardOrUniversity: string;
  secondaryPassingYear: string;
  secondaryMarksOrGrade: string;
  higherSecondaryInstitution: string;
  higherSecondaryBoardOrUniversity: string;
  higherSecondaryPassingYear: string;
  higherSecondaryMarksOrGrade: string;
  graduationInstitution: string;
  graduationBoardOrUniversity: string;
  graduationPassingYear: string;
  graduationMarksOrGrade: string;
  mastersInstitution: string;
  mastersBoardOrUniversity: string;
  mastersPassingYear: string;
  mastersMarksOrGrade: string;
  dateOfBirth: string;
  gender: string;
  bloodGroup: string;
  address?: string;
  village?: string;
  postOffice?: string;
  pinCode?: string;
  district?: string;
  state?: string;
  country?: string;
  joiningDate: string;
  branchName: string;
  departmentName: string;
  designationTitle: string;
  shiftName: string;
  employmentType: string;
  pfUan?: string;
  esicNumber?: string;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  salaryType: string;
  basicSalary: number | string;
  hra: number | string;
  conveyance: number | string;
  specialAllowance: number | string;
  pfDeduction: number | string;
  employerPfContribution: number | string;
  esiDeduction: number | string;
  ptDeduction: number | string;
}

export interface EmployeeImportResult {
  rowNumber: number;
  name: string;
  status: "created" | "failed";
  employeeCode?: string;
  accountLinked?: boolean;
  message?: string;
}

export const EMPLOYEE_PAGE_SIZE = 20;

const getEmployeePage = async (
  page = 1,
  filters: EmployeeListFilters = {},
): Promise<PaginatedResult<Employee>> => {
  const payload = (
    await api.get("/api/employees", {
      params: {
        page,
        limit: EMPLOYEE_PAGE_SIZE,
        status: filters.status,
        departmentId: filters.departmentId,
        shiftId: filters.shiftId,
      },
    })
  ).data.data;
  const pagination = payload?.pagination;
  return {
    items: Array.isArray(payload?.items) ? payload.items : [],
    pagination: {
      total: pagination?.total ?? 0,
      page: pagination?.page ?? page,
      limit: pagination?.limit ?? EMPLOYEE_PAGE_SIZE,
      totalPages: pagination?.totalPages ?? pagination?.pages ?? 0,
    },
  };
};

export const employeeService = {
  getAll: getEmployeePage,
  getUpcomingBirthdays: async (): Promise<UpcomingBirthday[]> => {
    const data = (await api.get("/api/employees/upcoming-birthdays")).data
      ?.data;
    return Array.isArray(data?.items) ? (data.items as UpcomingBirthday[]) : [];
  },
  getAllPages: async (): Promise<Employee[]> => {
    const firstPage = await getEmployeePage(1);
    const employees = [...firstPage.items];
    for (let page = 2; page <= firstPage.pagination.totalPages; page += 5) {
      const pageResults = await Promise.all(
        Array.from(
          {
            length: Math.min(5, firstPage.pagination.totalPages - page + 1),
          },
          (_, index) => getEmployeePage(page + index),
        ),
      );
      employees.push(...pageResults.flatMap((result) => result.items));
    }
    return employees;
  },
  getById: async (id: string): Promise<Employee> => {
    return (await api.get(`/api/employees/${id}`)).data.data as Employee;
  },
  getEditDetails: async (id: string): Promise<EmployeeEditDetails> => {
    return (
      await api.get(`/api/employees/${id}/edit-details`)
    ).data.data as EmployeeEditDetails;
  },
  getProfilePhoto: async (id: string): Promise<string | null> => {
    return (
      await api.get(`/api/employees/${id}/profile-photo`)
    ).data.data.profilePhoto as string | null;
  },
  updateProfilePhoto: async (
    id: string,
    image: Blob,
    faceConsent: boolean,
  ): Promise<EmployeeProfilePhotoUpdate> => {
    const formData = new FormData();
    formData.append("image", image, "employee-profile-photo.jpg");
    formData.append("faceConsent", String(faceConsent));
    const response = await api.put(
      `/api/employees/${id}/profile-photo`,
      formData,
    );
    const result = response.data?.data;
    if (typeof result?.profilePhoto !== "string") {
      throw new Error("The employee photo update response was invalid.");
    }
    return {
      profilePhoto: result.profilePhoto,
      faceProfile: result.faceProfile ?? null,
    };
  },
  lookupIfsc: async (ifsc: string): Promise<EmployeeBankDetails> => {
    return (
      await api.get("/api/employees/ifsc", { params: { ifsc } })
    ).data.data as EmployeeBankDetails;
  },
  updateStatus: async (
    id: string,
    status: "ACTIVE" | "INACTIVE" | "TERMINATED",
  ): Promise<Employee> => {
    return (await api.patch(`/api/employees/${id}/status`, { status })).data
      .data as Employee;
  },
  create: async (
    data: EmployeeInput & {
      salaryStructure: EmployeeSalaryInput;
    },
  ): Promise<Employee> => {
    return (await api.post("/api/employees", data)).data.data as Employee;
  },
  bulkImport: async (
    rows: EmployeeImportRow[],
  ): Promise<{
    created: number;
    failed: number;
    results: EmployeeImportResult[];
  }> => {
    return (await api.post("/api/employees/bulk", { rows })).data.data as {
      created: number;
      failed: number;
      results: EmployeeImportResult[];
    };
  },
  getFaceProfile: async (id: string): Promise<FaceProfileStatus> => {
    return (await api.get(`/api/employees/${id}/face-profile`)).data
      .data as FaceProfileStatus;
  },
  deleteFaceProfile: async (id: string): Promise<void> => {
    await api.delete(`/api/employees/${id}/face-profile`);
  },
  update: async (
    id: string,
    data: EmployeeUpdateInput,
  ): Promise<Employee> => {
    return (await api.put(`/api/employees/${id}`, data)).data.data as Employee;
  },
};
