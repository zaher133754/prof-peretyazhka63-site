import sharp from "sharp";
import { join } from "node:path";

export const photoPath = (image: string) =>
  image.startsWith("/") ? image : "/photos/" + image + ".webp";

async function readSize(src: string) {
  const { width, height } = await sharp(
    join(process.cwd(), "public", src),
  ).metadata();
  return { width, height };
}
const sizes = new Map<string, ReturnType<typeof readSize>>();
export function dimensions(src: string) {
  if (!sizes.has(src)) sizes.set(src, readSize(src));
  return sizes.get(src)!;
}

export const pagePath = (pathname: string) =>
  pathname.replace(/\/index\.html$/, "/").replace(/([^/])$/, "$1/");

export const itemList = (entries: { name: string; url: string }[]) => ({
  "@type": "ItemList",
  numberOfItems: entries.length,
  itemListElement: entries.map(({ name, url }, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    url,
  })),
});
