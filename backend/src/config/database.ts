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

const getDatabaseConfiguration = () => {
  const mongoUri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.DB_NAME?.trim();
  if (!mongoUri || !dbName) {
    throw new Error(
      "MONGODB_URI and DB_NAME must be configured before starting the API",
    );
  }

  const maxPoolSize = readPoolSize("MONGODB_MAX_POOL_SIZE", 100, 5, 500);
  const minPoolSize = readPoolSize("MONGODB_MIN_POOL_SIZE", 5, 0, maxPoolSize);
  return { mongoUri, dbName, maxPoolSize, minPoolSize };
};

export const validateDatabaseConfiguration = () => {
  getDatabaseConfiguration();
};

export const connectDatabase = async () => {
  const { mongoUri, dbName, maxPoolSize, minPoolSize } =
    getDatabaseConfiguration();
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

const waitBeforeRetry = (delayMs: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, delayMs);
    signal.addEventListener("abort", finish, { once: true });
  });

export const connectDatabaseWithRetry = async (signal: AbortSignal) => {
  let delayMs = 1000;
  while (!signal.aborted) {
    try {
      await connectDatabase();
      return !signal.aborted;
    } catch (error) {
      if (signal.aborted) return false;
      console.error("MongoDB connection attempt failed; retrying.", {
        errorName: error instanceof Error ? error.name : "UnknownError",
        errorCode:
          typeof error === "object" && error !== null && "code" in error
            ? error.code
            : undefined,
      });
      await waitBeforeRetry(delayMs, signal);
      delayMs = Math.min(delayMs * 2, 30_000);
    }
  }
  return false;
};

mongoose.connection.on("disconnected", () => {
  console.warn("MongoDB connection lost; waiting for the driver to reconnect.");
});
mongoose.connection.on("reconnected", () => {
  console.log("MongoDB connection restored.");
});
mongoose.connection.on("error", (err) => {
  console.error("MongoDB connection error:", err);
});
