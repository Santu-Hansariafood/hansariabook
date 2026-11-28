import mongoose from "mongoose";

mongoose.set({
  autoIndex: process.env.NODE_ENV !== "production",
  bufferCommands: false,
  runValidators: true,
  strictQuery: "throw",
});

const readPoolSize = (
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
) => {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(
      `${name} must be an integer between ${minimum} and ${maximum}`,
    );
  }
  return value;
};

export const connectDatabase = async () => {
  const mongoUri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.DB_NAME?.trim();
  if (!mongoUri || !dbName) {
    throw new Error(
      "MONGODB_URI and DB_NAME must be configured before starting the API",
    );
  }

  const maxPoolSize = readPoolSize("MONGODB_MAX_POOL_SIZE", 100, 5, 500);
  const minPoolSize = readPoolSize("MONGODB_MIN_POOL_SIZE", 5, 0, maxPoolSize);
  console.log(
    `Connecting to MongoDB "${dbName}" with a ${minPoolSize}-${maxPoolSize} connection pool...`,
  );
  await mongoose.connect(mongoUri, {
    dbName,
    appName: process.env.MONGODB_APP_NAME || "Hansaria Book",
    maxPoolSize,
    minPoolSize,
    maxConnecting: 5,
    maxIdleTimeMS: 60000,
    waitQueueTimeoutMS: 10000,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });
  console.log(`MongoDB connection established for "${dbName}".`);
};

mongoose.connection.on("disconnected", () => {
  console.log("MongoDB disconnected");
});
mongoose.connection.on("error", (err) => {
  console.error("MongoDB connection error:", err);
});
