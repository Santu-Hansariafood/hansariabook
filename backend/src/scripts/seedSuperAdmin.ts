import '../config/loadEnvironment';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import User from '../models/User';

const run = async () => {
  const mongoUri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME;
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.SUPER_ADMIN_NAME?.trim();

  if (process.env.NODE_ENV !== 'production') {
    throw new Error('Set NODE_ENV=production to create a production super-admin');
  }
  if (!mongoUri || !dbName) {
    throw new Error('MONGODB_URI and DB_NAME must be configured');
  }
  if (!email) {
    throw new Error('SUPER_ADMIN_EMAIL must be configured');
  }
  if (!name || name.length > 120 || /[\r\n]/.test(name)) {
    throw new Error('SUPER_ADMIN_NAME must be a valid name up to 120 characters');
  }

  await mongoose.connect(mongoUri, {
    dbName,
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
  });

  const existingUser = await User.findOne({ email }).select('role').lean();
  if (existingUser) {
    if (existingUser.role !== 'superadmin') {
      throw new Error('That email already belongs to a non-super-admin; no changes were made');
    }
    console.log(`Super-admin account already exists; no changes made: ${email}`);
    return;
  }

  const password = randomBytes(48).toString('hex');
  await User.create({
    name,
    email,
    password: await bcrypt.hash(password, 12),
    role: 'superadmin',
    isActive: true,
    isDemo: false,
  });

  console.log(`Created super-admin account: ${email}`);
};

run()
  .catch((error: unknown) => {
    console.error(
      'Super-admin creation failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
