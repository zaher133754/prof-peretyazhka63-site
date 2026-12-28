import type { APIRoute } from "astro";
import { nav } from "../data/business";
import { shots } from "../data/portfolio";
import { photoPath } from "../data/seo";
import { services, serviceUrl, works } from "../data/services";
import { articles, articleUrl } from "../data/articles";

export const GET: APIRoute = ({ site }) => {
  const paths = [
    "/",
    ...nav.map(([url]) => url),
    ...services.map(serviceUrl),
    ...articles.map(articleUrl),
  ];
  const images = new Map<string, string[]>([
    ["/", ["/photos/hero.webp"]],
    [
      "/raboty/",
      [
        ...shots.map(([id]) => "/portfolio/" + id + ".webp"),
        ...works.flatMap(({ id }) => [
          "/works/" + id + "-before.webp",
          "/works/" + id + "-after.webp",
        ]),
      ],
    ],
    ["/tkani/", ["/photos/material-2.webp", "/photos/material-1.webp"]],
    ["/kontakty/", ["/photos/master.webp"]],
  ]);
  for (const service of services)
    images.set(serviceUrl(service), [photoPath(service.image)]);
  for (const article of articles)
    images.set(articleUrl(article), [article.image]);
  const location = (path: string) =>
    new URL(path, site).href.replaceAll("&", "&amp;");
  const entries = paths.map((path) => {
    const photos = (images.get(path) ?? []).map(
      (src) =>
        "<image:image><image:loc>" +
        location(src) +
        "</image:loc></image:image>",
    );
    return (
      "<url><loc>" + location(path) + "</loc>" + photos.join("") + "</url>"
    );
  });
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
      entries.join("\n") +
      "\n</urlset>",
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
