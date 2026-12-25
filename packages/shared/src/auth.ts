/** Constant-time comparison of a bearer token with the configured secret. */
export function tokenOk(header: string | undefined, secret: string | undefined): boolean {
  if (!secret || secret.length < 16) return false; // unset or too weak: refuse everything
  const given = header?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? "";
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(secret);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i]!;
  return diff === 0;
}
