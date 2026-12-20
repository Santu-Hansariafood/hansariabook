import express from "express";
import {
  getOfficeLocation,
  saveOfficeLocation,
} from "../controllers/officeLocationController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate, authorize("admin"));
router.get("/", getOfficeLocation);
router.put("/", saveOfficeLocation);

export default router;
