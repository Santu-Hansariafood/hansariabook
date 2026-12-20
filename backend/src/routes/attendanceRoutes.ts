import express from "express";
import multer from "multer";
import {
  listAttendanceRecords,
  getAttendanceRecord,
  getTodayAttendanceRecord,
  updateAttendanceRecord,
  saveStationAttendanceEntry,
  approveStationAttendance,
  approveStationAttendanceForDate,
  punchIn,
  punchOut,
  punchWithFace,
  punchWithSelfie,
  getAttendanceSelfieConsent,
  updateAttendanceSelfieConsent,
  reviewAttendanceSelfie,
  createFaceAttendanceChallenge,
  getAttendanceKioskStatus,
  createKioskFaceChallenge,
  punchWithKioskFace,
  guideFaceAttendance,
  recordAttendanceLocation,
  getAttendanceLocationHistory,
  getLocationTrackingStatus,
  updateAttendanceLocationConsent,
  getMusterRoll,
  getAttendanceSummary,
  getMonthlyAttendanceReport,
} from "../controllers/attendanceController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();
const faceImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 3,
    fields: 5,
    fieldSize: 64 * 1024,
  },
});

router.use(authenticate);
router.post("/punch-in", punchIn);
router.post("/punch-out", punchOut);
router.post(
  "/selfie-punch",
  (req, res, next) => {
    faceImageUpload.single("selfie")(req, res, (error) => {
      if (error?.code === "LIMIT_FILE_SIZE") {
        return next({
          statusCode: 413,
          message: "The attendance selfie must be smaller than 2 MB",
        });
      }
      if (error instanceof multer.MulterError) {
        return next({
          statusCode: 400,
          message: "Invalid attendance selfie upload",
        });
      }
      if (error) return next(error);
      next();
    });
  },
  punchWithSelfie,
);
router.post("/location-update", recordAttendanceLocation);
router.get(
  "/location-history",
  authorize("admin", "hr"),
  getAttendanceLocationHistory,
);
router.get(
  "/kiosk/status",
  authorize("admin", "hr"),
  getAttendanceKioskStatus,
);
router.post(
  "/kiosk/face-challenge",
  authorize("admin", "hr"),
  createKioskFaceChallenge,
);
router.post(
  "/kiosk/face-punch",
  authorize("admin", "hr"),
  (req, res, next) => {
    faceImageUpload.array("frames", 3)(req, res, (error) => {
      if (error?.code === "LIMIT_FILE_SIZE") {
        return next({
          statusCode: 413,
          message: "Each face scan frame must be smaller than 2 MB",
        });
      }
      if (error instanceof multer.MulterError) {
        return next({
          statusCode: 400,
          message: "Invalid face scan image upload",
        });
      }
      if (error) return next(error);
      next();
    });
  },
  punchWithKioskFace,
);
router.get("/location-status", getLocationTrackingStatus);
router.post("/location-consent", updateAttendanceLocationConsent);
router.post("/face-challenge", createFaceAttendanceChallenge);
router.post(
  "/face-guidance",
  (req, res, next) => {
    faceImageUpload.single("frame")(req, res, (error) => {
      if (error?.code === "LIMIT_FILE_SIZE") {
        return next({
          statusCode: 413,
          message: "Each face guidance frame must be smaller than 2 MB",
        });
      }
      if (error instanceof multer.MulterError) {
        return next({
          statusCode: 400,
          message: "Invalid face guidance image upload",
        });
      }
      if (error) return next(error);
      next();
    });
  },
  guideFaceAttendance,
);
router.post(
  "/face-punch",
  (req, res, next) => {
    faceImageUpload.array("frames", 3)(req, res, (error) => {
      if (error?.code === "LIMIT_FILE_SIZE") {
        return next({
          statusCode: 413,
          message: "Each face scan frame must be smaller than 2 MB",
        });
      }
      if (error instanceof multer.MulterError) {
        return next({
          statusCode: 400,
          message: "Invalid face scan image upload",
        });
      }
      if (error) return next(error);
      next();
    });
  },
  punchWithFace,
);
router.get("/muster-roll", authorize("admin", "hr"), getMusterRoll);
router.get("/summary", authorize("admin", "hr"), getAttendanceSummary);
router.post(
  "/station-entry",
  authorize("admin", "hr"),
  saveStationAttendanceEntry,
);
router.patch(
  "/station-approval/bulk",
  authorize("admin", "hr"),
  approveStationAttendanceForDate,
);
router.get("/today", getTodayAttendanceRecord);
router.get("/selfie-consent", getAttendanceSelfieConsent);
router.post("/selfie-consent", updateAttendanceSelfieConsent);
router.get(
  "/monthly-report",
  authorize("admin", "hr"),
  getMonthlyAttendanceReport,
);
router.get("/", listAttendanceRecords);
router.get("/:id", getAttendanceRecord);
router.put("/:id", authorize("admin", "hr"), updateAttendanceRecord);
router.patch(
  "/:id/station-approval",
  authorize("admin", "hr"),
  approveStationAttendance,
);
router.patch(
  "/:id/selfie-review",
  authorize("admin", "hr"),
  reviewAttendanceSelfie,
);

export default router;
