import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { once } from "node:events";
import sharp from "sharp";
import { createApp, loadConfig } from "../server.js";

test(
  "Страницы из карты сайта доступны, связаны и корректно размечены",
  {
    skip: existsSync("dist/index.html")
      ? false
      : "Сначала выполните npm run build",
  },
  async (t) => {
    const app = createApp({
      mailer: null,
      config: loadConfig({ NODE_ENV: "production" }),
    });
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
    const images = new Set();
    for (const [, href] of xml.matchAll(/<image:loc>(.*?)<\/image:loc>/g)) {
      const image = new URL(href);
      assert.equal(image.origin, origin);
      images.add(image.pathname);
    }
    assert.ok(images.size > 0);
    const assets = new Set(images);
    const pages = new Map();
    const anchors = [];
    const pending = ["/"];
    while (pending.length) {
      const path = pending.pop();
      if (visited.has(path)) continue;
      const html = await read(path);
      visited.add(path);
      pages.set(path, html);
      for (const [, href] of html.matchAll(/href="([^"]*#[^"]+)"/g)) {
        const target = new URL(href, origin + path);
        if (target.origin === origin)
          anchors.push([path, target.pathname, target.hash.slice(1)]);
      }
      for (const [tag] of html.matchAll(/<img\b[^>]*\ssrc="[^"]+"[^>]*>/g)) {
        assert.match(tag, /\balt="/, path);
        assert.match(tag, /\bwidth="\d+"/, tag);
        assert.match(tag, /\bheight="\d+"/, tag);
      }
      for (const [, srcset] of html.matchAll(/srcset="([^"]+)"/g)) {
        for (const src of srcset.split(","))
          assets.add(src.trim().split(" ")[0]);
      }
      assert.equal(html.match(/<h1\b/g)?.length, 1, path);
      for (const [, schema] of html.matchAll(
        /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs,
      )) {
        const nodes = JSON.parse(schema)["@graph"];
        const byId = new Map(nodes.map((node) => [node["@id"], node]));
        assert.equal(byId.size, nodes.length, path);
        const page = byId.get(origin + path + "#page");
        assert.equal(page.url, origin + path);
        const primary = byId.get(page.primaryImageOfPage["@id"]);
        assert.equal(primary["@type"], "ImageObject");
        const image = new URL(primary.contentUrl);
        assert.equal(image.origin, origin);
        assets.add(image.pathname);
        const { width, height } = await sharp(
          "dist" + image.pathname,
        ).metadata();
        assert.equal(primary.width, width);
        assert.equal(primary.height, height);
        assert.ok(
          html.includes('property="og:image" content="' + primary.url + '"'),
          path,
        );
        assert.ok(
          html.includes('property="og:url" content="' + page.url + '"'),
          path,
        );
        if (path !== "/") {
          const trail = byId.get(page.breadcrumb["@id"]);
          assert.equal(trail.itemListElement.at(-1).item, page.url);
        }
        if (page.mainEntity) {
          const item = byId.get(page.mainEntity["@id"]);
          assert.equal(item.mainEntityOfPage["@id"], page["@id"]);
          if (item["@type"] === "ItemList") {
            for (const child of item.itemListElement)
              assert.ok(paths.includes(new URL(child.url).pathname), child.url);
          }
        }
        assert.ok(nodes.some((n) => n["@type"] === "LocalBusiness"));
        if (path !== "/")
          assert.ok(nodes.some((n) => n["@type"] === "BreadcrumbList"));
      }
      if (path === "/privacy/") {
        assert.match(html, /name="robots" content="noindex/);
        assert.ok(!paths.includes(path));
      } else {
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
        assert.doesNotMatch(title, /\s{2,}/);
        assert.equal(html.match(/rel="canonical"/g)?.length, 1, path);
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
    for (const [from, to, fragment] of anchors) {
      assert.ok(
        pages.get(to)?.includes('id="' + fragment + '"'),
        from + " → " + to + "#" + fragment,
      );
    }
    for (const path of paths)
      assert.ok(visited.has(path), "Нет внутренних ссылок на " + path);
    for (const asset of assets) {
      const res = await fetch(url + asset, { method: "HEAD" });
      assert.equal(res.status, 200, asset);
      if (asset.startsWith("/_astro/")) {
        assert.match(
          res.headers.get("cache-control"),
          /max-age=31536000, immutable/,
          asset,
        );
      }
      if (images.has(asset))
        assert.match(res.headers.get("content-type"), /^image\//, asset);
    }
    const rules = readFileSync("dist/_redirects", "utf8")
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split(/\s+/));
    const expected = new Set(
      [...paths, "/privacy/"].flatMap((path) =>
        path === "/"
          ? ["/index.html"]
          : [path + "index.html", path.slice(0, -1)],
      ),
    );
    assert.equal(rules.length, expected.size);
    for (const [from, to, status] of rules) {
      assert.ok(expected.delete(from), from);
      assert.equal(status, "301");
      assert.equal(
        to,
        from.endsWith("/index.html") ? from.slice(0, -10) : from + "/",
      );
    }
    t.diagnostic("Проверено правил Layero: " + rules.length);
    for (const [from, to] of [
      ...rules,
      [
        "/USLUGI//peretyazhka-divanov/index.html?utm_source=a",
        "/uslugi/peretyazhka-divanov/?utm_source=a",
      ],
      ["/stati//?category=test", "/stati/?category=test"],
    ]) {
      const old = await fetch(url + from, { redirect: "manual" });
      assert.equal(old.status, 301, from);
      assert.equal(old.headers.get("location"), to);
      assert.equal(
        (await fetch(url + to, { method: "HEAD", redirect: "manual" })).status,
        200,
        to,
      );
    }
    for (const path of ["/404.html", "/ne-sushchestvuet/index.html"]) {
      const response = await fetch(url + path, { redirect: "manual" });
      assert.equal(response.status, 404, path);
      assert.equal(response.headers.get("x-robots-tag"), "noindex");
      assert.match(await response.text(), /name="robots" content="noindex/);
    }
    const missing = await fetch(url + "/ne-sushchestvuet/");
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Страница не найдена/);
    t.diagnostic(
      "Страниц в sitemap: " +
        paths.length +
        ", проверено файлов: " +
        assets.size +
        ", уникальных изображений в sitemap: " +
        images.size,
    );
  },
);
