import AttendanceRecord from "../models/AttendanceRecord";
import {
  deleteAttendanceFaceImages,
  listExpiredAttendanceFaceImages,
} from "./faceProfileService";

const faceImageRetentionDays = 90;
const millisecondsPerDay = 24 * 60 * 60 * 1000;
const cleanupBatchSize = 100;

export const getAttendanceFaceImageRetentionCutoff = (now = new Date()) =>
  new Date(now.getTime() - faceImageRetentionDays * millisecondsPerDay);

export const removeExpiredAttendanceFaceImages = async (now = new Date()) => {
  const cutoff = getAttendanceFaceImageRetentionCutoff(now);
  let removed = 0;
  while (true) {
    const paths = await listExpiredAttendanceFaceImages(
      cutoff,
      cleanupBatchSize,
    );
    if (paths.length === 0) break;
    await deleteAttendanceFaceImages(paths);
    await AttendanceRecord.collection.updateMany(
      {
        $or: [
          { punchInFaceImagePath: { $in: paths } },
          { punchOutFaceImagePath: { $in: paths } },
        ],
      },
      {
        $unset: { punchInFaceImagePath: 1, punchOutFaceImagePath: 1 },
      },
    );
    removed += paths.length;
  }
  if (removed > 0)
    console.log(`Deleted ${removed} expired attendance face images.`);
  return removed;
};
