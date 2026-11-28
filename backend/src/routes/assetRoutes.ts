import express from "express";
import {
  assignAsset,
  createAssetRequest,
  createAssetStock,
  deleteAvailableAsset,
  getAssetCategories,
  getAssetEmailPreview,
  getAvailableStock,
  listAssetRequests,
  listAssets,
  listMyAssets,
  retireAssignedAsset,
  resendAssetEmail,
  reviewAssetRequest,
  updateAsset,
} from "../controllers/assetController";
import { authenticate, authorize } from "../middleware/auth";

const router = express.Router();

const requireTenant = (req, _res, next) => {
  if (!req.user?.tenantId) {
    throw {
      statusCode: 403,
      message: "A workspace is required for asset management",
    };
  }
  next();
};

router.use(authenticate, requireTenant);
router.get("/mine", authorize("employee"), listMyAssets);
router.get("/categories", authorize("admin", "hr"), getAssetCategories);
router.get(
  "/stock/available",
  authorize("admin", "hr", "employee"),
  getAvailableStock,
);
router.get("/requests", listAssetRequests);
router.post("/requests", authorize("employee"), createAssetRequest);
router.patch(
  "/requests/:id/review",
  authorize("admin", "hr"),
  reviewAssetRequest,
);
router.get("/", authorize("admin", "hr"), listAssets);
router.post("/stock", authorize("admin", "hr"), createAssetStock);
router.post("/assign", authorize("admin", "hr"), assignAsset);
router.get(
  "/:id/email-preview",
  authorize("admin", "hr"),
  getAssetEmailPreview,
);
router.patch("/:id/retire", authorize("admin", "hr"), retireAssignedAsset);
router.patch("/:id", authorize("admin", "hr"), updateAsset);
router.delete("/:id", authorize("admin", "hr"), deleteAvailableAsset);
router.post("/:id/email", authorize("admin", "hr"), resendAssetEmail);

export default router;
