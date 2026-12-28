import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createApp, loadConfig } from "../server.js";
import { notify } from "../scripts/indexnow.js";

test(
  "Layero, кеширование и отправка IndexNow после сборки",
  {
    skip: !existsSync("dist/index.html"),
  },
  async (t) => {
    const server = createApp({
      config: loadConfig({ NODE_ENV: "production" }),
      mailer: null,
    }).listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const local = "http://127.0.0.1:" + server.address().port;
    const rules = readFileSync("dist/_headers", "utf8").split(/\r?\n\r?\n/);
    const paths = [
      "/",
      "/robots.txt",
      "/sitemap.xml",
      "/logo.png",
      "/photos/hero-medium.webp",
      "/api/health",
      "/404.html",
      ...readdirSync("dist/_astro").map((file) => "/_astro/" + file),
    ];
    for (const path of paths) {
      const rule = rules.findLast((block) => {
        const pattern = block.split(/\r?\n/)[0];
        return pattern.endsWith("*")
          ? path.startsWith(pattern.slice(0, -1))
          : path === pattern;
      });
      const res = await fetch(local + path, { method: "HEAD" });
      assert.equal(res.status, path === "/404.html" ? 404 : 200, path);
      assert.equal(
        res.headers.get("cache-control"),
        rule.match(/Cache-Control: (.+)/)[1],
        path,
      );
    }
    const posts = [];
    function request(url, options) {
      if (options.method === "POST") {
        assert.equal(url, "https://api.indexnow.org/indexnow");
        posts.push(JSON.parse(options.body));
        return new Response(null, { status: 202 });
      }
      return fetch(local + new URL(url).pathname, options);
    }
    const state = await notify({}, request);
    assert.ok(posts[0].urlList.length > 1);
    assert.ok(posts[0].urlList.every((url) => !url.endsWith(".webp")));
    await notify(state, request);
    assert.equal(posts.length, 1);
    state[posts[0].urlList[0]] = "old";
    await notify(state, request);
    assert.deepEqual(posts[1].urlList, [posts[0].urlList[0]]);
    await assert.rejects(
      notify({}, async () => new Response("wrong key")),
      /Проверьте содержимое/,
    );
  },
);
