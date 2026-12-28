import { defineConfig } from "astro/config";
import { readdir, writeFile } from "node:fs/promises";
import { sep } from "node:path";
import { createApp } from "./server.js";

export default defineConfig({
  site: "https://profperetyazhka63.ru",
  integrations: [
    {
      name: "layero-redirects",
      hooks: {
        async "astro:build:done"({ dir }) {
          // Layero serves pages before Express. Only match built HTML aliases.
          const rules = [];
          for (const file of (await readdir(dir, { recursive: true })).sort()) {
            const alias = "/" + file.split(sep).join("/");
            if (!alias.endsWith("/index.html")) continue;
            const canonical = alias.slice(0, -"index.html".length);
            rules.push(`${alias} ${canonical} 301`);
            if (canonical !== "/") {
              rules.push(`${canonical.slice(0, -1)} ${canonical} 301`);
            }
          }
          await writeFile(new URL("_redirects", dir), rules.join("\n") + "\n");
        },
      },
    },
  ],
  // Express accepts /api/photo-request without a trailing slash in development too.
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
  vite: {
    plugins: [
      {
        name: "workshop-api",
        configureServer(server) {
          const app = createApp();
          server.middlewares.use((req, res, next) => {
            if (req.url?.startsWith("/api/")) app(req, res);
            else next();
          });
        },
      },
    ],
  },
});
