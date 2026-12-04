import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Camera,
  CameraOff,
  Download,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  IdCard,
  Mail,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import EmployeeIdCard from "../../components/employee/EmployeeIdCard";
import EmployeeEmailSignature from "../../components/employee/EmployeeEmailSignature";
import DataTable, {
  type DataTableColumn,
} from "../../components/ui/DataTable";
import LazyImage from "../../components/ui/LazyImage";
import {
  CheckboxField,
  InputField,
  SelectField,
  TextareaField,
} from "../../components/ui/Field";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import stateCityData from "../../data/state-city.json";
import { api } from "../../services/api";
import {
  EMPLOYEE_PAGE_SIZE,
  employeeService,
  type EmployeeImportResult,
  type EmployeeImportRow,
  type EmployeeInput,
  type EmployeeListFilters,
  type EmployeeAdditionalEducationInput,
  type EmployeeEditDetails,
  type EmployeeEducationInput,
  type EmployeeEducationQualification,
  type EmployeeHighestEducation,
  type EmployeeSalaryInput,
} from "../../services/employeeService";
import { salaryStructureService } from "../../services/salaryStructureService";
import { extractErrorMessage } from "../../utils/errorHandler";
import {
  downloadEmployeeTemplate,
  parseEmployeeWorkbook,
} from "../../utils/employeeSpreadsheet";
import type {
  Employee,
  EmployeeBankDetails,
  SalaryStructure,
} from "../../types";
import {
  employeeFieldRegex,
  isValidAadhaar,
  isValidEmployeeBloodGroup,
  isValidEmployeeDateOfBirth,
  isValidEmployeeGender,
  isValidEmailAddress,
  isValidEmployeeMobile,
  isValidEmployeeName,
  isValidIfsc,
  isValidPan,
  isValidPfUan,
} from "../../../../backend/src/utils/employeeFieldValidation";

interface LookupOption {
  _id: string;
  name?: string;
  title?: string;
}

type LookupKind = "branches" | "departments" | "designations" | "shifts";
type LookupField = "branchId" | "departmentId" | "designationId" | "shiftId";
type EmployeeLetterType = "joining" | "experience" | "bonus";
type EmployeeLetterhead = "company" | "text";

const educationQualificationOptions: {
  value: EmployeeEducationQualification;
  label: string;
}[] = [
  { value: "HIGHER_SECONDARY", label: "Higher Secondary" },
  { value: "GRADUATION", label: "Graduation" },
  { value: "MASTERS", label: "Masters" },
  { value: "DIPLOMA", label: "Diploma" },
  { value: "ITI", label: "ITI" },
  { value: "CERTIFICATE", label: "Certificate" },
  { value: "DOCTORATE", label: "Doctorate / PhD" },
  { value: "OTHER", label: "Other" },
];

const highestEducationOptions: {
  value: EmployeeHighestEducation;
  label: string;
}[] = [
  { value: "NONE", label: "No education" },
  { value: "SECONDARY", label: "Secondary" },
  { value: "HIGHER_SECONDARY", label: "Higher Secondary (10+2)" },
  { value: "GRADUATION", label: "Graduation" },
  { value: "MASTERS", label: "Masters" },
];

type EducationRecordKey =
  | "secondary"
  | "higherSecondary"
  | "graduation"
  | "masters";

const educationSections: {
  key: EducationRecordKey;
  level: Exclude<EmployeeHighestEducation, "NONE">;
  label: string;
}[] = [
  { key: "secondary", level: "SECONDARY", label: "Secondary" },
  {
    key: "higherSecondary",
    level: "HIGHER_SECONDARY",
    label: "Higher Secondary (10+2)",
  },
  { key: "graduation", level: "GRADUATION", label: "Graduation" },
  { key: "masters", level: "MASTERS", label: "Masters" },
];

const employeeLetterTypes: { type: EmployeeLetterType; label: string }[] = [
  { type: "joining", label: "Appointment letter" },
  { type: "experience", label: "Experience letter" },
  { type: "bonus", label: "Bonus letter" },
];

const lookupKindByField: Record<LookupField, LookupKind> = {
  branchId: "branches",
  departmentId: "departments",
  designationId: "designations",
  shiftId: "shifts",
};

const lookupFieldByKind: Record<LookupKind, LookupField> = {
  branches: "branchId",
  departments: "departmentId",
  designations: "designationId",
  shifts: "shiftId",
};

interface LookupDraft {
  kind: LookupKind;
  name: string;
  startTime: string;
  endTime: string;
}

interface EmployeeFormValues extends EmployeeInput {
  status: Employee["status"];
}

type SalaryAmountField = Exclude<keyof EmployeeSalaryInput, "salaryType">;

interface SalaryFormValues {
  salaryType: "MONTHLY";
  basicSalary: string;
  hra: string;
  conveyance: string;
  specialAllowance: string;
  pfDeduction: string;
  employerPfContribution: string;
  esiDeduction: string;
  ptDeduction: string;
}

const createEmptyEducationRecord = () => ({
  institution: "",
  boardOrUniversity: "",
  passingYear: "",
  marksOrGrade: "",
});

const createEmptyAdditionalEducation =
  (): EmployeeAdditionalEducationInput => ({
    qualification: "HIGHER_SECONDARY",
    customQualification: "",
    institution: "",
    boardOrUniversity: "",
    passingYear: "",
    marksOrGrade: "",
  });

const createEmptyEducation = (): EmployeeEducationInput => ({
  secondary: createEmptyEducationRecord(),
  higherSecondary: createEmptyEducationRecord(),
  graduation: createEmptyEducationRecord(),
  masters: createEmptyEducationRecord(),
  additional: [],
});

type EmployeeEducationRecordData = NonNullable<
  EmployeeEditDetails["education"]
>["secondary"];

const normalizeEducationRecord = (
  record: EmployeeEducationRecordData,
) => ({
  ...createEmptyEducationRecord(),
  ...record,
  passingYear:
    record?.passingYear === undefined || record.passingYear === null
      ? ""
      : String(record.passingYear),
});

const emptyForm: EmployeeFormValues = {
  name: "",
  mobile: "",
  email: "",
  guardianName: "",
  emergencyContactNumber: "",
  aadhaarNumber: "",
  panNumber: "",
  voterId: "",
  bankAccountNumber: "",
  ifscCode: "",
  highestEducation: "NONE",
  education: createEmptyEducation(),
  dateOfBirth: "",
  gender: "",
  bloodGroup: "",
  address: "",
  village: "",
  postOffice: "",
  pinCode: "",
  district: "",
  state: "",
  country: "India",
  pfUan: "",
  esicNumber: "",
  insuranceProvider: "",
  insurancePolicyNumber: "",
  joiningDate: "",
  branchId: "",
  departmentId: "",
  designationId: "",
  shiftId: "",
  employmentType: "FULL_TIME",
  attendanceMode: "FACE_ONLY",
  status: "ACTIVE",
};

const emptySalaryForm: SalaryFormValues = {
  salaryType: "MONTHLY",
  basicSalary: "0",
  hra: "0",
  conveyance: "0",
  specialAllowance: "0",
  pfDeduction: "0",
  employerPfContribution: "0",
  esiDeduction: "0",
  ptDeduction: "0",
};

const toSalaryForm = (
  salary: SalaryStructure | null,
): SalaryFormValues =>
  salary
    ? {
        salaryType: "MONTHLY",
        basicSalary: String(salary.basicSalary),
        hra: String(salary.hra),
        conveyance: String(salary.conveyance),
        specialAllowance: String(salary.specialAllowance),
        pfDeduction: String(salary.pfDeduction),
        employerPfContribution: String(salary.employerPfContribution ?? 0),
        esiDeduction: String(salary.esiDeduction),
        ptDeduction: String(salary.ptDeduction),
      }
    : emptySalaryForm;

const emptySensitiveValueStatus = {
  hasAadhaar: false,
  hasPan: false,
  hasVoterId: false,
  hasBankAccount: false,
};

const salaryFields: { key: SalaryAmountField; label: string }[] = [
  { key: "basicSalary", label: "Basic salary" },
  { key: "hra", label: "House rent allowance" },
  { key: "conveyance", label: "Conveyance allowance" },
  { key: "specialAllowance", label: "Special allowance" },
  { key: "pfDeduction", label: "Employee PF contribution" },
  { key: "employerPfContribution", label: "Employer PF contribution (optional)" },
  { key: "esiDeduction", label: "Employee insurance (ESI)" },
  { key: "ptDeduction", label: "Professional tax" },
];
const formatRupees = (amount: number) =>
  amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
const getIndiaDateInputValue = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: "year" | "month" | "day") =>
    parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const EmployeeList = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [lookups, setLookups] = useState<Record<string, LookupOption[]>>({});
  const [form, setForm] = useState<EmployeeFormValues>(emptyForm);
  const [ifscDetails, setIfscDetails] =
    useState<EmployeeBankDetails | null>(null);
  const [isLookingUpIfsc, setIsLookingUpIfsc] = useState(false);
  const [lookupDraft, setLookupDraft] = useState<LookupDraft | null>(null);
  const [isCreatingLookup, setIsCreatingLookup] = useState(false);
  const [salaryForm, setSalaryForm] =
    useState<SalaryFormValues>(emptySalaryForm);
  const [salaryStructureId, setSalaryStructureId] = useState<string | null>(
    null,
  );
  const [sensitiveValueStatus, setSensitiveValueStatus] = useState(
    emptySensitiveValueStatus,
  );
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [loadingEditEmployeeId, setLoadingEditEmployeeId] = useState<
    string | null
  >(null);
  const [idCardEmployee, setIdCardEmployee] = useState<Employee | null>(null);
  const [signatureEmployee, setSignatureEmployee] = useState<Employee | null>(
    null,
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [documentEmployee, setDocumentEmployee] = useState<Employee | null>(
    null,
  );
  const [documentType, setDocumentType] =
    useState<EmployeeLetterType>("joining");
  const [documentLetterhead, setDocumentLetterhead] =
    useState<EmployeeLetterhead>("company");
  const [lastWorkingDate, setLastWorkingDate] = useState("");
  const [bonusAmount, setBonusAmount] = useState("");
  const [documentPreview, setDocumentPreview] = useState("");
  const [documentPdfUrl, setDocumentPdfUrl] = useState("");
  const documentPdfUrlRef = useRef<string | null>(null);
  const [documentCompanyName, setDocumentCompanyName] = useState("");
  const [documentError, setDocumentError] = useState("");
  const [hasReviewedDocument, setHasReviewedDocument] = useState(false);
  const [isGeneratingDocumentPreview, setIsGeneratingDocumentPreview] =
    useState(false);
  const [isSendingDocument, setIsSendingDocument] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    EmployeeListFilters["status"] | "ALL"
  >("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [shiftFilter, setShiftFilter] = useState("");
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importRows, setImportRows] = useState<EmployeeImportRow[]>([]);
  const [importResults, setImportResults] = useState<EmployeeImportResult[]>(
    [],
  );
  const [isParsingImport, setIsParsingImport] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [facePhotoFile, setFacePhotoFile] = useState<File | null>(null);
  const [faceProfileImageUrl, setFaceProfileImageUrl] = useState<string | null>(
    null,
  );
  const [failedFacePhotoUrl, setFailedFacePhotoUrl] = useState<string | null>(
    null,
  );
  const [facePhotoConsent, setFacePhotoConsent] = useState(false);
  const [hasFaceProfile, setHasFaceProfile] = useState(false);
  const facePhotoPreviewUrl = useMemo(
    () => (facePhotoFile ? URL.createObjectURL(facePhotoFile) : null),
    [facePhotoFile],
  );
  const faceVideoRef = useRef<HTMLVideoElement>(null);
  const faceCameraStreamRef = useRef<MediaStream | null>(null);
  const editingEmployeeIdRef = useRef<string | null>(null);
  const [faceCameraStream, setFaceCameraStream] = useState<MediaStream | null>(
    null,
  );
  useEffect(
    () => () => {
      if (facePhotoPreviewUrl) URL.revokeObjectURL(facePhotoPreviewUrl);
    },
    [facePhotoPreviewUrl],
  );

  const stopFaceCamera = () => {
    faceCameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    faceCameraStreamRef.current = null;
    setFaceCameraStream(null);
  };

  useEffect(
    () => () => {
      faceCameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  useEffect(
    () => () => {
      if (documentPdfUrlRef.current) {
        URL.revokeObjectURL(documentPdfUrlRef.current);
      }
    },
    [],
  );

  const clearDocumentPdfPreview = () => {
    if (documentPdfUrlRef.current) {
      URL.revokeObjectURL(documentPdfUrlRef.current);
      documentPdfUrlRef.current = null;
    }
    setDocumentPdfUrl("");
  };

  const closeEmployeeDocument = () => {
    clearDocumentPdfPreview();
    setDocumentEmployee(null);
  };

  const createDocumentPdfPreviewUrl = (base64: string) => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    const url = URL.createObjectURL(
      new Blob([bytes], { type: "application/pdf" }),
    );
    documentPdfUrlRef.current = url;
    setDocumentPdfUrl(url);
  };

  useEffect(() => {
    if (!faceCameraStream || !faceVideoRef.current) return;
    faceVideoRef.current.srcObject = faceCameraStream;
    void faceVideoRef.current
      .play()
      .catch((cameraError) => setError(extractErrorMessage(cameraError)));
  }, [faceCameraStream]);

  useEffect(() => {
    let isCurrent = true;
    const loadEmployees = async () => {
      setIsLoading(true);
      try {
        const [result, branches, departments, designations, shifts] =
          await Promise.all([
            employeeService.getAll(page, {
              status: statusFilter === "ALL" ? undefined : statusFilter,
              departmentId: departmentFilter || undefined,
              shiftId: shiftFilter || undefined,
            }),
            api.get("/api/branches", { params: { page: 1, limit: 100 } }),
            api.get("/api/departments", { params: { page: 1, limit: 100 } }),
            api.get("/api/designations", { params: { page: 1, limit: 100 } }),
            api.get("/api/shifts", { params: { page: 1, limit: 100 } }),
          ]);
        if (!isCurrent) return;
        setEmployees(result.items);
        setTotal(result.pagination.total);
        setTotalPages(result.pagination.totalPages);
        setLookups({
          branches: branches.data.data.items ?? [],
          departments: departments.data.data.items ?? [],
          designations: designations.data.data.items ?? [],
          shifts: shifts.data.data.items ?? [],
        });
        setError("");
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void loadEmployees();
    return () => {
      isCurrent = false;
    };
  }, [page, reloadKey, statusFilter, departmentFilter, shiftFilter]);

  const visibleEmployees = useMemo(
    () =>
      employees.filter((employee) => {
        const searchText =
          `${employee.name} ${employee.employeeCode} ${employee.email ?? ""} ${employee.mobile}`.toLowerCase();
        return searchText.includes(search.toLowerCase());
      }),
    [employees, search],
  );
  const getLookupLabel = (
    collection: string,
    id: string,
    displayField: "name" | "title" = "name",
  ) =>
    lookups[collection]?.find((option) => option._id === id)?.[displayField] ??
    "Not available";

  const handleFacePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    stopFaceCamera();
    if (
      file &&
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setError("Choose a JPEG, PNG, or WebP image for face enrollment.");
      event.target.value = "";
      setFacePhotoFile(null);
      return;
    }
    if (file && file.size > 5 * 1024 * 1024) {
      setError("The face enrollment image must be smaller than 5 MB.");
      event.target.value = "";
      setFacePhotoFile(null);
      return;
    }
    setError("");
    setFacePhotoFile(file);
  };

  const startFaceCamera = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera access is unavailable on this device. Choose an enrollment image instead.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
      });
      faceCameraStreamRef.current = stream;
      setFaceCameraStream(stream);
    } catch {
      setError(
        "Camera permission was not granted. Choose an enrollment image instead.",
      );
    }
  };

  const captureFacePhoto = async () => {
    const video = faceVideoRef.current;
    if (!video?.videoWidth || !video.videoHeight) {
      setError("The camera image is not ready. Try capturing again.");
      return;
    }
    const scale = Math.min(
      1,
      960 / Math.max(video.videoWidth, video.videoHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      setError("Unable to prepare the face enrollment image.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    try {
      const image = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else
              reject(new Error("Unable to prepare the face enrollment image."));
          },
          "image/jpeg",
          0.85,
        );
      });
      if (image.size > 5 * 1024 * 1024) {
        setError("The face enrollment image must be smaller than 5 MB.");
        return;
      }
      setFacePhotoFile(
        new File([image], "employee-face-enrollment.jpg", {
          type: "image/jpeg",
        }),
      );
      setError("");
      stopFaceCamera();
    } catch (captureError) {
      setError(extractErrorMessage(captureError));
    }
  };

  const closeEmployeeForm = () => {
    editingEmployeeIdRef.current = null;
    stopFaceCamera();
    setIsFormOpen(false);
    setIfscDetails(null);
    setLookupDraft(null);
    setFacePhotoFile(null);
    setFaceProfileImageUrl(null);
    setFacePhotoConsent(false);
  };

  const startCreate = () => {
    if (user?.role !== "admin" && user?.role !== "hr") return;
    editingEmployeeIdRef.current = null;
    setEditingEmployee(null);
    setForm(emptyForm);
    setIfscDetails(null);
    setLookupDraft(null);
    setSalaryForm(emptySalaryForm);
    setSalaryStructureId(null);
    setSensitiveValueStatus(emptySensitiveValueStatus);
    setFacePhotoFile(null);
    setFaceProfileImageUrl(null);
    setFacePhotoConsent(false);
    setHasFaceProfile(false);
    setIsFormOpen(true);
  };

  const startEdit = async (employee: Employee) => {
    if (loadingEditEmployeeId) return;
    editingEmployeeIdRef.current = employee._id;
    setLoadingEditEmployeeId(employee._id);
    setError("");
    try {
      const [detailsResult, salaryResult] = await Promise.allSettled([
        employeeService.getEditDetails(employee._id),
        salaryStructureService.getForEmployee(employee._id),
      ]);
      if (detailsResult.status === "rejected") throw detailsResult.reason;
      const details = detailsResult.value;
      const salary =
        salaryResult.status === "fulfilled" ? salaryResult.value : null;
      if (salaryResult.status === "rejected") {
        setError(
          `Employee details loaded, but salary details could not be loaded: ${extractErrorMessage(salaryResult.reason)}`,
        );
      }
      const currentEmployee = { ...employee, ...details };
      setEditingEmployee(currentEmployee);
      setIfscDetails(currentEmployee.bankDetails ?? null);
      setLookupDraft(null);
      setFacePhotoFile(null);
      setFaceProfileImageUrl(null);
      setFacePhotoConsent(false);
      setHasFaceProfile(false);
      setSalaryStructureId(salary?._id ?? null);
      setSalaryForm(toSalaryForm(salary));
      setSensitiveValueStatus({
        hasAadhaar: details.hasAadhaar,
        hasPan: details.hasPan,
        hasVoterId: details.hasVoterId,
        hasBankAccount: details.hasBankAccount,
      });
      setForm({
        name: currentEmployee.name,
        mobile: currentEmployee.mobile,
        email: currentEmployee.email ?? "",
        guardianName: currentEmployee.guardianName ?? "",
        emergencyContactNumber: currentEmployee.emergencyContactNumber ?? "",
        aadhaarNumber: "",
        panNumber: "",
        voterId: "",
        bankAccountNumber: "",
        ifscCode:
          currentEmployee.ifscCode ??
          currentEmployee.bankDetails?.ifscCode ??
          "",
        highestEducation: currentEmployee.highestEducation ?? "",
        education: {
          secondary: normalizeEducationRecord(details.education?.secondary),
          higherSecondary: normalizeEducationRecord(
            details.education?.higherSecondary,
          ),
          graduation: normalizeEducationRecord(details.education?.graduation),
          masters: normalizeEducationRecord(details.education?.masters),
          additional: (details.education?.additional ?? []).map((record) => ({
            ...createEmptyAdditionalEducation(),
            ...record,
            passingYear:
              record.passingYear === undefined ||
              record.passingYear === null
                ? ""
                : String(record.passingYear),
          })),
        },
        dateOfBirth: currentEmployee.dateOfBirth?.slice(0, 10) ?? "",
        gender: currentEmployee.gender ?? "",
        bloodGroup: currentEmployee.bloodGroup ?? "",
        address: currentEmployee.address ?? "",
        village: currentEmployee.village ?? "",
        postOffice: currentEmployee.postOffice ?? "",
        pinCode: currentEmployee.pinCode ?? "",
        district: currentEmployee.district ?? "",
        state: currentEmployee.state ?? "",
        country: currentEmployee.country ?? "India",
        pfUan: currentEmployee.pfUan ?? "",
        esicNumber: currentEmployee.esicNumber ?? "",
        insuranceProvider: currentEmployee.insuranceProvider ?? "",
        insurancePolicyNumber: currentEmployee.insurancePolicyNumber ?? "",
        joiningDate: currentEmployee.joiningDate.slice(0, 10),
        branchId: currentEmployee.branchId,
        departmentId: currentEmployee.departmentId,
        designationId: currentEmployee.designationId,
        shiftId: currentEmployee.shiftId,
        employmentType: currentEmployee.employmentType,
        attendanceMode: currentEmployee.attendanceMode ?? "FACE_ONLY",
        status: currentEmployee.status,
      });
      setIsFormOpen(true);
      employeeService
        .getFaceProfile(employee._id)
        .then((profile) => {
          if (editingEmployeeIdRef.current !== employee._id) return;
          setHasFaceProfile(profile.hasFaceProfile);
          setFaceProfileImageUrl(profile.profileImageUrl ?? null);
        })
        .catch((profileError) => {
          if (editingEmployeeIdRef.current === employee._id) {
            setError(extractErrorMessage(profileError));
          }
        });
    } catch (editError) {
      setError(extractErrorMessage(editError));
    } finally {
      setLoadingEditEmployeeId(null);
    }
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const shouldAddAnother =
      submitter instanceof HTMLButtonElement &&
      submitter.value === "add-another";
    if (!isValidEmployeeName(form.name)) {
      setError("Enter a valid employee name.");
      return;
    }
    if (!isValidEmployeeMobile(form.mobile)) {
      setError("Enter a valid Indian mobile number.");
      return;
    }
    if (!isValidEmployeeName(form.guardianName)) {
      setError("Enter a valid guardian name.");
      return;
    }
    if (!isValidEmployeeMobile(form.emergencyContactNumber)) {
      setError("Enter a valid emergency contact number.");
      return;
    }
    if (
      !editingEmployee &&
      !isValidEmployeeDateOfBirth(form.dateOfBirth)
    ) {
      setError("Enter a valid date of birth that is not in the future.");
      return;
    }
    if (!editingEmployee && !isValidEmployeeGender(form.gender)) {
      setError("Select a valid gender.");
      return;
    }
    if (!editingEmployee && !isValidEmployeeBloodGroup(form.bloodGroup)) {
      setError("Select a valid blood group.");
      return;
    }
    const pfUan = form.pfUan?.trim();
    if (pfUan && !isValidPfUan(pfUan)) {
      setError("PF UAN must contain exactly 12 digits.");
      return;
    }
    if (!isValidEmailAddress(form.email)) {
      setError("Enter a valid email address.");
      return;
    }
    const aadhaar = form.aadhaarNumber.replace(/[\s-]/g, "");
    if (aadhaar && !isValidAadhaar(aadhaar)) {
      setError("Aadhaar number must pass its checksum.");
      return;
    }
    if (form.panNumber && !isValidPan(form.panNumber)) {
      setError("PAN must use the valid 10-character format.");
      return;
    }
    const enteredIfsc = form.ifscCode.trim().toUpperCase();
    const originalIfsc = (
      editingEmployee?.ifscCode ??
      editingEmployee?.bankDetails?.ifscCode ??
      ""
    )
      .trim()
      .toUpperCase();
    const requiresIfscVerification =
      !editingEmployee || enteredIfsc !== originalIfsc;
    if (
      requiresIfscVerification &&
      (!ifscDetails || ifscDetails.ifscCode !== enteredIfsc)
    ) {
      setError("Verify the IFSC code to confirm the bank and branch details.");
      return;
    }
    const salaryNumbers = Object.fromEntries(
      salaryFields.map(({ key }) => [key, Number(salaryForm[key] || 0)]),
    ) as Omit<EmployeeSalaryInput, "salaryType">;
    const grossSalary =
      salaryNumbers.basicSalary +
      salaryNumbers.hra +
      salaryNumbers.conveyance +
      salaryNumbers.specialAllowance;
    const totalDeductions =
      salaryNumbers.pfDeduction +
      salaryNumbers.esiDeduction +
      salaryNumbers.ptDeduction;
    if (
      salaryFields.some(
        ({ key }) =>
          !Number.isFinite(salaryNumbers[key]) || salaryNumbers[key] < 0,
      )
    ) {
      setError("Salary amounts must be valid non-negative numbers.");
      return;
    }
    const hasSalaryValues = salaryFields.some(
      ({ key }) => salaryNumbers[key] !== 0,
    );
    const shouldSaveSalary =
      !editingEmployee || salaryStructureId !== null || hasSalaryValues;
    if (
      editingEmployee &&
      !salaryStructureId &&
      shouldSaveSalary &&
      form.status !== "ACTIVE"
    ) {
      setError("A salary structure can only be added for an active employee.");
      return;
    }
    if (shouldSaveSalary && salaryNumbers.basicSalary <= 0) {
      setError("Basic salary must be greater than zero.");
      return;
    }
    if (shouldSaveSalary && totalDeductions > grossSalary) {
      setError("Total deductions cannot exceed gross salary.");
      return;
    }
    if (facePhotoFile && !facePhotoConsent) {
      setError(
        "Confirm that the employee has provided informed consent before enrolling a face template.",
      );
      return;
    }
    setIsSaving(true);
    setError("");
    const { status, ...employeeData } = form;
    let employeeDetailsSaved = false;
    try {
      const enrollmentImage = facePhotoFile;
      if (editingEmployee) {
        const updatedEmployee = await employeeService.update(
          editingEmployee._id,
          { ...employeeData, replaceEducation: true },
        );
        employeeDetailsSaved = true;
        if (editingEmployee.status !== status)
          await employeeService.updateStatus(editingEmployee._id, status);
        if (shouldSaveSalary) {
          await salaryStructureService.saveForEmployee(
            editingEmployee._id,
            salaryStructureId,
            {
              salaryType: salaryForm.salaryType,
              ...salaryNumbers,
            },
          );
        }
        if (enrollmentImage) {
          const photoUpdate = await employeeService.updateProfilePhoto(
            editingEmployee._id,
            enrollmentImage,
            true,
          );
          setHasFaceProfile(true);
          setFaceProfileImageUrl(
            photoUpdate.faceProfile?.profileImageUrl ?? null,
          );
        }
        showToast(
          enrollmentImage
            ? "Employee details and face template updated."
            : updatedEmployee.accountLinked
              ? "Employee details updated and login linked."
              : "Employee details updated.",
          "success",
        );
      } else {
        const createdEmployee = await employeeService.create({
          ...employeeData,
          salaryStructure: {
            salaryType: salaryForm.salaryType,
            ...salaryNumbers,
          },
        });
        if (enrollmentImage) {
          try {
            await employeeService.updateProfilePhoto(
              createdEmployee._id,
              enrollmentImage,
              true,
            );
            showToast(
              "Employee added, email OTP login ready, and consented face profile saved.",
              "success",
            );
          } catch (faceError) {
            const message = extractErrorMessage(faceError);
            setError(`Employee added, but face enrollment failed: ${message}`);
            showToast(
              `Employee added, but face enrollment failed: ${message}`,
              "error",
            );
          }
        } else {
          showToast(
            createdEmployee.accountLinked
              ? "Employee added. Email OTP login is ready."
              : "Employee added, but no login account was linked.",
            createdEmployee.accountLinked ? "success" : "info",
          );
        }
        setPage(1);
      }
      if (shouldAddAnother && !editingEmployee) {
        setEditingEmployee(null);
        setForm(emptyForm);
        setIfscDetails(null);
        setLookupDraft(null);
        setSalaryForm(emptySalaryForm);
        setSalaryStructureId(null);
        setSensitiveValueStatus(emptySensitiveValueStatus);
        setFaceProfileImageUrl(null);
        setHasFaceProfile(false);
        setIsFormOpen(true);
      } else {
        setIsFormOpen(false);
      }
      setReloadKey((current) => current + 1);
    } catch (saveError) {
      const message = extractErrorMessage(saveError);
      if (employeeDetailsSaved) {
        setReloadKey((current) => current + 1);
        showToast(
          `Employee details were saved, but a follow-up update failed: ${message}`,
          "error",
        );
      }
      setError(
        employeeDetailsSaved
          ? `Employee details were saved, but a follow-up update failed: ${message}`
          : message,
      );
    } finally {
      stopFaceCamera();
      setFacePhotoFile(null);
      setFacePhotoConsent(false);
      setIsSaving(false);
    }
  };

  const removeFaceProfile = async () => {
    if (!editingEmployee) return;
    try {
      await employeeService.deleteFaceProfile(editingEmployee._id);
      setHasFaceProfile(false);
      setFaceProfileImageUrl(null);
      setReloadKey((current) => current + 1);
      showToast("Face photo, template, and consent record removed.", "success");
    } catch (removeError) {
      setError(extractErrorMessage(removeError));
    }
  };

  const updateField = (field: keyof EmployeeFormValues, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const updateEducationField = (
    section: EducationRecordKey,
    field: keyof EmployeeEducationInput[EducationRecordKey],
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      education: {
        ...current.education,
        [section]: { ...current.education[section], [field]: value },
      },
    }));
  };

  const updateHighestEducation = (value: EmployeeHighestEducation) => {
    const selectedRank = educationSections.findIndex(
      (section) => section.level === value,
    );
    setForm((current) => {
      const education = { ...current.education };
      educationSections.forEach((section, index) => {
        if (value === "NONE" || index > selectedRank) {
          education[section.key] = createEmptyEducationRecord();
        }
      });
      if (value === "NONE") education.additional = [];
      return { ...current, highestEducation: value, education };
    });
  };

  const updateAdditionalEducationField = (
    index: number,
    field: Exclude<keyof EmployeeAdditionalEducationInput, "qualification">,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      education: {
        ...current.education,
        additional: current.education.additional.map((record, recordIndex) =>
          recordIndex === index ? { ...record, [field]: value } : record,
        ),
      },
    }));
  };

  const updateAdditionalEducationQualification = (
    index: number,
    value: EmployeeEducationQualification,
  ) => {
    setForm((current) => ({
      ...current,
      education: {
        ...current.education,
        additional: current.education.additional.map((record, recordIndex) =>
          recordIndex === index
            ? {
                ...record,
                qualification: value,
                customQualification:
                  value === "OTHER" ? record.customQualification : "",
              }
            : record,
        ),
      },
    }));
  };

  const addAdditionalEducation = () => {
    setForm((current) => ({
      ...current,
      education: {
        ...current.education,
        additional: [
          ...current.education.additional,
          createEmptyAdditionalEducation(),
        ],
      },
    }));
  };

  const removeAdditionalEducation = (index: number) => {
    setForm((current) => ({
      ...current,
      education: {
        ...current.education,
        additional: current.education.additional.filter(
          (_, recordIndex) => recordIndex !== index,
        ),
      },
    }));
  };

  const handleLookupIfsc = async () => {
    const ifsc = form.ifscCode.trim().toUpperCase();
    if (!isValidIfsc(ifsc)) {
      setError("Enter a valid 11-character IFSC code before looking it up.");
      return;
    }
    setIsLookingUpIfsc(true);
    setError("");
    try {
      const details = await employeeService.lookupIfsc(ifsc);
      setIfscDetails(details);
      updateField("ifscCode", details.ifscCode);
    } catch (lookupError) {
      setIfscDetails(null);
      setError(extractErrorMessage(lookupError));
    } finally {
      setIsLookingUpIfsc(false);
    }
  };

  const openEmployeeDocuments = (employee: Employee) => {
    clearDocumentPdfPreview();
    setDocumentEmployee(employee);
    setDocumentType("joining");
    setDocumentLetterhead("company");
    setLastWorkingDate("");
    setBonusAmount("");
    setDocumentPreview("");
    setDocumentCompanyName("");
    setDocumentError("");
    setHasReviewedDocument(false);
  };

  const selectEmployeeLetterType = (type: EmployeeLetterType) => {
    clearDocumentPdfPreview();
    setDocumentType(type);
    setDocumentPreview("");
    setDocumentError("");
    setHasReviewedDocument(false);
  };

  const getEmployeeLetterPayload = () => {
    if (documentType === "experience") return { lastWorkingDate };
    if (documentType === "bonus") return { bonusAmount: Number(bonusAmount) };
    return { letterhead: documentLetterhead };
  };

  const handlePreviewEmployeeLetter = async () => {
    if (!documentEmployee) return;
    setDocumentError("");
    setDocumentPreview("");
    clearDocumentPdfPreview();
    setHasReviewedDocument(false);
    setIsGeneratingDocumentPreview(true);
    try {
      const response = await api.post(
        `/api/employees/${documentEmployee._id}/documents/${documentType}/preview`,
        getEmployeeLetterPayload(),
      );
      setDocumentPreview(response.data.data.content);
      setDocumentCompanyName(response.data.data.companyName);
      if (typeof response.data.data.pdfBase64 !== "string") {
        throw new Error("The appointment letter PDF preview was not returned.");
      }
      createDocumentPdfPreviewUrl(response.data.data.pdfBase64);
      setHasReviewedDocument(false);
    } catch (previewError) {
      setDocumentError(extractErrorMessage(previewError));
    } finally {
      setIsGeneratingDocumentPreview(false);
    }
  };

  const handleSendEmployeeLetter = async () => {
    if (!documentEmployee || !documentPreview || !hasReviewedDocument) return;
    setDocumentError("");
    setIsSendingDocument(true);
    try {
      const response = await api.post(
        `/api/employees/${documentEmployee._id}/documents/${documentType}/email`,
        getEmployeeLetterPayload(),
      );
      showToast(response.data.message ?? "Employee letter emailed.", "success");
      closeEmployeeDocument();
    } catch (sendError) {
      setDocumentError(extractErrorMessage(sendError));
    } finally {
      setIsSendingDocument(false);
    }
  };

  const selectLookupField = (field: LookupField, value: string) => {
    setForm((current) => {
      if (field === "branchId") {
        return {
          ...current,
          branchId: value,
          departmentId: "",
          designationId: "",
        };
      }
      if (field === "departmentId") {
        return { ...current, departmentId: value, designationId: "" };
      }
      return { ...current, [field]: value };
    });
  };

  const openLookupCreator = (kind: LookupKind) => {
    setLookupDraft({
      kind,
      name: "",
      startTime: "09:00",
      endTime: "18:00",
    });
  };

  const createLookup = async () => {
    if (!lookupDraft) return;
    if (!lookupDraft.name.trim()) {
      setError("Enter a name before creating this option.");
      return;
    }
    if (
      lookupDraft.kind === "shifts" &&
      (!lookupDraft.startTime || !lookupDraft.endTime)
    ) {
      setError("Enter both shift start and end times.");
      return;
    }
    setIsCreatingLookup(true);
    setError("");

    const selectedBranchId =
      lookupDraft.kind === "branches" ? undefined : form.branchId || undefined;
    const selectedDepartmentId =
      lookupDraft.kind === "departments"
        ? undefined
        : form.departmentId || undefined;
    const payload =
      lookupDraft.kind === "designations"
        ? {
            title: lookupDraft.name.trim(),
            ...(selectedDepartmentId && {
              departmentId: selectedDepartmentId,
            }),
          }
        : lookupDraft.kind === "shifts"
          ? {
              name: lookupDraft.name.trim(),
              startTime: lookupDraft.startTime,
              endTime: lookupDraft.endTime,
            }
          : {
              name: lookupDraft.name.trim(),
              ...(lookupDraft.kind === "departments" &&
                selectedBranchId && { branchId: selectedBranchId }),
            };

    try {
      const option = (
        await api.post(`/api/${lookupDraft.kind}`, payload)
      ).data.data as LookupOption;
      if (!option?._id) {
        throw new Error("The new option was not returned by the server.");
      }

      setLookups((current) => ({
        ...current,
        [lookupDraft.kind]: [...(current[lookupDraft.kind] ?? []), option],
      }));
      selectLookupField(lookupFieldByKind[lookupDraft.kind], option._id);
      setLookupDraft(null);
      const lookupLabel = {
        branches: "Branch",
        departments: "Department",
        designations: "Designation",
        shifts: "Shift",
      }[lookupDraft.kind];
      showToast(
        `${lookupLabel} created and selected.`,
        "success",
      );
    } catch (createError) {
      setError(extractErrorMessage(createError));
    } finally {
      setIsCreatingLookup(false);
    }
  };

  const updateSalaryField = (field: SalaryAmountField, value: string) => {
    setSalaryForm((current) => ({ ...current, [field]: value }));
  };

  const handleDownloadTemplate = async () => {
    try {
      await downloadEmployeeTemplate();
    } catch (downloadError) {
      setError(extractErrorMessage(downloadError));
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setImportFile(null);
    setImportRows([]);
    setImportResults([]);
    setError("");
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setError(
        "Choose an .xlsx workbook. Download the template for the expected columns.",
      );
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("The workbook must be smaller than 10 MB.");
      return;
    }

    setIsParsingImport(true);
    try {
      const rows = await parseEmployeeWorkbook(file);
      setImportFile(file);
      setImportRows(rows);
    } catch (parseError) {
      setError(extractErrorMessage(parseError));
    } finally {
      setIsParsingImport(false);
    }
  };

  const handleBulkImport = async () => {
    if (!importRows.length) return;
    setIsImporting(true);
    setError("");
    try {
      const result = await employeeService.bulkImport(importRows);
      setImportResults(result.results);
      if (result.created > 0) {
        setSearch("");
        setStatusFilter("ALL");
        setPage(1);
        setReloadKey((current) => current + 1);
      }
      showToast(
        `${result.created} employee${result.created === 1 ? "" : "s"} imported; ${result.failed} row${result.failed === 1 ? "" : "s"} need attention.`,
        result.failed ? "info" : "success",
      );
    } catch (importError) {
      setError(extractErrorMessage(importError));
    } finally {
      setIsImporting(false);
    }
  };

  const clearImport = () => {
    setImportFile(null);
    setImportRows([]);
    setImportResults([]);
  };

  const hasLookups = [
    "branches",
    "departments",
    "designations",
    "shifts",
  ].every((key) => lookups[key]?.length);
  const salaryNumbers = Object.fromEntries(
    salaryFields.map(({ key }) => [key, Number(salaryForm[key] || 0)]),
  ) as Omit<EmployeeSalaryInput, "salaryType">;
  const grossSalary =
    salaryNumbers.basicSalary +
    salaryNumbers.hra +
    salaryNumbers.conveyance +
    salaryNumbers.specialAllowance;
  const totalDeductions =
    salaryNumbers.pfDeduction +
    salaryNumbers.esiDeduction +
    salaryNumbers.ptDeduction;
  const netSalary = grossSalary - totalDeductions;
  const employeeColumns: DataTableColumn<Employee>[] = [
    {
      id: "employee",
      header: "Employee",
      render: (employee) => (
        <div className="flex items-center gap-3">
          {employee.profilePhoto ? (
            <LazyImage
              src={employee.profilePhoto}
              alt={`${employee.name} profile`}
              className="h-10 w-10 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700 dark:bg-night-raised dark:text-ink-soft">
              {employee.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="font-medium text-primary-900 dark:text-ink">
              {employee.name}
            </p>
            <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
              {employee.employeeCode}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "contact",
      header: "Contact",
      render: (employee) => (
        <>
          <p className="text-primary-700 dark:text-ink-soft">
            {employee.email || "No email"}
          </p>
          <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
            {employee.mobile}
          </p>
          <p
            className={`mt-1 text-xs ${employee.userId ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}
          >
            {employee.userId
              ? "Employee login linked"
              : "No employee login linked"}
          </p>
        </>
      ),
    },
    {
      id: "employment",
      header: "Employment",
      render: (employee) => (
        <>
          <p className="text-primary-700 dark:text-ink-soft">
            {employee.employmentType.replace("_", " ")}
          </p>
          <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
            Joined {new Date(employee.joiningDate).toLocaleDateString()}
          </p>
          <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
            {getLookupLabel("departments", employee.departmentId)} ·{" "}
            {getLookupLabel("branches", employee.branchId)}
          </p>
          <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
            {getLookupLabel("designations", employee.designationId, "title")} ·{" "}
            {getLookupLabel("shifts", employee.shiftId)}
          </p>
        </>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (employee) => renderEmployeeStatus(employee),
    },
    {
      id: "actions",
      header: "Action",
      headerClassName: "text-right",
      cellClassName: "text-right whitespace-nowrap",
      render: (employee) => renderEmployeeActions(employee),
    },
  ];
  const employeeEmptyMessage = (
    <div className="px-6 py-2 text-center">
      <Users
        className="mx-auto h-8 w-8 text-primary-300 dark:text-ink-faint"
        aria-hidden="true"
      />
      <h2 className="mt-3 text-sm font-semibold text-primary-900 dark:text-ink">
        {total === 0 ? "No employees yet" : "No matching employees"}
      </h2>
      <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
        {total === 0
          ? "Add an employee to start managing your workforce."
          : "Try another search or status filter."}
      </p>
    </div>
  );
  const renderEmployeeActions = (employee: Employee) => {
    const compactClass = "!h-9 !w-9 !px-0 !py-0";
    return (
      <>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={compactClass}
          aria-label={`Letters for ${employee.name}`}
          title="Letters"
          onClick={() => openEmployeeDocuments(employee)}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={compactClass}
          aria-label={`ID card for ${employee.name}`}
          title="ID card"
          onClick={() => setIdCardEmployee(employee)}
        >
          <IdCard className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={compactClass}
          aria-label={`Email signature for ${employee.name}`}
          title="Email signature"
          onClick={() => setSignatureEmployee(employee)}
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={compactClass}
          aria-label={`Edit ${employee.name}`}
          title="Edit"
          onClick={() => startEdit(employee)}
          disabled={loadingEditEmployeeId !== null}
          isLoading={loadingEditEmployeeId === employee._id}
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </Button>
      </>
    );
  };
  const renderMobileEmployee = (employee: Employee) => (
    <div className="grid min-w-0 grid-cols-[minmax(0,1.5fr)_minmax(7rem,1fr)_minmax(6rem,0.8fr)_auto_auto] items-center gap-3">
      <div className="flex min-w-0 items-center gap-2">
        {employee.profilePhoto ? (
          <LazyImage
            src={employee.profilePhoto}
            alt=""
            className="h-8 w-8 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700 dark:bg-night-raised dark:text-ink-soft">
            {employee.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="truncate font-medium text-primary-900 dark:text-ink">
          {employee.name}
        </span>
      </div>
      <span className="truncate text-sm text-primary-700 dark:text-ink-soft">
        {getLookupLabel("departments", employee.departmentId)}
      </span>
      <span className="truncate text-sm text-primary-700 dark:text-ink-soft">
        {getLookupLabel("shifts", employee.shiftId)}
      </span>
      {renderEmployeeStatus(employee)}
      <div className="flex items-center justify-end gap-0.5">
        {renderEmployeeActions(employee)}
      </div>
    </div>
  );
  const renderEmployeeStatus = (employee: Employee) => (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-medium ${employee.status === "ACTIVE" ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300" : employee.status === "INACTIVE" ? "bg-primary-100 dark:bg-night-raised text-primary-600 dark:text-ink-muted" : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"}`}
    >
      {employee.status}
    </span>
  );
  const renderTabletEmployee = (employee: Employee) => (
    <div className="grid min-w-0 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto_auto] items-center gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {employee.profilePhoto ? (
          <LazyImage
            src={employee.profilePhoto}
            alt=""
            className="h-9 w-9 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700 dark:bg-night-raised dark:text-ink-soft">
            {employee.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate font-medium text-primary-900 dark:text-ink">
            {employee.name}
          </p>
          <p className="truncate text-xs text-primary-500 dark:text-ink-muted">
            {employee.employeeCode}
          </p>
        </div>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm text-primary-700 dark:text-ink-soft">
          {getLookupLabel("designations", employee.designationId, "title")} ·{" "}
          {getLookupLabel("departments", employee.departmentId)} ·{" "}
          {getLookupLabel("branches", employee.branchId)}
        </p>
        <p className="truncate text-xs text-primary-500 dark:text-ink-muted">
          {employee.email || employee.mobile}
          {employee.email ? ` · ${employee.mobile}` : ""}
        </p>
      </div>
      {renderEmployeeStatus(employee)}
      <div className="flex items-center justify-end gap-0.5">
        {renderEmployeeActions(employee)}
      </div>
    </div>
  );
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-kicker">People</p>
          <h1 className="page-title">Employees</h1>
          <p className="page-subtitle">
            {total.toLocaleString()} employees in this workspace
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:flex sm:flex-wrap sm:justify-end">
          {user?.role === "admin" && (
            <>
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                onClick={handleDownloadTemplate}
              >
                <Download className="h-4 w-4" aria-hidden="true" /> Excel
                template
              </Button>
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-primary-200 dark:border-night-line bg-white/80 dark:bg-night-panel/80 px-5 py-3 text-sm font-medium text-primary-800 dark:text-ink-soft transition hover:border-secondary-400 hover:bg-secondary-50 dark:hover:bg-night-raised">
                <Upload className="h-4 w-4" aria-hidden="true" />{" "}
                {isParsingImport ? "Reading workbook..." : "Choose Excel file"}
                <input
                  className="sr-only"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  aria-label="Choose employee Excel workbook"
                  onChange={(event) => void handleImportFile(event)}
                  disabled={isParsingImport || isImporting}
                />
              </label>
            </>
          )}
          {(user?.role === "admin" || user?.role === "hr") && (
            <Button
              className="w-full sm:w-auto"
              onClick={startCreate}
              disabled={loadingEditEmployeeId !== null}
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Add employee
            </Button>
          )}
        </div>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}
      {idCardEmployee && (
        <EmployeeIdCard
          employee={idCardEmployee}
          designation={getLookupLabel(
            "designations",
            idCardEmployee.designationId,
            "title",
          )}
          department={getLookupLabel("departments", idCardEmployee.departmentId)}
          branch={getLookupLabel("branches", idCardEmployee.branchId)}
          canUpdateFaceProfile={user?.role === "admin"}
          canCustomize={user?.role === "admin"}
          onPhotoUpdated={(profilePhoto) => {
            setIdCardEmployee((current) =>
              current ? { ...current, profilePhoto } : current,
            );
            setReloadKey((current) => current + 1);
          }}
          onClose={() => setIdCardEmployee(null)}
        />
      )}

      {signatureEmployee && (
        <EmployeeEmailSignature
          employee={signatureEmployee}
          onClose={() => setSignatureEmployee(null)}
        />
      )}

      {documentEmployee && (
        <Card
          variant="input"
          as="section"
          aria-labelledby="employee-letter-title"
          className="space-y-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="employee-letter-title"
                className="font-heading text-lg font-semibold text-primary-900 dark:text-ink"
              >
                Review and email a document
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                To {documentEmployee.email || "No employee email on file"} ·
                PDF sent using the platform email service
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={closeEmployeeDocument}
              aria-label="Close document panel"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {documentType === "joining" && (
            <SelectField
              label="Appointment letterhead"
              value={documentLetterhead}
              disabled={isGeneratingDocumentPreview || isSendingDocument}
              onChange={(event) => {
                clearDocumentPdfPreview();
                const selected = event.target.value;
                if (selected === "company" || selected === "text") {
                  setDocumentLetterhead(selected);
                }
                setDocumentPreview("");
                setHasReviewedDocument(false);
              }}
            >
              <option value="company">Company logo and workspace details</option>
              <option value="text">Text-only company letterhead</option>
            </SelectField>
          )}

          <div className="flex flex-wrap gap-2">
            {employeeLetterTypes.map(({ type, label }) => (
              <button
                key={type}
                type="button"
                aria-pressed={documentType === type}
                disabled={isGeneratingDocumentPreview || isSendingDocument}
                onClick={() => selectEmployeeLetterType(type)}
                className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${documentType === type ? "border-primary-700 bg-primary-900 text-white dark:border-primary-400 dark:bg-primary-500" : "border-primary-200 bg-white/80 text-primary-700 hover:bg-primary-50 dark:border-night-line dark:bg-night-panel dark:text-ink-soft dark:hover:bg-night-raised"}`}
              >
                {label}
              </button>
            ))}
          </div>

          {documentType === "experience" && (
            <InputField
              label="Last working date"
              type="date"
              min={documentEmployee.joiningDate.slice(0, 10)}
              max={getIndiaDateInputValue()}
              value={lastWorkingDate}
              disabled={isGeneratingDocumentPreview || isSendingDocument}
              onChange={(event) => {
                setLastWorkingDate(event.target.value);
                setDocumentPreview("");
                clearDocumentPdfPreview();
                setHasReviewedDocument(false);
              }}
              required
            />
          )}

          {documentType === "bonus" && (
            <InputField
              label="Bonus amount (INR)"
              type="number"
              min="0.01"
              step="0.01"
              value={bonusAmount}
              disabled={isGeneratingDocumentPreview || isSendingDocument}
              onChange={(event) => {
                setBonusAmount(event.target.value);
                setDocumentPreview("");
                clearDocumentPdfPreview();
                setHasReviewedDocument(false);
              }}
              required
            />
          )}

          {documentError && (
            <div role="alert" className="alert-error">
              {documentError}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="outline"
              isLoading={isGeneratingDocumentPreview}
              disabled={
                (documentType === "experience" && !lastWorkingDate) ||
                (documentType === "bonus" &&
                  (!bonusAmount ||
                    !Number.isFinite(Number(bonusAmount)) ||
                    Number(bonusAmount) <= 0))
              }
              onClick={() => void handlePreviewEmployeeLetter()}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Generate preview
            </Button>
            <span className="text-xs text-primary-500 dark:text-ink-muted">
              {documentType === "joining"
                ? "The appointment letter includes the employee address and role, active salary structure, joining-year holidays, and the current HR/admin signature block."
                : "The letter uses a formal recipient, subject, and employee-details layout with the current HR/admin signature, name, designation, and issue date."}
            </span>
          </div>

          {documentPreview && documentPdfUrl && (
            <div className="space-y-3 rounded-2xl border border-primary-100 dark:border-night-line bg-canvas/50 dark:bg-night/80 p-4">
              <iframe
                title={`${documentType === "joining" ? "Appointment" : documentType} letter PDF preview`}
                src={documentPdfUrl}
                className="h-[36rem] w-full rounded-xl border border-primary-100 bg-white dark:border-night-line"
              />
              <TextareaField
                label="Generated letter text"
                value={documentPreview}
                readOnly
                className="min-h-48 font-mono text-sm"
              />
              <p className="text-xs text-primary-500 dark:text-ink-muted">
                Letterhead: {documentCompanyName} ·{" "}
                {documentLetterhead === "company" && documentType === "joining"
                  ? "company logo"
                  : "text-only"}
              </p>
              <CheckboxField
                label="I reviewed this document and approve emailing it."
                checked={hasReviewedDocument}
                onChange={(event) =>
                  setHasReviewedDocument(event.target.checked)
                }
              />
              <Button
                type="button"
                isLoading={isSendingDocument}
                disabled={!hasReviewedDocument || !documentEmployee.email}
                onClick={() => void handleSendEmployeeLetter()}
              >
                {documentType === "joining"
                  ? "Email reviewed appointment letter"
                  : "Email reviewed document"}
              </Button>
            </div>
          )}
        </Card>
      )}

      {isFormOpen && (
        <Card
          variant="input"
          as="section"
          aria-labelledby="employee-form-title"
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2
                id="employee-form-title"
                className="font-heading text-lg font-semibold text-primary-900 dark:text-ink"
              >
                {editingEmployee ? "Edit employee" : "Add employee"}
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                Employee code is assigned automatically.
              </p>
              {editingEmployee && (
                <div className="mt-3 flex items-center gap-3">
                  {editingEmployee.profilePhoto ? (
                    <LazyImage
                      src={editingEmployee.profilePhoto}
                      alt={`${editingEmployee.name} profile`}
                      className="h-14 w-14 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-100 text-lg font-semibold text-primary-700 dark:bg-night-raised dark:text-ink-soft">
                      {editingEmployee.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="text-sm text-primary-600 dark:text-ink-muted">
                    Current employee photo, visible to admin and HR
                  </span>
                </div>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Close employee form"
              onClick={closeEmployeeForm}
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
          {!hasLookups && (
            <p className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
              Use the Add links beside each field to create missing branch,
              department, designation, or shift options.
            </p>
          )}
          <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Full name"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              pattern={employeeFieldRegex.name.source}
              maxLength={120}
              required
            />
            <InputField
              label="Mobile"
              type="tel"
              inputMode="tel"
              value={form.mobile}
              onChange={(event) => updateField("mobile", event.target.value)}
              pattern={employeeFieldRegex.mobile.source}
              maxLength={14}
              required
            />
            <InputField
              label="Email"
              type="email"
              value={form.email ?? ""}
              onChange={(event) => updateField("email", event.target.value)}
              pattern={employeeFieldRegex.email.source}
              maxLength={254}
              required
            />
            <p className="text-xs text-primary-500 dark:text-ink-muted">
              Employees sign in with a one-time code sent to this email.
              Employee login is created automatically.
            </p>
            <InputField
              label="Guardian name"
              value={form.guardianName}
              onChange={(event) =>
                updateField("guardianName", event.target.value)
              }
              pattern={employeeFieldRegex.name.source}
              maxLength={120}
              required
            />
            <InputField
              label="Emergency contact number"
              type="tel"
              inputMode="tel"
              value={form.emergencyContactNumber}
              onChange={(event) =>
                updateField("emergencyContactNumber", event.target.value)
              }
              pattern={employeeFieldRegex.mobile.source}
              maxLength={14}
              required
            />
            <section className="space-y-4 rounded-2xl border border-primary-100 dark:border-night-line bg-canvas/50 dark:bg-night/80 p-4 sm:col-span-2">
              <div>
                <h3 className="text-sm font-semibold text-primary-900 dark:text-ink">
                  Identity and bank details
                </h3>
                <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
                  Aadhaar, PAN, voter ID, and bank account numbers are encrypted
                  and never displayed here. On edit, blank fields keep saved
                  values; enter a new value to replace one.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <InputField
                  label="Aadhaar number"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern={employeeFieldRegex.aadhaar.source}
                  maxLength={12}
                  value={form.aadhaarNumber}
                  onChange={(event) =>
                    updateField("aadhaarNumber", event.target.value)
                  }
                  hint={
                    editingEmployee
                      ? sensitiveValueStatus.hasAadhaar
                        ? "A value is on file. Leave blank to keep it."
                        : "No value is on file. Enter one to add it."
                      : undefined
                  }
                  required={!editingEmployee}
                />
                <InputField
                  label="PAN"
                  autoCapitalize="characters"
                  autoComplete="off"
                  pattern={employeeFieldRegex.pan.source}
                  maxLength={10}
                  value={form.panNumber}
                  onChange={(event) =>
                    updateField("panNumber", event.target.value)
                  }
                  hint={
                    editingEmployee
                      ? sensitiveValueStatus.hasPan
                        ? "A value is on file. Leave blank to keep it."
                        : "No value is on file. Enter one to add it."
                      : undefined
                  }
                  required={!editingEmployee}
                />
                <InputField
                  label="Voter ID (optional)"
                  autoCapitalize="characters"
                  autoComplete="off"
                  pattern={employeeFieldRegex.voterId.source}
                  maxLength={12}
                  value={form.voterId ?? ""}
                  onChange={(event) =>
                    updateField("voterId", event.target.value)
                  }
                  hint={
                    editingEmployee
                      ? sensitiveValueStatus.hasVoterId
                        ? "A value is on file. Leave blank to keep it."
                        : "No value is on file."
                      : undefined
                  }
                />
                <InputField
                  label="Bank account number"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern={employeeFieldRegex.bankAccount.source}
                  maxLength={18}
                  value={form.bankAccountNumber}
                  onChange={(event) =>
                    updateField("bankAccountNumber", event.target.value)
                  }
                  hint={
                    editingEmployee
                      ? sensitiveValueStatus.hasBankAccount
                        ? "A value is on file. Leave blank to keep it."
                        : "No value is on file. Enter one to add it."
                      : undefined
                  }
                  required={!editingEmployee}
                />
                <div className="flex items-end gap-3 sm:col-span-2">
                  <InputField
                    wrapperClassName="min-w-0 flex-1"
                    label="IFSC code"
                    autoCapitalize="characters"
                    autoComplete="off"
                    pattern={employeeFieldRegex.ifsc.source}
                    maxLength={11}
                    value={form.ifscCode}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateField("ifscCode", value);
                      if (
                        value.trim().toUpperCase() !== ifscDetails?.ifscCode
                      ) {
                        setIfscDetails(null);
                      }
                    }}
                    required={!editingEmployee}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    isLoading={isLookingUpIfsc}
                    onClick={() => void handleLookupIfsc()}
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    Verify IFSC
                  </Button>
                </div>
                {ifscDetails && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200 sm:col-span-2">
                    <p className="font-semibold">
                      {ifscDetails.bankName} · {ifscDetails.branchName}
                    </p>
                    <p className="mt-1 text-xs">
                      {[ifscDetails.city, ifscDetails.district, ifscDetails.state]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    {ifscDetails.address && (
                      <p className="mt-1 text-xs">{ifscDetails.address}</p>
                    )}
                  </div>
                )}
              </div>
            </section>
            <section className="space-y-4 rounded-2xl border border-primary-100 dark:border-night-line bg-canvas/50 dark:bg-night/80 p-4 sm:col-span-2">
              <div>
                <h3 className="text-sm font-semibold text-primary-900 dark:text-ink">
                  Education details
                </h3>
                <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
                  Select the highest completed level. Earlier levels stay
                  available; levels above it are disabled. Choose No education
                  to disable all education fields. Education records may be
                  blank; complete all fields for any record you enter.
                </p>
              </div>
              <SelectField
                label="Highest education"
                value={form.highestEducation}
                onChange={(event) => {
                  const option = highestEducationOptions.find(
                    ({ value }) => value === event.target.value,
                  );
                  if (option) updateHighestEducation(option.value);
                }}
                required={!editingEmployee}
              >
                {editingEmployee && !form.highestEducation && (
                  <option value="">Select highest education</option>
                )}
                {highestEducationOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectField>
              <div className="grid gap-4 sm:grid-cols-2">
                {educationSections.map((section) => {
                  const record = form.education[section.key];
                  const selectedRank = educationSections.findIndex(
                    ({ level }) => level === form.highestEducation,
                  );
                  const disabled =
                    selectedRank === -1 ||
                    educationSections.findIndex(
                      ({ level }) => level === section.level,
                    ) > selectedRank;
                  return (
                    <fieldset
                      key={section.key}
                      disabled={disabled}
                      className={`grid gap-3 rounded-xl border border-primary-100 dark:border-night-line p-3 ${disabled ? "opacity-55" : ""}`}
                    >
                      <legend className="px-1 text-xs font-semibold text-primary-800 dark:text-ink-soft">
                        {section.label}
                      </legend>
                      <InputField
                        label="Institution"
                        maxLength={160}
                        value={record.institution}
                        onChange={(event) =>
                          updateEducationField(
                            section.key,
                            "institution",
                            event.target.value,
                          )
                        }
                      />
                      <InputField
                        label="Board / university"
                        maxLength={160}
                        value={record.boardOrUniversity}
                        onChange={(event) =>
                          updateEducationField(
                            section.key,
                            "boardOrUniversity",
                            event.target.value,
                          )
                        }
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <InputField
                          label="Passing year"
                          type="number"
                          min={1900}
                          max={new Date().getFullYear()}
                          value={record.passingYear}
                          onChange={(event) =>
                            updateEducationField(
                              section.key,
                              "passingYear",
                              event.target.value,
                            )
                          }
                        />
                        <InputField
                          label="Marks / CGPA"
                          maxLength={32}
                          value={record.marksOrGrade}
                          onChange={(event) =>
                            updateEducationField(
                              section.key,
                              "marksOrGrade",
                              event.target.value,
                            )
                          }
                        />
                      </div>
                    </fieldset>
                  );
                })}
                {form.education.additional.map((record, index) => (
                  <fieldset
                    key={`additional-education-${index}`}
                    disabled={
                      !form.highestEducation || form.highestEducation === "NONE"
                    }
                    className="grid gap-3 rounded-xl border border-primary-100 dark:border-night-line p-3"
                  >
                    <legend className="px-1 text-xs font-semibold text-primary-800 dark:text-ink-soft">
                      Additional qualification {index + 1}
                    </legend>
                    <div className="flex items-end gap-2">
                      <SelectField
                        wrapperClassName="min-w-0 flex-1"
                        label="Qualification"
                        value={record.qualification}
                        onChange={(event) => {
                          const option = educationQualificationOptions.find(
                            ({ value }) => value === event.target.value,
                          );
                          if (option) {
                            updateAdditionalEducationQualification(
                              index,
                              option.value,
                            );
                          }
                        }}
                        required
                      >
                        {educationQualificationOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </SelectField>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove additional qualification ${index + 1}`}
                        onClick={() => removeAdditionalEducation(index)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                    {record.qualification === "OTHER" && (
                      <InputField
                        label="Qualification name"
                        maxLength={120}
                        value={record.customQualification}
                        onChange={(event) =>
                          updateAdditionalEducationField(
                            index,
                            "customQualification",
                            event.target.value,
                          )
                        }
                        required
                      />
                    )}
                    <InputField
                      label="Institution"
                      maxLength={160}
                      value={record.institution}
                      onChange={(event) =>
                        updateAdditionalEducationField(
                          index,
                          "institution",
                          event.target.value,
                        )
                      }
                      required
                    />
                    <InputField
                      label="Board / university"
                      maxLength={160}
                      value={record.boardOrUniversity}
                      onChange={(event) =>
                        updateAdditionalEducationField(
                          index,
                          "boardOrUniversity",
                          event.target.value,
                        )
                      }
                      required
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <InputField
                        label="Passing year"
                        type="number"
                        min={1900}
                        max={new Date().getFullYear()}
                        value={record.passingYear}
                        onChange={(event) =>
                          updateAdditionalEducationField(
                            index,
                            "passingYear",
                            event.target.value,
                          )
                        }
                        required
                      />
                      <InputField
                        label="Marks / CGPA"
                        maxLength={32}
                        value={record.marksOrGrade}
                        onChange={(event) =>
                          updateAdditionalEducationField(
                            index,
                            "marksOrGrade",
                            event.target.value,
                          )
                        }
                        required
                      />
                    </div>
                  </fieldset>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  className="sm:col-span-2"
                  disabled={
                    form.education.additional.length >= 10 ||
                    !form.highestEducation ||
                    form.highestEducation === "NONE"
                  }
                  onClick={addAdditionalEducation}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add qualification
                </Button>
              </div>
            </section>
            <InputField
              label="Date of birth"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={form.dateOfBirth ?? ""}
              onChange={(event) =>
                updateField("dateOfBirth", event.target.value)
              }
              required={!editingEmployee}
            />
            <SelectField
              label="Gender"
              value={form.gender ?? ""}
              onChange={(event) => updateField("gender", event.target.value)}
              required={!editingEmployee}
            >
              <option value="">Select gender</option>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="NON_BINARY">Non-binary</option>
              <option value="OTHER">Other</option>
            </SelectField>
            <SelectField
              label="Blood group"
              value={form.bloodGroup ?? ""}
              onChange={(event) =>
                updateField("bloodGroup", event.target.value)
              }
              required={!editingEmployee}
            >
              <option value="">Select blood group</option>
              {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(
                (bloodGroup) => (
                  <option key={bloodGroup} value={bloodGroup}>
                    {bloodGroup}
                  </option>
                ),
              )}
            </SelectField>
            <section className="space-y-4 rounded-2xl border border-primary-100 dark:border-night-line bg-canvas/50 dark:bg-night/80 p-4 sm:col-span-2">
              <div>
                <h3 className="text-sm font-semibold text-primary-900 dark:text-ink">
                  Address details
                </h3>
                <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
                  Select an Indian state to load its districts.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <InputField
                  label="Village / locality"
                  value={form.village ?? ""}
                  onChange={(event) =>
                    updateField("village", event.target.value)
                  }
                  maxLength={120}
                />
                <InputField
                  label="Post office"
                  value={form.postOffice ?? ""}
                  onChange={(event) =>
                    updateField("postOffice", event.target.value)
                  }
                  maxLength={120}
                />
                <InputField
                  label="PIN code"
                  type="text"
                  inputMode="numeric"
                  pattern={employeeFieldRegex.pinCode.source}
                  maxLength={6}
                  value={form.pinCode ?? ""}
                  onChange={(event) =>
                    updateField("pinCode", event.target.value)
                  }
                />
                <InputField
                  label="Country"
                  value={form.country ?? "India"}
                  readOnly
                />
                <SelectField
                  label="State"
                  value={form.state ?? ""}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      state: event.target.value,
                      district: "",
                    }))
                  }
                >
                  <option value="">Select a state</option>
                  {stateCityData.map(({ state }) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label="District"
                  value={form.district ?? ""}
                  onChange={(event) =>
                    updateField("district", event.target.value)
                  }
                  disabled={!form.state}
                >
                  <option value="">
                    {form.state ? "Select a district" : "Select a state first"}
                  </option>
                  {(
                    stateCityData.find(
                      ({ state }) => state === form.state,
                    )?.district ?? []
                  ).map((district) => (
                    <option key={district} value={district}>
                      {district}
                    </option>
                  ))}
                </SelectField>
                <TextareaField
                  wrapperClassName="sm:col-span-2"
                  label="Street address / landmark"
                  className="min-h-20"
                  value={form.address ?? ""}
                  onChange={(event) =>
                    updateField("address", event.target.value)
                  }
                  maxLength={1000}
                />
              </div>
            </section>
            <InputField
              label={
                <>
                  PF UAN{" "}
                  <span className="font-normal text-primary-400 dark:text-ink-faint">
                    (optional)
                  </span>
                </>
              }
              inputMode="numeric"
              pattern={employeeFieldRegex.pfUan.source}
              maxLength={12}
              value={form.pfUan ?? ""}
              onChange={(event) => updateField("pfUan", event.target.value)}
              autoComplete="off"
            />
            <InputField
              label={
                <>
                  ESIC number{" "}
                  <span className="font-normal text-primary-400 dark:text-ink-faint">
                    (optional)
                  </span>
                </>
              }
              value={form.esicNumber ?? ""}
              onChange={(event) =>
                updateField("esicNumber", event.target.value)
              }
              maxLength={32}
              autoComplete="off"
            />
            <InputField
              label={
                <>
                  Insurance provider{" "}
                  <span className="font-normal text-primary-400 dark:text-ink-faint">
                    (optional)
                  </span>
                </>
              }
              value={form.insuranceProvider ?? ""}
              onChange={(event) =>
                updateField("insuranceProvider", event.target.value)
              }
              maxLength={120}
            />
            <InputField
              label={
                <>
                  Insurance policy number{" "}
                  <span className="font-normal text-primary-400 dark:text-ink-faint">
                    (optional)
                  </span>
                </>
              }
              value={form.insurancePolicyNumber ?? ""}
              onChange={(event) =>
                updateField("insurancePolicyNumber", event.target.value)
              }
              maxLength={64}
              autoComplete="off"
            />
            <InputField
              label="Joining date"
              type="date"
              value={form.joiningDate}
              onChange={(event) =>
                updateField("joiningDate", event.target.value)
              }
              required
            />
            {(
              [
                ["branchId", "Branch", lookups.branches, "name"],
                ["departmentId", "Department", lookups.departments, "name"],
                ["designationId", "Designation", lookups.designations, "title"],
                ["shiftId", "Shift", lookups.shifts, "name"],
              ] as const
            ).map(([field, label, options, displayField]) => (
              <div key={field} className="space-y-1">
                <SelectField
                  label={label}
                  value={form[field]}
                  onChange={(event) =>
                    selectLookupField(field, event.target.value)
                  }
                  required
                >
                  <option value="">Select {label.toLowerCase()}</option>
                  {options?.map((option) => (
                    <option key={option._id} value={option._id}>
                      {option[displayField] ?? option.name ?? option._id}
                    </option>
                  ))}
                </SelectField>
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg px-1 text-xs font-medium text-primary-600 transition hover:text-primary-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 dark:text-ink-muted dark:hover:text-ink"
                  onClick={() => openLookupCreator(lookupKindByField[field])}
                  disabled={isCreatingLookup}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add {label.toLowerCase()}
                </button>
              </div>
            ))}
            {lookupDraft && (
              <div
                className="space-y-3 rounded-2xl border border-secondary-200 bg-secondary-50/60 p-4 dark:border-night-line dark:bg-night-raised sm:col-span-2"
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-heading text-base font-semibold text-primary-900 dark:text-ink">
                      Create{" "}
                      {
                        {
                          branches: "branch",
                          departments: "department",
                          designations: "designation",
                          shifts: "shift",
                        }[lookupDraft.kind]
                      }
                    </h3>
                    <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
                      The new option will be saved to your workspace and
                      selected for this employee.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-primary-500 hover:bg-white dark:text-ink-muted dark:hover:bg-night-panel"
                    onClick={() => setLookupDraft(null)}
                    disabled={isCreatingLookup}
                    aria-label="Close create option form"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <InputField
                    label={
                      lookupDraft.kind === "designations"
                        ? "Designation title"
                        : `${lookupDraft.kind === "shifts" ? "Shift" : lookupDraft.kind === "branches" ? "Branch" : "Department"} name`
                    }
                    value={lookupDraft.name}
                    maxLength={120}
                    onChange={(event) =>
                      setLookupDraft((current) =>
                        current
                          ? { ...current, name: event.target.value }
                          : current,
                      )
                    }
                  />
                  {lookupDraft.kind === "shifts" && (
                    <>
                      <InputField
                        label="Start time"
                        type="time"
                        value={lookupDraft.startTime}
                        onChange={(event) =>
                          setLookupDraft((current) =>
                            current
                              ? { ...current, startTime: event.target.value }
                              : current,
                          )
                        }
                      />
                      <InputField
                        label="End time"
                        type="time"
                        value={lookupDraft.endTime}
                        onChange={(event) =>
                          setLookupDraft((current) =>
                            current
                              ? { ...current, endTime: event.target.value }
                              : current,
                          )
                        }
                      />
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    isLoading={isCreatingLookup}
                    onClick={() => void createLookup()}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create and select
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setLookupDraft(null)}
                    disabled={isCreatingLookup}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            <SelectField
              label="Employment type"
              value={form.employmentType}
              onChange={(event) =>
                updateField("employmentType", event.target.value)
              }
              required
            >
              {["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"].map((type) => (
                <option key={type} value={type}>
                  {type.replace("_", " ")}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Face attendance mode"
              value={form.attendanceMode}
              onChange={(event) =>
                updateField(
                  "attendanceMode",
                  event.target.value === "FACE_WITH_LOCATION"
                    ? "FACE_WITH_LOCATION"
                    : "FACE_ONLY",
                )
              }
              required
            >
              <option value="FACE_ONLY">Face scan only</option>
              <option value="FACE_WITH_LOCATION">
                Face scan with location tracking
              </option>
            </SelectField>
            <p className="text-xs leading-5 text-primary-500 dark:text-ink-muted sm:col-span-2">
              Location tracking records GPS with face punch-in and punch-out,
              then records position updates while the employee keeps the
              attendance page open and has granted location permission.
            </p>
            {user?.role === "admin" && (
              <fieldset className="space-y-3 rounded-2xl border border-primary-100 dark:border-night-line p-4 sm:col-span-2">
              <legend className="px-1 text-sm font-semibold text-primary-800 dark:text-ink-soft">
                Face attendance enrollment{" "}
                <span className="font-normal text-primary-400 dark:text-ink-faint">
                  (optional)
                </span>
              </legend>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-primary-200 dark:border-night-line bg-white dark:bg-night-panel px-4 text-sm font-medium text-primary-800 dark:text-ink-soft transition hover:border-secondary-400 hover:bg-secondary-50 dark:hover:bg-night-raised">
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  {facePhotoFile
                    ? facePhotoFile.name
                    : "Choose enrollment image"}
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="user"
                    aria-label="Choose or capture employee face reference photo"
                    onChange={handleFacePhotoChange}
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void startFaceCamera()}
                  disabled={Boolean(faceCameraStream)}
                >
                  <Camera className="h-4 w-4" aria-hidden="true" /> Capture with
                  camera
                </Button>
              </div>
              <p className="text-xs leading-5 text-primary-500 dark:text-ink-muted">
                The backend derives the face template and checks the live-face
                score from this image. Prefer capturing the employee directly
                with the camera.
              </p>
              {faceCameraStream && (
                <div className="max-w-md space-y-3">
                  <video
                    ref={faceVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="aspect-[3/4] max-h-[50dvh] w-full rounded-xl bg-gray-950 object-cover"
                    aria-label="Live employee enrollment camera preview"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      onClick={() => void captureFacePhoto()}
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" /> Capture
                      photo
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={stopFaceCamera}
                    >
                      <CameraOff className="h-4 w-4" aria-hidden="true" /> Stop
                      camera
                    </Button>
                  </div>
                </div>
              )}
              {(facePhotoPreviewUrl || faceProfileImageUrl) && (
                <div className="flex items-center gap-3 rounded-xl border border-primary-100 bg-white/70 p-3 dark:border-night-line dark:bg-night-panel/80">
                  {(facePhotoPreviewUrl || faceProfileImageUrl) !==
                  failedFacePhotoUrl ? (
                    <LazyImage
                      src={facePhotoPreviewUrl ?? faceProfileImageUrl ?? ""}
                      alt={`Face reference for ${form.name || "employee"}`}
                      className="h-20 w-20 shrink-0 rounded-lg border border-primary-200 object-cover dark:border-night-line"
                      onError={() =>
                        setFailedFacePhotoUrl(
                          facePhotoPreviewUrl ?? faceProfileImageUrl,
                        )
                      }
                    />
                  ) : (
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-xs text-primary-500 dark:bg-night-raised dark:text-ink-muted">
                      Photo unavailable
                    </div>
                  )}
                  <p className="text-sm text-primary-600 dark:text-ink-muted">
                    {facePhotoPreviewUrl
                      ? "Selected face reference photo"
                      : "Currently enrolled face reference photo"}
                  </p>
                </div>
              )}
              <CheckboxField
                label="Employee consent has been obtained for face verification."
                description="The enrollment photo becomes the employee profile and ID-card photo and is also used to create the face-match template. Updating it requires employee consent and a live-face check. The image and template are stored privately until the face profile is removed."
                checked={facePhotoConsent}
                onChange={(event) => setFacePhotoConsent(event.target.checked)}
              />
              <p className="text-xs text-primary-400 dark:text-ink-faint">
                {hasFaceProfile
                  ? "Face photo and template enrolled."
                  : "Capture or choose a clear, forward-facing photo under 5 MB."}{" "}
                Face attendance is optional; authenticated manual attendance
                remains available.
              </p>
              {hasFaceProfile && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void removeFaceProfile()}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove face
                  template
                </Button>
              )}
              </fieldset>
            )}
            {editingEmployee && (
              <SelectField
                label="Status"
                value={form.status}
                onChange={(event) => updateField("status", event.target.value)}
              >
                {(["ACTIVE", "INACTIVE", "TERMINATED"] as const).map(
                  (status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ),
                )}
              </SelectField>
            )}
            <fieldset className="space-y-5 rounded-2xl border border-primary-100 dark:border-night-line bg-canvas/60 dark:bg-night/80 p-4 sm:col-span-2 sm:p-5">
                <legend className="px-1 font-heading text-base font-semibold text-primary-900 dark:text-ink">
                  Monthly salary structure
                </legend>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-primary-600 dark:text-ink-muted">
                    {editingEmployee
                      ? salaryStructureId
                        ? "Update the employee's current salary structure."
                        : "Add a salary structure now, or leave all amounts at zero."
                      : "Enter gross pay, employee deductions, and the employer PF contribution separately."}
                  </p>
                  <p className="text-xs text-primary-400 dark:text-ink-faint">
                    Amounts in INR (₹)
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {salaryFields.map(({ key, label }) => (
                    <InputField
                      key={key}
                      label={label}
                      prefix="₹"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={salaryForm[key]}
                      onChange={(event) =>
                        updateSalaryField(key, event.target.value)
                      }
                      required={
                        key === "basicSalary" &&
                        (!editingEmployee || salaryStructureId !== null)
                      }
                      aria-label={label}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-primary-100 dark:border-night-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-xs text-primary-400 dark:text-ink-faint">
                      Gross salary
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-primary-900 dark:text-ink">
                      {formatRupees(grossSalary)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-primary-400 dark:text-ink-faint">
                      Employee deductions
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-rose-700 dark:text-rose-300">
                      {formatRupees(totalDeductions)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-primary-400 dark:text-ink-faint">
                      Employer PF contribution
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-primary-900 dark:text-ink">
                      {formatRupees(salaryNumbers.employerPfContribution)}
                    </p>
                  </div>
                  <div className="col-span-2 rounded-xl bg-white dark:bg-night-panel p-3 sm:col-span-1 sm:p-0">
                    <p className="text-xs text-primary-400 dark:text-ink-faint">
                      Estimated monthly in-hand salary
                    </p>
                    <p
                      className={`mt-1 text-base font-bold tabular-nums ${netSalary < 0 ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"}`}
                    >
                      {formatRupees(netSalary)}
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-5 text-primary-400 dark:text-ink-faint">
                  Estimate is before attendance-based proration; final payroll
                  may vary with paid days and loss of pay.
                </p>
              </fieldset>
            <div className="flex flex-col-reverse gap-3 border-t border-primary-100 dark:border-night-line pt-4 sm:col-span-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={closeEmployeeForm}>
                Cancel
              </Button>
              {!editingEmployee && (
                <Button
                  type="submit"
                  name="nextAction"
                  value="add-another"
                  variant="outline"
                  isLoading={isSaving}
                  disabled={isCreatingLookup || !hasLookups}
                >
                  Save and add another
                </Button>
              )}
              <Button
                type="submit"
                isLoading={isSaving}
                disabled={
                  isCreatingLookup || (!editingEmployee && !hasLookups)
                }
              >
                {editingEmployee ? "Save changes" : "Create employee"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {user?.role === "admin" && importFile && (
        <section
          className="surface space-y-4 p-4 sm:p-5"
          aria-labelledby="employee-import-title"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="employee-import-title"
                  className="font-heading text-base font-semibold text-primary-900 dark:text-ink"
                >
                  Workbook ready to import
                </h2>
                <p className="mt-1 break-all text-sm text-primary-500 dark:text-ink-muted">
                  {importFile.name} · {importRows.length} employee rows
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearImport}
              className="inline-flex min-h-10 items-center gap-2 self-start rounded-xl px-3 text-sm text-primary-600 dark:text-ink-muted hover:bg-white dark:hover:bg-night-raised"
            >
              <X className="h-4 w-4" aria-hidden="true" /> Clear
            </button>
          </div>

          {importResults.length === 0 ? (
            <>
              <div className="hidden overflow-x-auto rounded-lg border border-primary-100 dark:border-night-line md:block">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-primary-50 dark:bg-night-raised text-xs uppercase text-primary-500 dark:text-ink-muted">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Excel row</th>
                      <th className="px-3 py-2.5 font-medium">Employee</th>
                      <th className="px-3 py-2.5 font-medium">Branch</th>
                      <th className="px-3 py-2.5 font-medium">Department</th>
                      <th className="px-3 py-2.5 text-right font-medium">
                        Basic / month
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-primary-100 dark:divide-night-line">
                    {importRows.slice(0, 5).map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-3 py-2.5 tabular-nums text-primary-500 dark:text-ink-muted">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-primary-800 dark:text-ink-soft">
                          {row.name || "Missing name"}
                        </td>
                        <td className="px-3 py-2.5 text-primary-600 dark:text-ink-muted">
                          {row.branchName || "Missing"}
                        </td>
                        <td className="px-3 py-2.5 text-primary-600 dark:text-ink-muted">
                          {row.departmentName || "Missing"}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-primary-800 dark:text-ink-soft">
                          {typeof row.basicSalary === "number"
                            ? formatRupees(row.basicSalary)
                            : row.basicSalary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-primary-100 dark:divide-night-line md:hidden">
                {importRows.slice(0, 5).map((row) => (
                  <li key={row.rowNumber} className="px-4 py-4">
                    <p className="font-medium text-primary-900 dark:text-ink">
                      {row.name || "Missing name"}
                    </p>
                    <dl className="mt-2 grid gap-2.5">
                      <div className="grid grid-cols-[minmax(4.75rem,auto)_1fr] items-baseline gap-x-3 gap-y-1">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          Excel row
                        </dt>
                        <dd className="min-w-0 tabular-nums text-primary-900 dark:text-ink">
                          {row.rowNumber}
                        </dd>
                      </div>
                      <div className="grid grid-cols-[minmax(4.75rem,auto)_1fr] items-baseline gap-x-3 gap-y-1">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          Branch
                        </dt>
                        <dd className="min-w-0 text-primary-900 dark:text-ink">
                          {row.branchName || "Missing"}
                        </dd>
                      </div>
                      <div className="grid grid-cols-[minmax(4.75rem,auto)_1fr] items-baseline gap-x-3 gap-y-1">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          Department
                        </dt>
                        <dd className="min-w-0 text-primary-900 dark:text-ink">
                          {row.departmentName || "Missing"}
                        </dd>
                      </div>
                      <div className="grid grid-cols-[minmax(4.75rem,auto)_1fr] items-baseline gap-x-3 gap-y-1">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          Basic / month
                        </dt>
                        <dd className="min-w-0 tabular-nums text-primary-900 dark:text-ink">
                          {typeof row.basicSalary === "number"
                            ? formatRupees(row.basicSalary)
                            : row.basicSalary}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
              {importRows.length > 5 && (
                <p className="text-xs text-primary-500 dark:text-ink-muted">
                  Preview shows the first 5 rows; all {importRows.length} rows
                  will be processed.
                </p>
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-5 text-primary-500 dark:text-ink-muted">
                  Each row is validated independently. To retry, correct failed
                  rows in Excel and upload only those rows.
                </p>
                <Button
                  className="w-full sm:w-auto"
                  onClick={() => void handleBulkImport()}
                  isLoading={isImporting}
                >
                  {isImporting
                    ? "Importing rows..."
                    : `Import ${importRows.length} employees`}
                </Button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-3">
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    Imported
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-800 dark:text-emerald-200">
                    {
                      importResults.filter(
                        (result) => result.status === "created",
                      ).length
                    }
                  </p>
                </div>
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-3">
                  <p className="text-xs text-rose-700 dark:text-rose-300">
                    Needs attention
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-rose-800 dark:text-rose-200">
                    {
                      importResults.filter(
                        (result) => result.status === "failed",
                      ).length
                    }
                  </p>
                </div>
              </div>
              <div
                className="max-h-64 space-y-2 overflow-y-auto"
                aria-label="Import row results"
              >
                {importResults.map((result) => (
                  <div
                    key={`${result.rowNumber}-${result.name}`}
                    className={`flex flex-col gap-1 rounded-lg px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between ${result.status === "created" ? "bg-emerald-50/70 dark:bg-emerald-950/40" : "bg-rose-50/70 dark:bg-rose-950/40"}`}
                  >
                    <span className="font-medium text-primary-800 dark:text-ink-soft">
                      Row {result.rowNumber}:{" "}
                      {result.name || "Unnamed employee"}
                      {result.employeeCode ? ` · ${result.employeeCode}` : ""}
                    </span>
                    <span
                      className={
                        result.status === "created"
                          ? "text-emerald-800 dark:text-emerald-200"
                          : "text-rose-800 dark:text-rose-200"
                      }
                    >
                      {result.status === "created"
                        ? `Imported · ${result.accountLinked ? "email OTP login ready" : "no login account"}`
                        : result.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="surface">
        <div className="flex flex-col gap-3 border-b border-primary-100 dark:border-night-line p-4 sm:flex-row sm:flex-wrap sm:items-end">
          <InputField
            wrapperClassName="min-w-0 flex-1"
            className="mt-0 pl-9"
            prefix={<Search className="h-4 w-4" />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search this page"
            aria-label="Search employees on this page"
          />
          <SelectField
            wrapperClassName="sm:w-48"
            className="mt-0"
            value={statusFilter}
            onChange={(event) => {
              const value = event.target.value;
              if (
                value === "ALL" ||
                value === "ACTIVE" ||
                value === "INACTIVE" ||
                value === "TERMINATED"
              ) {
                setStatusFilter(value);
                setPage(1);
              }
            }}
            aria-label="Filter by employee status"
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="TERMINATED">Terminated</option>
          </SelectField>
          <SelectField
            wrapperClassName="sm:w-48"
            className="mt-0"
            value={departmentFilter}
            onChange={(event) => {
              setDepartmentFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by department"
          >
            <option value="">All departments</option>
            {lookups.departments?.map((department) => (
              <option key={department._id} value={department._id}>
                {department.name ?? department._id}
              </option>
            ))}
          </SelectField>
          <SelectField
            wrapperClassName="sm:w-48"
            className="mt-0"
            value={shiftFilter}
            onChange={(event) => {
              setShiftFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by shift"
          >
            <option value="">All shifts</option>
            {lookups.shifts?.map((shift) => (
              <option key={shift._id} value={shift._id}>
                {shift.name ?? shift._id}
              </option>
            ))}
          </SelectField>
        </div>
        <DataTable
          columns={employeeColumns}
          data={visibleEmployees}
          rowKey={(employee) => employee._id}
          loading={isLoading}
          emptyMessage={employeeEmptyMessage}
          minWidthClassName="min-w-[720px]"
          renderTabletRow={renderTabletEmployee}
          renderMobileRow={renderMobileEmployee}
          mobileHeader={
            <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(7rem,1fr)_minmax(6rem,0.8fr)_auto_auto] items-center gap-3">
              <span>Employee</span>
              <span>Department</span>
              <span>Shift</span>
              <span>Status</span>
              <span>Actions</span>
            </div>
          }
          pagination={{
            page,
            pageSize: EMPLOYEE_PAGE_SIZE,
            total,
            totalPages,
            onPageChange: setPage,
          }}
        />
      </section>
    </div>
  );
};

export default EmployeeList;
