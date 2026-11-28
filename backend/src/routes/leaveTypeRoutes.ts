import express from "express";
import {
  listLeaveTypes,
  createLeaveType,
  getLeaveType,
  updateLeaveType,
  deleteLeaveType,
} from "../controllers/leaveTypeController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listLeaveTypes);
router.post("/", authorize("admin", "hr"), createLeaveType);
router.get("/:id", getLeaveType);
router.put("/:id", authorize("admin", "hr"), updateLeaveType);
router.delete("/:id", authorize("admin", "hr"), deleteLeaveType);

export default router;
