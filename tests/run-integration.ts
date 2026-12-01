import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { globSync } from "node:fs";
import { constants } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = [...globSync("tests/integration/*.test.ts", { cwd: root })].sort();
if (files.length === 0) throw new Error("No PostgreSQL integration tests found.");
let container: StartedPostgreSqlContainer | undefined;
let child: ChildProcess | undefined;
let interrupted: NodeJS.Signals | undefined;
const onInterrupt = () => {
  interrupted = "SIGINT";
  process.exitCode = 130;
  child?.kill("SIGINT");
};
const onTerminate = () => {
  interrupted = "SIGTERM";
  process.exitCode = 143;
  child?.kill("SIGTERM");
};

try {
  let databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) {
    // Follow the Docker CLI context when Testcontainers has no explicit host.
    if (!process.env.DOCKER_HOST) {
      const result = spawnSync("docker", ["context", "inspect"], { encoding: "utf8" });
      if (result.status === 0) {
        const [context]: { Name: string; Endpoints: { docker: { Host: string } } }[] = JSON.parse(
          result.stdout,
        );
        process.env.DOCKER_HOST = context.Endpoints.docker.Host;
        if (context.Name === "colima" || context.Name.startsWith("colima-")) {
          process.env.TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE ??= "/var/run/docker.sock";
        }
      }
    }
    console.log("Starting temporary PostgreSQL 17 for integration tests...");
    container = await new PostgreSqlContainer("postgres:17").start();
    databaseUrl = container.getConnectionUri();
  }

  const testProcess = spawn(process.execPath, ["--test", ...process.argv.slice(2), ...files], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, TEST_DATABASE_URL: databaseUrl },
  });
  child = testProcess;
  process.on("SIGINT", onInterrupt);
  process.on("SIGTERM", onTerminate);

  process.exitCode = await new Promise<number>((resolve, reject) => {
    testProcess.once("error", reject);
    testProcess.once("exit", (code, signal) => {
      const exitSignal = interrupted ?? signal;
      resolve(exitSignal ? 128 + constants.signals[exitSignal] : (code ?? 1));
    });
  });
} finally {
  try {
    await container?.stop({ remove: true, removeVolumes: true });
  } finally {
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
  }
}
