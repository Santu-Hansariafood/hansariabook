import express from "express";
import multer from "multer";
import { authenticate, authorize } from "../middleware/auth";
import {
  createTenant,
  listHrAccounts,
  listTenants,
  updateTenantAccess,
  updateTenantHrAssignments,
} from "../controllers/superAdminController";

const router = express.Router();
const companyLogoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 10,
    fieldSize: 64 * 1024,
  },
}).single("companyLogo");

router.use(authenticate, authorize("superadmin", "admin"));
router.get("/tenants", listTenants);
router.get("/hr-users", listHrAccounts);
router.put(
  "/tenants/:id/access",
  authorize("superadmin"),
  updateTenantAccess,
);
router.put("/tenants/:id/hr-users", updateTenantHrAssignments);
router.post("/tenants", (req, res, next) => {
  companyLogoUpload(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") {
      return next({
        statusCode: 413,
        message: "Company logo must be smaller than 2 MB",
      });
    }
    if (error?.code === "LIMIT_FIELD_COUNT") {
      return next({
        statusCode: 400,
        message: "Too many company registration fields were submitted",
      });
    }
    if (error instanceof multer.MulterError) {
      return next({
        statusCode: 400,
        message: "Invalid company logo upload",
      });
    }
    if (error) return next(error);
    next();
  });
}, createTenant);

export default router;
