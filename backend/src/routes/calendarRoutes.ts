import express from "express";
import {
  createMeeting,
  getCalendarStatus,
  handleGoogleCalendarCallback,
  listMeetingEmployees,
  listMeetings,
  startGoogleCalendarConnection,
} from "../controllers/calendarController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.get("/google/callback", handleGoogleCalendarCallback);
router.use(authenticate, authorize("admin", "hr"));
router.get("/google/status", getCalendarStatus);
router.post("/google/connect", startGoogleCalendarConnection);
router.get("/employees", listMeetingEmployees);
router.get("/meetings", listMeetings);
router.post("/meetings", createMeeting);

export default router;
