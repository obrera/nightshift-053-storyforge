import { spawn, spawnSync } from "node:child_process";
import path from "node:path";

const cwd = process.cwd();
const localNodeScript = (modulePath) => path.join(cwd, "node_modules", modulePath);

const initialBuild = spawnSync(process.execPath, [localNodeScript("typescript/bin/tsc"), "-p", "tsconfig.server.json"], {
  stdio: "inherit"
});

if (initialBuild.status !== 0) {
  process.exit(initialBuild.status ?? 1);
}

const processes = [
  spawn(process.execPath, [localNodeScript("vite/bin/vite.js")], { stdio: "inherit" }),
  spawn(process.execPath, [localNodeScript("typescript/bin/tsc"), "-p", "tsconfig.server.json", "--watch", "--preserveWatchOutput"], {
    stdio: "inherit"
  }),
  spawn(process.execPath, ["--watch", "dist/server/server/index.js"], { stdio: "inherit" })
];

const shutdown = () => {
  for (const proc of processes) {
    proc.kill("SIGTERM");
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
