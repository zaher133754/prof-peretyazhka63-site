import { existsSync } from "node:fs";
import { startServer } from "../server.js";

if (!existsSync("dist/index.html")) {
  const { build } = await import("astro");
  await build({});
}
startServer();
