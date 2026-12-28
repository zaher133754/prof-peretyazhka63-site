import { readFile } from "node:fs/promises";

// Check the public edge without following a redirect chain.
const origin = "https://profperetyazhka63.ru";
const rules = await readFile(
  new URL("../dist/_redirects", import.meta.url),
  "utf8",
);
const targets = new Set();
let checked = 0;
let errors = 0;

async function check(path, status, target) {
  checked++;
  try {
    const res = await fetch(origin + path, {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    await res.body?.cancel();
    const location = res.headers.get("location");
    if (
      res.status === status &&
      (!target ||
        (location && new URL(location, res.url).href === origin + target))
    )
      return;
    console.error(
      path,
      res.status,
      location ?? "",
      "ожидалось",
      status,
      target ?? "",
    );
  } catch (error) {
    console.error(path, error.message);
  }
  errors++;
}

for (const rule of rules.trim().split(/\r?\n/)) {
  const [from, to] = rule.split(/\s+/);
  await check(from, 301, to);
  targets.add(to);
}
for (const path of targets) await check(path, 200);
await check("/uslugi?utm_source=test", 301, "/uslugi/?utm_source=test");
await check("/ne-sushchestvuet/", 404);
await check("/api/health", 200);
console.log("Проверено адресов:", checked, "Ошибок:", errors);
if (errors) process.exitCode = 1;
