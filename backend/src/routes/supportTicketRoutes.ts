import express from "express";
import {
  createSupportTicket,
  listSupportTickets,
  updateSupportTicketStatus,
} from "../controllers/supportTicketController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

const requireTenant = (req, _res, next) => {
  if (!req.user?.tenantId) {
    throw {
      statusCode: 403,
      message: "A workspace is required for support tickets",
    };
  }
  next();
};

router.use(authenticate, requireTenant);
router.get("/", authorize("admin", "hr", "employee"), listSupportTickets);
router.post("/", authorize("employee"), createSupportTicket);
router.patch(
  "/:id/status",
  authorize("admin", "hr"),
  updateSupportTicketStatus,
);

export default router;
