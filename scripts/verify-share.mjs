#!/usr/bin/env node
/**
 * Checks a deployed shared report: metadata, Open Graph / X images, the not-found path, and that
 * none of the given private strings appear in the HTML, the RSC payload, the API or metadata.
 *
 * Usage:
 *   node scripts/verify-share.mjs <base-url> <report-id> [--private "jane@x.com,Acme Inc"]
 *
 * Read-only: it sends GET requests only.
 */
const [base, id, ...rest] = process.argv.slice(2);
if (!base || !id) {
  console.error('Usage: node scripts/verify-share.mjs <base-url> <report-id> [--private "a,b"]');
  process.exit(2);
}
const flag = rest.indexOf("--private");
const privateValues = flag >= 0 && rest[flag + 1] ? rest[flag + 1].split(",").map((v) => v.trim()).filter(Boolean) : [];
const origin = base.replace(/\/+$/, "");
const pageUrl = `${origin}/report/${id}`;

let failures = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures += 1;
};

// An HTML-limited bot user agent makes Next.js put the metadata in <head> before streaming.
const BOT_UA = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";

const meta = (html, attr, name) => {
  const re = new RegExp(`<meta[^>]+${attr}="${name.replace(/[:.]/g, "\\$&")}"[^>]*>`, "i");
  return re.exec(html)?.[0].match(/content="([^"]*)"/i)?.[1] ?? null;
};
const decode = (s) => s?.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"') ?? null;

const pageRes = await fetch(pageUrl, { headers: { "User-Agent": BOT_UA } });
const html = await pageRes.text();
check(pageRes.status === 200, "report page loads", `HTTP ${pageRes.status}`);

const head = html.split("</head>")[0] ?? "";
const canonical = /<link[^>]+rel="canonical"[^>]*href="([^"]+)"/i.exec(head)?.[1] ?? null;
const ogTitle = decode(meta(head, "property", "og:title"));
const ogUrl = meta(head, "property", "og:url");
const ogImage = decode(meta(head, "property", "og:image"));
const twCard = meta(head, "name", "twitter:card");
const twImage = decode(meta(head, "name", "twitter:image"));

check(canonical === pageUrl, "canonical URL in <head>", canonical ?? "missing");
check(ogUrl === pageUrl, "og:url", ogUrl ?? "missing");
check(Boolean(ogTitle && /\$[\d,]+/.test(ogTitle)), "og:title shows savings", ogTitle ?? "missing");
check(Boolean(meta(head, "property", "og:description")), "og:description present");
check(twCard === "summary_large_image", "twitter:card is summary_large_image", twCard ?? "missing");
check(Boolean(ogImage?.startsWith(`${origin}/report/${id}/opengraph-image`)), "og:image is absolute", ogImage ?? "missing");
check(Boolean(twImage?.startsWith(`${origin}/report/${id}/twitter-image`)), "twitter:image is absolute", twImage ?? "missing");
check(meta(head, "property", "og:image:width") === "1200" && meta(head, "property", "og:image:height") === "630", "og:image is 1200x630");

for (const [label, url] of [["og:image", ogImage], ["twitter:image", twImage]]) {
  if (!url) continue;
  const res = await fetch(url);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  check(res.ok && png && (res.headers.get("content-type") ?? "").startsWith("image/png"), `${label} returns a PNG`, `HTTP ${res.status}, ${bytes.length} bytes`);
}

const rscRes = await fetch(pageUrl, { headers: { RSC: "1" } });
const rsc = await rscRes.text();
const apiRes = await fetch(`${origin}/api/reports/${id}`);
const api = await apiRes.text();
check(apiRes.status === 200, "public API returns the report", `HTTP ${apiRes.status}`);
try {
  const keys = Object.keys(JSON.parse(api).report ?? {}).sort().join(",");
  check(keys === "createdAt,id,pricingCatalogVersion,report,sources,workload", "API exposes only allowed fields", keys);
} catch {
  check(false, "API returns JSON");
}

const emailPattern = /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
for (const [label, body] of [["HTML", html], ["RSC payload", rsc], ["API", api]]) {
  const found = (body.match(emailPattern) ?? []).filter((m) => !/\.(png|jpe?g|svg|js|css)$/i.test(m));
  check(found.length === 0, `${label}: no email addresses`, found.slice(0, 3).join(", "));
  for (const value of privateValues) {
    check(!body.toLowerCase().includes(value.toLowerCase()), `${label}: no "${value}"`);
  }
}

const missing = await fetch(`${origin}/report/AAAAAAAAAAAAAAAAAAAAAA`, { headers: { "User-Agent": BOT_UA } });
const missingHtml = await missing.text();
check(/couldn(&#x27;|')t find that report/i.test(missingHtml), "unknown id shows the not-found page", `HTTP ${missing.status}`);
check(/<meta[^>]+name="robots"[^>]+noindex/i.test(missingHtml), "unknown id is noindex");
const malformed = await fetch(`${origin}/api/reports/not-a-real-id`);
check(malformed.status === 404, "malformed id returns 404 from the API", `HTTP ${malformed.status}`);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
