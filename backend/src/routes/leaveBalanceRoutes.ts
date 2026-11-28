import express from "express";
import {
  listLeaveBalances,
  getLeaveBalance,
} from "../controllers/leaveBalanceController";
import { authenticate } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listLeaveBalances);
router.get("/:id", getLeaveBalance);

export default router;
