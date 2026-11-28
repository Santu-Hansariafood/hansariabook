import express from "express";
import {
  approvePayrollImportBatch,
  createPayrollImportBatch,
  getPayrollImportBatch,
  listPayrollImportBatches,
  rejectPayrollImportBatch,
} from "../controllers/payrollImportController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate, authorize("admin"));
router.get("/", listPayrollImportBatches);
router.post("/", createPayrollImportBatch);
router.get("/:id", getPayrollImportBatch);
router.patch("/:id/approve", approvePayrollImportBatch);
router.patch("/:id/reject", rejectPayrollImportBatch);

export default router;
