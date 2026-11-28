import express from "express";
import multer from "multer";
import {
  readCompanyBranding,
  updateCompanyBranding,
} from "../controllers/companyBrandingController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();
const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 8,
    fieldSize: 64 * 1024,
  },
}).single("logo");

router.use(authenticate, authorize("admin"));
router.get("/branding", readCompanyBranding);
router.put("/branding", (req, res, next) => {
  logoUpload(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") {
      return next({
        statusCode: 413,
        message: "Company logo must be smaller than 2 MB",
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
}, updateCompanyBranding);

export default router;
