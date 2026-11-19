/** Stable identification even when the stored download URL is absolute. */
export function isRegistryCheckerTool(tool: { slug: string; url: string | null }): boolean {
  if (tool.slug === "public-registry-checker") return true;
  if (!tool.url) return false;
  try {
    const url = new URL(tool.url, "https://tool.invalid");
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    return url.pathname === "/registry-checker" || url.pathname.startsWith("/registry-checker/");
  } catch {
    return false;
  }
}
