import express from "express";
import {
  listDepartments,
  createDepartment,
  getDepartment,
  updateDepartment,
  deleteDepartment,
} from "../controllers/departmentController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listDepartments);
router.post("/", authorize("admin", "hr"), createDepartment);
router.get("/:id", getDepartment);
router.put("/:id", authorize("admin", "hr"), updateDepartment);
router.delete("/:id", authorize("admin", "hr"), deleteDepartment);

export default router;
