/** Purge the edge-cached copies of a reference page (all its comment pages) after a comment becomes public or stops being. */
import { PAGE_SIZE } from "./store.ts";

export function referenceUrls(origins: string[], slug: string, total: number): string[] {
  const pages = Math.min(50, Math.max(1, Math.ceil(total / PAGE_SIZE)) + 1);
  const urls: string[] = [];
  for (const origin of new Set(origins))
    for (let p = 1; p <= pages; p++) urls.push(`${origin}/prices/${slug}${p > 1 ? `?cpage=${p}` : ""}`);
  return urls;
}

/** Best effort: the Cache API exists only on the deployed Worker, and a failed purge just means the 5-minute wait. */
export async function purgeReference(origins: string[], slug: string, approvedCount: number): Promise<void> {
  if (typeof caches === "undefined" || !("default" in caches)) return;
  const cache = (caches as unknown as { default: Cache }).default;
  await Promise.all(
    referenceUrls(origins, slug, approvedCount).map((u) => cache.delete(new Request(u, { method: "GET" })).catch(() => false)),
  );
}
