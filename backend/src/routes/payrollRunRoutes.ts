import express from "express";
import {
  listPayrollRuns,
  getPayrollRun,
  deletePayrollRun,
  calculatePayrollRun,
  approvePayrollRun,
  lockPayrollRun,
} from "../controllers/payrollRunController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.post("/calculate", authorize("admin"), calculatePayrollRun);
router.get("/", authorize("admin", "hr"), listPayrollRuns);
router.get("/:id", authorize("admin", "hr"), getPayrollRun);
router.delete("/:id", authorize("admin"), deletePayrollRun);
router.patch("/:id/approve", authorize("admin"), approvePayrollRun);
router.patch("/:id/lock", authorize("admin"), lockPayrollRun);

export default router;
