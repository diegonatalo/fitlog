import type { MetadataRoute } from "next";
import { ROUTES, SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  // Sem lastModified: a hora do pedido diria ao buscador que tudo mudou a cada visita.
  return ROUTES.map((route) => ({
    url: `${SITE_URL}${route}`,
  }));
}
