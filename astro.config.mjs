import { defineConfig } from "astro/config";
import { createApp } from "./server.js";

export default defineConfig({
  site: "https://profperetyazhka63.ru",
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
