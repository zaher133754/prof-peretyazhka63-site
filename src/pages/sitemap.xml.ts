import type { APIRoute } from "astro";
import { nav } from "../data/business";
import { services, serviceUrl } from "../data/services";
import { articles, articleUrl } from "../data/articles";

export const GET: APIRoute = ({ site }) => {
  const paths = [
    "/",
    ...nav.map(([url]) => url),
    ...services.map(serviceUrl),
    ...articles.map(articleUrl),
  ];
  const entries = paths.map(
    (path) => "<url><loc>" + new URL(path, site).href + "</loc></url>",
  );
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      entries.join("\n") +
      "\n</urlset>",
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
