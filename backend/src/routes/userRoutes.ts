import express from "express";
import {
  listUsers,
  listHrUsers,
  createHrUser,
  getUser,
  updateUser,
  deleteUser,
} from "../controllers/userController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

router.use(authenticate);
router.get("/hr", authorize("admin"), listHrUsers);
router.post("/hr", authorize("admin"), createHrUser);
router.get("/", authorize("admin", "hr"), listUsers);
router.get("/:id", authorize("admin", "hr"), getUser);
router.put("/:id", authorize("admin"), updateUser);
router.delete("/:id", authorize("admin"), deleteUser);

export default router;
