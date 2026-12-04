import express from "express";
import multer from "multer";
import {
  listEmployees,
  createEmployee,
  bulkImportEmployees,
  getEmployee,
  getEmployeeEditDetails,
  getEmployeeProfilePhoto,
  uploadEmployeeProfilePhoto,
  getEmployeeFaceProfile,
  saveEmployeeFaceProfile,
  deleteEmployeeFaceProfile,
  updateEmployee,
  deleteEmployee,
  updateEmployeeStatus,
  lookupEmployeeIfsc,
} from "../controllers/employeeController";
import { listUpcomingBirthdays } from "../controllers/birthdayController";
import {
  emailEmployeeSignature,
  emailEmployeeLetter,
  previewEmployeeEmailSignature,
  previewEmployeeLetter,
} from "../controllers/employeeDocumentController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();
const faceProfileImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 1,
    fieldSize: 64 * 1024,
  },
}).single("image");
const profilePhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 1,
    fieldSize: 64 * 1024,
  },
}).single("image");

const uploadProfilePhoto = (req, res, next) => {
  profilePhotoUpload(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") {
      return next({
        statusCode: 413,
        message: "Profile photo must be smaller than 5 MB",
      });
    }
    if (error instanceof multer.MulterError) {
      return next({
        statusCode: 400,
        message: "Invalid profile photo upload",
      });
    }
    if (error) return next(error);
    next();
  });
};

const uploadFaceProfileImage = (req, res, next) => {
  faceProfileImageUpload(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") {
      return next({
        statusCode: 413,
        message: "Face enrollment image must be smaller than 5 MB",
      });
    }
    if (error instanceof multer.MulterError) {
      return next({
        statusCode: 400,
        message: "Invalid face enrollment image upload",
      });
    }
    if (error) return next(error);
    next();
  });
};

router.use(authenticate);
router.get(
  "/upcoming-birthdays",
  authorize("employee"),
  listUpcomingBirthdays,
);
router.get("/ifsc", authorize("admin", "hr"), lookupEmployeeIfsc);
router.get("/", authorize("admin", "hr"), listEmployees);
router.post("/bulk", authorize("admin"), bulkImportEmployees);
router.post("/", authorize("admin", "hr"), createEmployee);
router.post(
  "/:id/documents/:type/preview",
  authorize("admin", "hr"),
  previewEmployeeLetter,
);
router.post(
  "/:id/documents/:type/email",
  authorize("admin", "hr"),
  emailEmployeeLetter,
);
router.post(
  "/:id/email-signature/preview",
  authorize("admin", "hr"),
  previewEmployeeEmailSignature,
);
router.post(
  "/:id/email-signature",
  authorize("admin", "hr"),
  emailEmployeeSignature,
);
router.get("/:id/profile-photo", getEmployeeProfilePhoto);
router.put("/:id/profile-photo", uploadProfilePhoto, uploadEmployeeProfilePhoto);
router.get(
  "/:id/edit-details",
  authorize("admin", "hr"),
  getEmployeeEditDetails,
);
router.get("/:id/face-profile", getEmployeeFaceProfile);
router.post(
  "/:id/face-profile",
  authorize("admin"),
  uploadFaceProfileImage,
  saveEmployeeFaceProfile,
);
router.delete(
  "/:id/face-profile",
  authorize("admin"),
  deleteEmployeeFaceProfile,
);
router.get("/:id", getEmployee);
router.put("/:id", authorize("admin", "hr"), updateEmployee);
router.delete("/:id", authorize("admin", "hr"), deleteEmployee);
router.patch("/:id/status", authorize("admin", "hr"), updateEmployeeStatus);

export default router;
