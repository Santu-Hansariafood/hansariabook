import express from "express";
import {
  listBranches,
  createBranch,
  getBranch,
  updateBranch,
  deleteBranch,
} from "../controllers/branchController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listBranches);
router.post("/", authorize("admin", "hr"), createBranch);
router.get("/:id", getBranch);
router.put("/:id", authorize("admin", "hr"), updateBranch);
router.delete("/:id", authorize("admin", "hr"), deleteBranch);

export default router;
