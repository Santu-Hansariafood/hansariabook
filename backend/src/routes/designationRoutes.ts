import express from "express";
import {
  listDesignations,
  createDesignation,
  getDesignation,
  updateDesignation,
  deleteDesignation,
} from "../controllers/designationController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/", listDesignations);
router.post("/", authorize("admin", "hr"), createDesignation);
router.get("/:id", getDesignation);
router.put("/:id", authorize("admin", "hr"), updateDesignation);
router.delete("/:id", authorize("admin", "hr"), deleteDesignation);

export default router;
