import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { createApp } from "../server.js";

test(
  "Страницы из карты сайта доступны, связаны и корректно размечены",
  {
    skip: existsSync("dist/index.html")
      ? false
      : "Сначала выполните npm run build",
  },
  async (t) => {
    const app = createApp({ mailer: null });
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;
    const origin = "https://profperetyazhka63.ru";
    async function read(path) {
      const res = await fetch(url + path, { redirect: "manual" });
      assert.equal(res.status, 200, path);
      return res.text();
    }
    assert.ok(
      (await read("/robots.txt")).includes(
        "Sitemap: " + origin + "/sitemap.xml",
      ),
    );
    const xml = await read("/sitemap.xml");
    const paths = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, entry]) => {
      assert.equal(new URL(entry).origin, origin);
      return new URL(entry).pathname;
    });
    const visited = new Set();
    const titles = new Set();
    const descriptions = new Set();
    const assets = new Set();
    const pending = ["/"];
    while (pending.length) {
      const path = pending.pop();
      if (visited.has(path)) continue;
      const html = await read(path);
      visited.add(path);
      assert.equal(html.match(/<h1\b/g)?.length, 1, path);
      for (const [, schema] of html.matchAll(
        /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs,
      )) {
        const nodes = JSON.parse(schema)["@graph"];
        assert.ok(nodes.some((n) => n["@type"] === "LocalBusiness"));
        if (path !== "/")
          assert.ok(nodes.some((n) => n["@type"] === "BreadcrumbList"));
      }
      if (path !== "/privacy/") {
        assert.ok(html.includes("application/ld+json"), path);
        assert.ok(paths.includes(path), path);
        assert.ok(
          html.includes('rel="canonical" href="' + origin + path + '"'),
          path,
        );
        assert.doesNotMatch(html, /name="robots" content="noindex/);
        const title = html.match(/<title>(.+?)<\/title>/)?.[1];
        const description = html.match(
          /name="description" content="([^"]+)"/,
        )?.[1];
        assert.ok(title && !titles.has(title), path);
        assert.ok(description && !descriptions.has(description), path);
        titles.add(title);
        descriptions.add(description);
      }
      for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
        const { pathname } = new URL(link, origin);
        if (pathname.endsWith("/")) pending.push(pathname);
        else assets.add(pathname);
      }
    }
    assert.equal(titles.size, paths.length);
    for (const path of paths)
      assert.ok(visited.has(path), "Нет внутренних ссылок на " + path);
    for (const asset of assets) {
      const res = await fetch(url + asset, { method: "HEAD" });
      assert.equal(res.status, 200, asset);
    }
    const old = await fetch(url + "/index.html", { redirect: "manual" });
    assert.equal(old.status, 301);
    assert.equal(old.headers.get("location"), "/");
    const missing = await fetch(url + "/ne-sushchestvuet/");
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Страница не найдена/);
    t.diagnostic(
      "Страниц в sitemap: " +
        paths.length +
        ", проверено файлов: " +
        assets.size,
    );
  },
);
