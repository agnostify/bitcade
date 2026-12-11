import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "node:child_process";
import { once } from "node:events";
const db = await PGlite.create();
const server = new PGLiteSocketServer({
  db,
  port: 5459,
  host: "127.0.0.1",
  maxConnections: 8,
});
await server.start();
try {
  const child = spawn(process.execPath, ["test.mjs"], {
    stdio: "inherit",
    env: { ...process.env, BITCADE_TEST_PG: "1", BITCADE_BETA: "1" },
  });
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
} finally {
  await server.stop();
  await db.close();
}
