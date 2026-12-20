// Attribute-level XSS defenses shared by the DOM runtime and the SSR renderer.
// Text is always escaped; this closes the attribute channel: script URLs in
// href/src/action, string event-handler attributes, srcdoc, and attribute
// names that could break out of the tag when spread from untrusted objects.

const URL_ATTRS = new Set([
  "href", "src", "action", "formaction", "xlink:href", "poster", "cite", "data", "background", "ping",
]);
const SAFE_SCHEME = /^(https?|mailto|tel|sms|ftp|blob):/i;
const SAFE_DATA_IMAGE = /^data:image\/(png|gif|jpe?g|webp|avif|bmp);/i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** True when `value` is safe to place in a URL-bearing attribute. */
export function isSafeUrl(value: unknown, attr = "href"): boolean {
  // Browsers ignore ASCII control chars/whitespace inside the scheme
  // ("java\tscript:"), so strip them before checking.
  let url = "";
  for (const ch of String(value)) {
    const c = ch.codePointAt(0)!;
    if (c <= 0x20 || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200d) || c === 0x2028 || c === 0x2029 || c === 0xfeff) continue;
    url += ch;
  }
  if (!ANY_SCHEME.test(url)) return true; // relative, "/x", "#x", "?x", "//host"
  if (SAFE_SCHEME.test(url)) return true;
  return attr === "src" && SAFE_DATA_IMAGE.test(url);
}

/** Attribute names that cannot terminate or inject into a tag. */
export function isSafeAttrName(name: string): boolean {
  if (!name) return false;
  for (const ch of name) {
    const c = ch.codePointAt(0)!;
    if (c <= 0x20 || (c >= 0x7f && c <= 0x9f) || '"\'<>/='.includes(ch)) return false;
  }
  return true;
}

/**
 * Decide whether `name=value` may be written. Returns false for dropped
 * attributes (never throws, so one bad prop cannot break a render).
 */
export function isSafeAttr(name: string, value: unknown): boolean {
  if (!isSafeAttrName(name)) return false;
  const lower = name.toLowerCase();
  if (lower.startsWith("on")) return false; // string handlers == eval
  if (lower === "srcdoc") return false;
  if (URL_ATTRS.has(lower)) return value == null || typeof value === "boolean" || isSafeUrl(value, lower);
  return true;
}
