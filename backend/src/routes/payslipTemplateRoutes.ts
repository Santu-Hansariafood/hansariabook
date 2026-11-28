import express from "express";
import {
  getPayslipTemplate,
  savePayslipTemplate,
} from "../controllers/payslipTemplateController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", getPayslipTemplate);
router.put("/", authorize("admin", "hr"), savePayslipTemplate);

export default router;
