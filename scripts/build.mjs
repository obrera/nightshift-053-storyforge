import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const cwd = process.cwd();
const localNodeScript = (modulePath) => path.join(cwd, "node_modules", modulePath);

rmSync("dist", { recursive: true, force: true });

const commands = [
  [process.execPath, [localNodeScript("typescript/bin/tsc"), "-p", "tsconfig.server.json"]],
  [process.execPath, [localNodeScript("vite/bin/vite.js"), "build"]]
];

for (const [command, args] of commands) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
