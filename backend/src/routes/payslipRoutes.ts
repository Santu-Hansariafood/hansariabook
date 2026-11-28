import express from "express";
import {
  listPayslips,
  getPayslip,
  getPayslipPdf,
} from "../controllers/payslipController";
import { authenticate } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listPayslips);
router.get("/:id/pdf", getPayslipPdf);
router.get("/:id", getPayslip);

export default router;
