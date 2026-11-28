import express from "express";
import {
  listShifts,
  createShift,
  getShift,
  updateShift,
  deleteShift,
} from "../controllers/shiftController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listShifts);
router.post("/", authorize("admin", "hr"), createShift);
router.get("/:id", getShift);
router.put("/:id", authorize("admin", "hr"), updateShift);
router.delete("/:id", authorize("admin", "hr"), deleteShift);

export default router;
