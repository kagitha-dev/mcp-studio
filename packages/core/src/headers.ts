/**
 * Header value encoding for Streamable HTTP (2026-07-28).
 * Values that are not plain, header-safe ASCII travel as `=?base64?...?=`.
 */

const SENTINEL = /^=\?base64\?(.*)\?=$/;

function isHeaderSafe(value: string): boolean {
  if (value !== value.trim()) return false;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code !== 0x09 && (code < 0x20 || code > 0x7e)) return false;
  }
  return !SENTINEL.test(value);
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(encoded: string): string {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** Encodes a value for `Mcp-Name` or `Mcp-Param-*`. */
export function encodeHeaderValue(value: string): string {
  return isHeaderSafe(value) ? value : `=?base64?${toBase64(value)}?=`;
}

/** Decodes a header value. Returns `null` when the value is malformed. */
export function decodeHeaderValue(value: string): string | null {
  const match = SENTINEL.exec(value);
  if (!match) {
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      if (code !== 0x09 && (code < 0x20 || code > 0x7e)) return null;
    }
    return value;
  }
  try {
    return fromBase64(match[1] ?? "");
  } catch {
    return null;
  }
}

/** Case-insensitive header lookup over a plain object or a `Headers` instance. */
export function getHeader(headers: HeaderSource, name: string): string | undefined {
  if (typeof (headers as Headers).get === "function") {
    return (headers as Headers).get(name) ?? undefined;
  }
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers as Record<string, string | string[] | undefined>)) {
    if (key.toLowerCase() === wanted) return Array.isArray(value) ? value.join(", ") : value;
  }
  return undefined;
}

export type HeaderSource = Headers | Record<string, string | string[] | undefined>;
