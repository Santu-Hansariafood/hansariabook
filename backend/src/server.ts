import "./config/loadEnvironment";
import mongoose from "mongoose";
import type { Server } from "node:http";
import {
  connectDatabaseWithRetry,
  validateDatabaseConfiguration,
} from "./config/database";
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
let databaseRetryController: AbortController | undefined;

const logServerStarted = () => {
  console.log("╔════════════════════════════════════╗");
  console.log("║   Backend Server Started           ║");
  console.log("╚════════════════════════════════════╝");
  console.log(`   Port: ${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || "development"}`);
  console.log("════════════════════════════════════");
  console.log("API Endpoints:");
  console.log(`   Liveness:  http://localhost:${PORT}/live`);
  console.log(`   Readiness: http://localhost:${PORT}/health`);
  console.log(`   API:       http://localhost:${PORT}/api`);
  console.log("════════════════════════════════════\n");
};

const startServer = async () => {
  validateEnvironment();
  validateDatabaseConfiguration();
  validateAuthConfiguration();
  // Face models are large; if they fail to load, keep the API available and
  // let face endpoints retry the engine on demand instead of blocking boot.
  try {
    await initializeFaceVerification();
  } catch (error) {
    console.error(
      "Face verification models failed to load; face attendance will retry on demand:",
      error,
    );
  }
  const { default: app } = await import("./app");
  server = await new Promise<Server>((resolve, reject) => {
    const instance = app.listen(PORT, "0.0.0.0", () => resolve(instance));
    instance.once("error", reject);
  });
  // Keep connections just above typical proxy idle timeouts so the Node server
  // closes idle sockets first instead of the proxy, avoiding sporadic 502s.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 120_000;
  logServerStarted();
  databaseRetryController = new AbortController();
  void connectDatabaseWithRetry(databaseRetryController.signal)
    .then((connected) => {
      if (connected && !shuttingDown) startAttendanceScheduler();
    })
    .catch((error) => {
      console.error("MongoDB reconnection loop stopped unexpectedly:", error);
    });
};

const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${signal} received; shutting down gracefully...`);
  databaseRetryController?.abort();
  stopAttendanceScheduler();
  if (server) {
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
    });
  }
  await mongoose.disconnect();
};

let fatalShutdownStarted = false;
const handleFatalProcessError = (source: string, error: unknown) => {
  if (fatalShutdownStarted) return;
  fatalShutdownStarted = true;
  console.error(
    `Fatal ${source}; shutting down so the process manager can restart the API:`,
    error,
  );
  void shutdown(source)
    .catch((shutdownError) => {
      console.error(
        "Graceful shutdown failed after a fatal process error:",
        shutdownError,
      );
    })
    // Always exit so the process manager (PM2) reschedules a fresh worker
    // instead of hanging on a process left in an unknown state.
    .finally(() => process.exit(1));
};

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("uncaughtException", (error) => {
  handleFatalProcessError("uncaught exception", error);
});
// A stray rejected promise (from the Mongo driver, mailer, storage client, or a
// background job) must not take the whole API down. Log it and keep serving;
// request failures are still reported through the Express error handler.
process.on("unhandledRejection", (reason) => {
  console.error(
    "Unhandled promise rejection (isolated; the API keeps running):",
    reason,
  );
});

void startServer().catch(async (error) => {
  console.error("Backend startup failed; the API was not started:", error);
  await mongoose.disconnect();
  process.exitCode = 1;
});
