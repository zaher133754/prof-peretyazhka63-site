import { mkdir, readFile, writeFile } from "node:fs/promises";
import { shop } from "./business";

interface Review {
  author: string;
  date: string;
  rating: number;
  text: string;
}
interface Feed {
  rating: number;
  ratings: number;
  entries: Review[];
}
interface PublicReview {
  businessId: string;
  reviewId: string;
  author: { name: string };
  rating: number;
  text: string;
  updatedTime: string;
}
const cache = ".cache/yandex-reviews.json";

// The Maps listing is public HTML, not a versioned API. Never replace a complete
// result with a partial page or assume missing ratings are five stars.
async function syncReviews(): Promise<Feed> {
  const items = new Map<string, Review>();
  const signal = AbortSignal.timeout(9000);
  for (let page = 1; page <= 10; page++) {
    const result = await fetch(
      shop.map + "reviews/" + (page === 1 ? "" : "?page=" + page),
      { signal, headers: { "Accept-Language": "ru" } },
    );
    if (!result.ok) throw Error("Maps HTTP " + result.status);
    const html = await result.text();
    const state = html.match(
      /<script[^>]+class="state-view"[^>]*>([\s\S]*?)<\/script>/,
    )?.[1];
    if (!state) throw Error("Maps data unavailable");
    const org = JSON.parse(state).stack[0].results.items[0];
    const { ratingValue, ratingCount, reviewCount } = org.ratingData;
    const previous = items.size;
    for (const r of org.reviewResults.reviews as PublicReview[]) {
      if (
        r.businessId !== shop.id ||
        !r.reviewId ||
        !r.text ||
        !r.author?.name ||
        !Number.isInteger(r.rating) ||
        r.rating < 1 ||
        r.rating > 5 ||
        !Date.parse(r.updatedTime)
      )
        continue;
      items.set(r.reviewId, {
        author: r.author.name,
        date: r.updatedTime,
        rating: r.rating,
        text: r.text,
      });
    }
    if (
      items.size &&
      items.size === reviewCount &&
      ratingValue >= 1 &&
      ratingValue <= 5 &&
      ratingCount >= reviewCount
    ) {
      return {
        rating: Math.round(ratingValue * 10) / 10,
        ratings: ratingCount,
        entries: [...items.values()],
      };
    }
    if (previous === items.size) break;
  }
  throw Error("Incomplete review list");
}
async function load(): Promise<Feed | null> {
  try {
    const data = await syncReviews();
    await mkdir(".cache", { recursive: true });
    await writeFile(cache, JSON.stringify(data));
    return data;
  } catch (err) {
    console.warn(
      "Яндекс Карты недоступны, используем сохранённые отзывы или виджет.",
      String(err),
    );
    try {
      return JSON.parse(await readFile(cache, "utf8"));
    } catch {
      return null;
    }
  }
}
let current: Promise<Feed | null> | undefined;
export const getReviews = () => (current ??= load());
export const reviewsLabel = (n: number) =>
  n +
  " " +
  (n % 100 >= 11 && n % 100 <= 14
    ? "отзывов"
    : n % 10 === 1
      ? "отзыв"
      : n % 10 >= 2 && n % 10 <= 4
        ? "отзыва"
        : "отзывов");
