import type { Prisma } from "@prisma/client";

export const sortOptions = {
  "published-desc": "Publication date – newest first",
  "published-asc": "Publication date – oldest first",
  "collected-desc": "Collection date – newest first",
  "collected-asc": "Collection date – oldest first",
} as const;
export function reviewSort(value: unknown): keyof typeof sortOptions {
  return typeof value === "string" && Object.hasOwn(sortOptions, value)
    ? (value as keyof typeof sortOptions)
    : "published-desc";
}
export function reviewOrder(
  value: unknown,
): Prisma.NewsCandidateOrderByWithRelationInput[] {
  const sort = reviewSort(value);
  const field = sort.startsWith("collected") ? "collectedAt" : "publishedAt";
  return [{ [field]: sort.endsWith("asc") ? "asc" : "desc" }, { id: "asc" }];
}

// Carry only queue controls through moderation. The return path is always local and fixed.
export function queueParams(input: URLSearchParams | Record<string, unknown>) {
  const params = new URLSearchParams();
  for (const key of [
    "status",
    "category",
    "q",
    "source",
    "run",
    "page",
    "sort",
  ]) {
    const value =
      input instanceof URLSearchParams ? input.get(key) : input[key];
    if (typeof value === "string" && value.length > 0 && value.length <= 200)
      params.set(key, key === "sort" ? reviewSort(value) : value);
  }
  return params;
}
export function returnParams(value: unknown) {
  return queueParams(
    new URLSearchParams(typeof value === "string" ? value.slice(0, 4096) : ""),
  );
}
export function queueHref(context: unknown, message?: string) {
  const params = returnParams(context);
  if (message) params.set("msg", message);
  const query = params.toString();
  return "/portal/admin/news" + (query ? "?" + query : "");
}
