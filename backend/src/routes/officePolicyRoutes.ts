import express from "express";
import multer from "multer";
import {
  getOfficePolicy,
  saveOfficePolicy,
} from "../controllers/officePolicyController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();
const policyUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 2,
    fieldSize: 40 * 1024,
  },
}).single("policyPdf");

const uploadOfficePolicy = (req, res, next) => {
  policyUpload(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") {
      return next({
        statusCode: 413,
        message: "Office policy PDF must be 5 MB or smaller",
      });
    }
    if (error instanceof multer.MulterError) {
      return next({
        statusCode: 400,
        message: "Invalid office policy upload",
      });
    }
    if (error) return next(error);
    next();
  });
};

const requireTenant = (req, _res, next) => {
  if (!req.user?.tenantId)
    throw {
      statusCode: 403,
      message: "A workspace is required for office policy access",
    };
  next();
};

router.use(authenticate, authorize("admin", "hr"), requireTenant);
router.get("/", getOfficePolicy);
router.put("/", uploadOfficePolicy, saveOfficePolicy);

export default router;
