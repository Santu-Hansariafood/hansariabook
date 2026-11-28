import '../config/loadEnvironment';
import mongoose from 'mongoose';
import AttendanceRecord from '../models/AttendanceRecord';
import Employee from '../models/Employee';

const run = async () => {
  const mongoUri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME;
  if (!mongoUri || !dbName) {
    throw new Error('MONGODB_URI and DB_NAME must be set before checking legacy face images');
  }

  await mongoose.connect(mongoUri, { dbName });
  try {
    const [employeesWithPhotos, attendanceWithPhotos] = await Promise.all([
      Employee.collection.countDocuments({ facePhotoData: { $exists: true } }),
      AttendanceRecord.collection.countDocuments({
        $or: [
          { punchInImageData: { $exists: true } },
          { punchOutImageData: { $exists: true } },
        ],
      }),
    ]);

    console.log(`Legacy employee face photos: ${employeesWithPhotos}`);
    console.log(`Legacy attendance images: ${attendanceWithPhotos}`);

    if (process.env.CONFIRM_LEGACY_FACE_IMAGE_PURGE !== 'true') {
      console.log('Dry run only. Set CONFIRM_LEGACY_FACE_IMAGE_PURGE=true to permanently remove these images.');
      return;
    }

    const [employeeResult, attendanceResult] = await Promise.all([
      Employee.collection.updateMany(
        {},
        { $unset: { facePhotoData: 1, facePhotoMimeType: 1, facePhotoConsentAt: 1, hasFacePhoto: 1 } },
      ),
      AttendanceRecord.collection.updateMany(
        {},
        { $unset: { punchInImageData: 1, punchInImageMimeType: 1, punchOutImageData: 1, punchOutImageMimeType: 1 } },
      ),
    ]);
    console.log(`Removed legacy employee image fields from ${employeeResult.modifiedCount} employees.`);
    console.log(`Removed legacy attendance image fields from ${attendanceResult.modifiedCount} records.`);
  } finally {
    await mongoose.connection.close();
  }
};

run().catch((error) => {
  console.error('Legacy face-image cleanup failed:', error);
  process.exitCode = 1;
});
