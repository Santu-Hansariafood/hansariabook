import express from "express";
import {
  createHoliday,
  deleteHoliday,
  getHolidaySummary,
  listHolidays,
  updateHoliday,
} from "../controllers/holidayController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

const requireTenant = (req, _res, next) => {
  if (!req.user?.tenantId)
    throw {
      statusCode: 403,
      message: "A workspace is required for holiday access",
    };
  next();
};

router.use(authenticate, requireTenant);
router.get("/summary", getHolidaySummary);
router.get("/", authorize("admin", "hr"), listHolidays);
router.post("/", authorize("admin", "hr"), createHoliday);
router.put("/:id", authorize("admin", "hr"), updateHoliday);
router.delete("/:id", authorize("admin", "hr"), deleteHoliday);

export default router;
