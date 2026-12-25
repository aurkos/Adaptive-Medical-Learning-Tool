const hits = globalThis as unknown as { ekguideHits?: Map<string, number[]> };

export function allowRequest(key: string, limit: number, windowMs: number): boolean {
  hits.ekguideHits ??= new Map();
  const now = Date.now();
  const recent = (hits.ekguideHits.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) {
    hits.ekguideHits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.ekguideHits.set(key, recent);
  return true;
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local";
}
