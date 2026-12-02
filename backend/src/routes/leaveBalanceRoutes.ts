import express from "express";
import {
  listLeaveBalances,
  getLeaveBalance,
  assignLeaveBalance,
} from "../controllers/leaveBalanceController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listLeaveBalances);
router.get("/:id", getLeaveBalance);
router.post("/", authorize("admin", "hr"), assignLeaveBalance);

export default router;
