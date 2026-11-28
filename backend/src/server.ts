import "./config/loadEnvironment";
import mongoose from "mongoose";
import type { Server } from "node:http";
import { connectDatabase } from "./config/database";
import { validateEnvironment } from "./config/environment";
import {
  startAttendanceScheduler,
  stopAttendanceScheduler,
} from "./services/attendanceScheduler";
import { validateAuthConfiguration } from "./services/authSessionService";
import { initializeFaceVerification } from "./services/faceVerificationService";

const PORT = Number(process.env.PORT) || 10000;
let server: Server | undefined;
let shuttingDown = false;

const logServerStarted = () => {
  console.log("╔════════════════════════════════════╗");
  console.log("║   Backend Server Started           ║");
  console.log("╚════════════════════════════════════╝");
  console.log(`   Port: ${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || "development"}`);
  console.log("════════════════════════════════════");
  console.log("API Endpoints:");
  console.log(`   Health: http://localhost:${PORT}/health`);
  console.log(`   Auth:   http://localhost:${PORT}/api`);
  console.log("════════════════════════════════════\n");
};

const startServer = async () => {
  validateEnvironment();
  validateAuthConfiguration();
  await initializeFaceVerification();
  const { default: app } = await import("./app");
  await connectDatabase();
  server = await new Promise<Server>((resolve, reject) => {
    const instance = app.listen(PORT, "0.0.0.0", () => resolve(instance));
    instance.once("error", reject);
  });
  logServerStarted();
  startAttendanceScheduler();
};

const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${signal} received; shutting down gracefully...`);
  stopAttendanceScheduler();
  if (server) {
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
    });
  }
  await mongoose.disconnect();
};

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

void startServer().catch(async (error) => {
  console.error("Backend startup failed; the API was not started:", error);
  await mongoose.disconnect();
  process.exitCode = 1;
});
