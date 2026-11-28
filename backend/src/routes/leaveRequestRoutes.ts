import express from "express";
import {
  listLeaveRequests,
  createLeaveRequest,
  getLeaveRequest,
  updateLeaveRequest,
  deleteLeaveRequest,
  approveLeaveRequest,
  rejectLeaveRequest,
} from "../controllers/leaveRequestController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listLeaveRequests);
router.post("/", createLeaveRequest);
router.get("/:id", getLeaveRequest);
router.put("/:id", updateLeaveRequest);
router.delete("/:id", deleteLeaveRequest);
router.patch("/:id/approve", authorize("admin", "hr"), approveLeaveRequest);
router.patch("/:id/reject", authorize("admin", "hr"), rejectLeaveRequest);

export default router;
