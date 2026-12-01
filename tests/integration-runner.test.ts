import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

for (const exitCode of [0, 1]) {
  test(`an external test database bypasses Docker and preserves child exit code ${exitCode}`, () => {
    const databaseUrl = "postgres://test:test@localhost:1/external_test";
    const bootstrap = `
      import assert from 'node:assert/strict';
      assert.equal(process.env.TEST_DATABASE_URL, ${JSON.stringify(databaseUrl)});
      process.exit(${exitCode});
    `;
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      TEST_DATABASE_URL: databaseUrl,
      DOCKER_HOST: "unix:///nonexistent/test-docker.sock",
    };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("./run-integration.ts", import.meta.url)),
        "--import",
        `data:text/javascript,${encodeURIComponent(bootstrap)}`,
      ],
      {
        env,
        encoding: "utf8",
        timeout: 15000,
      },
    );
    assert.ifError(result.error);
    assert.equal(result.status, exitCode, result.stderr);
    assert.doesNotMatch(result.stdout, /Starting temporary PostgreSQL/);
  });
}
