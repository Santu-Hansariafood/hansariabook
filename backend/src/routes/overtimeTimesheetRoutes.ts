import express from "express";
import {
  getMyOvertimeTimesheets,
  listPendingOvertimeTimesheets,
  reviewOvertimeTimesheet,
  submitOvertimeTimesheet,
} from "../controllers/overtimeTimesheetController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/mine", authorize("employee"), getMyOvertimeTimesheets);
router.post("/", authorize("employee"), submitOvertimeTimesheet);
router.get("/pending", authorize("admin", "hr"), listPendingOvertimeTimesheets);
router.patch("/:id/review", authorize("admin", "hr"), reviewOvertimeTimesheet);

export default router;
