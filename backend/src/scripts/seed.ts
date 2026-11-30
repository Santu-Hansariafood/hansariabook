import '../config/loadEnvironment';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Employee from '../models/Employee';
import Tenant from '../models/Tenant';
import User from '../models/User';

const seedDemoWorkspace = async () => {
  const demoTenant = await Tenant.findOneAndUpdate(
    { slug: 'demo-workspace' },
    {
      $set: { name: 'Hansaria Book Demo Workspace' },
      $setOnInsert: {
        slug: 'demo-workspace',
        activeEmployeeCount: 0,
        isActive: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  const tenantId = demoTenant._id;
  const roles = ['admin', 'hr', 'employee'];
  const demoAdminEmail =
    process.env.DEMO_ADMIN_EMAIL?.trim().toLowerCase() ||
    'admin@hrpayroll-demo.com';

  const demoUsers = roles.map((role) => ({
    tenantId,
    name: `Demo ${role.charAt(0).toUpperCase() + role.slice(1)}`,
    email:
      role === 'admin'
        ? demoAdminEmail
        : `${role}@hrpayroll-demo.com`,
    password: bcrypt.hashSync(`Demo@${role}123`, 10),
    role,
    isActive: true,
    isDemo: true,
    demoPassword: `Demo@${role}123`,
  }));

  for (const demoUser of demoUsers) {
    await User.findOneAndUpdate(
      { email: demoUser.email },
      { $set: demoUser },
      { upsert: true, new: true }
    );
    console.log(`✅ Seeded demo ${demoUser.role} user: ${demoUser.email}`);
  }

  const activeEmployeeCount = await Employee.countDocuments({ tenantId, isActive: true });
  demoTenant.activeEmployeeCount = activeEmployeeCount;
  await demoTenant.save();
};

const seedDatabase = async () => {
  const isDevelopmentSeed = ['development', 'test'].includes(
    process.env.NODE_ENV || '',
  );
  if (isDevelopmentSeed) {
    await seedDemoWorkspace();
  }

  const existingTenantIds = await User.distinct('tenantId', { tenantId: { $exists: true } });
  for (const existingTenantId of existingTenantIds) {
    if (await Tenant.exists({ _id: existingTenantId })) continue;
    const activeEmployeeCount = await Employee.countDocuments({ tenantId: existingTenantId, isActive: true });
    await Tenant.create({
      name: 'Migrated Workspace',
      slug: `workspace-${existingTenantId.toString()}`,
      activeEmployeeCount,
      isActive: true,
    });
  }

  const defaultSuperAdminEmail = isDevelopmentSeed ? 'superadmin@eagleseye.local' : '';
  const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || defaultSuperAdminEmail).trim().toLowerCase();
  const defaultSuperAdminPassword = isDevelopmentSeed ? 'SuperAdmin@EaglesEye2026' : '';
  const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD || defaultSuperAdminPassword;
  if (superAdminEmail && superAdminPassword) {
    const password = await bcrypt.hash(superAdminPassword, 12);
    await User.findOneAndUpdate(
      { email: superAdminEmail },
      {
        $set: { name: 'Super Admin', email: superAdminEmail, password, role: 'superadmin', isActive: true },
        $unset: { tenantId: 1, employeeId: 1 },
      },
      { upsert: true, new: true },
    );
    console.log(`✅ Seeded super admin account: ${superAdminEmail}`);
  } else {
    console.warn('⚠️ Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD to seed the production super admin');
  }
};

const runSeed = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI;
    const dbName = process.env.DB_NAME;
    if (!mongoUri) {
      console.error('❌ Error: MONGODB_URI environment variable is not defined');
      console.error('Please ensure MONGODB_URI is set in your .env file');
      process.exit(1);
    }
    if (!dbName) {
      console.error('❌ Error: DB_NAME environment variable is not defined');
      console.error('Please ensure DB_NAME is set in your .env file');
      process.exit(1);
    }
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(mongoUri, { dbName, serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000, socketTimeoutMS: 5000 });
    console.log(`✅ Connected successfully to database: ${dbName}`);
    console.log('🚀 Starting database seeding...\n');
    await seedDatabase();
    console.log('🔌 Closing connection...');
    await mongoose.connection.close();
    console.log('✅ Connection closed');
    console.log('✨ Seed script completed successfully\n');
    process.exit(0);
  } catch (error) {
    console.error('❌ Seed script failed:', error);
    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
        console.log('🔌 Connection closed after error');
      }
    } catch (closeError) {
      console.error('❌ Error closing connection:', closeError);
    }
    process.exit(1);
  }
};
runSeed().catch(console.error);
