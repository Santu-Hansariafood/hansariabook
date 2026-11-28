import express from "express";
import {
  listSalaryStructures,
  createSalaryStructure,
  getSalaryStructure,
  updateSalaryStructure,
} from "../controllers/salaryStructureController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listSalaryStructures);
router.post("/", authorize("admin", "hr"), createSalaryStructure);
router.get("/:id", getSalaryStructure);
router.put("/:id", authorize("admin", "hr"), updateSalaryStructure);

export default router;
