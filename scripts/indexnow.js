import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const origin = "https://profperetyazhka63.ru";
const key = "f1aed58f1e401a4bc1a103b3ad1e0dca";
const keyLocation = origin + "/" + key + ".txt";
const state = new URL("../.cache/indexnow.json", import.meta.url);

// Run after the production domain has switched to the new deployment.
export async function notify(previous, request = fetch, dryRun = false) {
  async function get(url) {
    const res = await request(url, {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (res.status !== 200) throw new Error(url + " — HTTP " + res.status);
    return res.text();
  }
  if ((await get(keyLocation)).trim() !== key)
    throw new Error("Проверьте содержимое " + keyLocation);

  const xml = await get(origin + "/sitemap.xml");
  const urls = [
    ...new Set(Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g), (m) => m[1])),
  ];
  if (
    !urls.length ||
    urls.length > 10000 ||
    urls.some(
      (url) =>
        !url.startsWith(origin + "/") ||
        new URL(url).href !== url ||
        url.includes("#"),
    )
  )
    throw new Error("Проверьте адреса в sitemap.xml");

  const current = {};
  const urlList = [];
  for (const url of urls) {
    const html = await get(url);
    if (
      !html.includes('rel="canonical" href="' + url + '"') ||
      /<meta[^>]+name="robots"[^>]+noindex/i.test(html)
    )
      throw new Error("Проверьте canonical и robots на " + url);
    current[url] = createHash("sha256").update(html).digest("hex");
    if (current[url] !== previous[url]) urlList.push(url);
  }
  console.log(
    "Проверено страниц:",
    urls.length,
    "Новых и изменённых:",
    urlList.length,
  );
  if (dryRun || !urlList.length) return;
  const res = await request("https://api.indexnow.org/indexnow", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(origin).hostname,
      key,
      keyLocation,
      urlList,
    }),
  });
  if (![200, 202].includes(res.status))
    throw new Error("IndexNow HTTP " + res.status);
  console.log(
    "IndexNow HTTP",
    res.status,
    res.status === 202 ? "Ключ проверяется" : "Уведомление принято",
  );
  return current;
}

if (import.meta.main) {
  try {
    const previous = await readFile(state, "utf8")
      .then(JSON.parse)
      .catch((error) => {
        if (error.code === "ENOENT") return {};
        throw error;
      });
    const next = await notify(
      previous,
      fetch,
      process.argv.includes("--dry-run"),
    );
    if (next) {
      await mkdir(new URL(".", state), { recursive: true });
      await writeFile(state, JSON.stringify(next, null, 2));
    }
  } catch (error) {
    console.error("IndexNow:", error.message, error.cause?.message || "");
    process.exitCode = 1;
  }
}
