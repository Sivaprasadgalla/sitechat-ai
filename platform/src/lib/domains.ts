/** "https://www.Example.com/shop" -> "example.com". Returns null when there is no usable host. */
export function normalizeDomain(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  try {
    const host = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.$/, "");
    return host === "localhost" || /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

/** Splits a comma, space or line separated list. `invalid` holds entries that are not domains. */
export function parseDomains(input: string) {
  const domains = new Set<string>();
  const invalid: string[] = [];
  for (const part of input.split(/[\s,]+/).filter(Boolean)) {
    const domain = normalizeDomain(part);
    if (domain) domains.add(domain);
    else invalid.push(part);
  }
  return { domains: [...domains], invalid };
}
