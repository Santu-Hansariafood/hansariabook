import express from "express";
import { authenticate } from "../middleware/auth";
import {
  deleteShiftReminder,
  getShiftReminderConfig,
  saveShiftReminder,
} from "../controllers/shiftReminderController";

const router = express.Router();

router.use(authenticate);
router.get("/config", getShiftReminderConfig);
router.post("/subscription", saveShiftReminder);
router.delete("/subscription", deleteShiftReminder);

export default router;
