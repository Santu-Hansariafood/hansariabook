import OfficeLocation from "../models/OfficeLocation";
import { assertOfficeLocationCoordinates } from "../utils/officeLocationRules";

export const getOfficeLocation = async (req, res) => {
  const location = await OfficeLocation.findOne({
    tenantId: req.user.tenantId,
  }).lean();
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: location });
};

export const saveOfficeLocation = async (req, res) => {
  const coordinates = assertOfficeLocationCoordinates(req.body);
  const location = await OfficeLocation.findOneAndUpdate(
    { tenantId: req.user.tenantId },
    {
      $set: {
        ...coordinates,
        updatedBy: req.user.userId,
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: location });
};
