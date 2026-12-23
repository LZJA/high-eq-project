import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const sitemapPath = path.join(projectRoot, "client/public/sitemap.xml");

const site = (process.env.BAIDU_PUSH_SITE || "https://www.higheq.top").trim();
const rawToken = (process.env.BAIDU_PUSH_TOKEN || "").trim();
const token = rawToken.includes("token=")
  ? rawToken.split("token=")[1].split("&")[0].trim()
  : rawToken;
const offset = Number.parseInt(process.env.BAIDU_PUSH_OFFSET || "0", 10) || 0;
const limit = process.env.BAIDU_PUSH_LIMIT
  ? Number.parseInt(process.env.BAIDU_PUSH_LIMIT, 10)
  : undefined;

if (!token) {
  console.error(
    "Missing BAIDU_PUSH_TOKEN. Usage: BAIDU_PUSH_TOKEN=your_token pnpm run seo:baidu-push"
  );
  process.exit(1);
}

const sitemapXml = await fs.readFile(sitemapPath, "utf8");
const allUrls = Array.from(sitemapXml.matchAll(/<loc>(.*?)<\/loc>/g))
  .map((match) => match[1].trim())
  .filter(Boolean);
const urls =
  limit && limit > 0 ? allUrls.slice(offset, offset + limit) : allUrls.slice(offset);

if (!urls.length) {
  console.error("No URLs found in client/public/sitemap.xml for the requested range");
  process.exit(1);
}

// Baidu push API expects raw site=https://... without percent-encoding colons/slashes.
const endpoint = `http://data.zz.baidu.com/urls?site=${site}&token=${encodeURIComponent(token)}`;
const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "Content-Type": "text/plain; charset=utf-8",
  },
  body: urls.join("\n"),
});

const body = await response.text();
console.log(`Pushed ${urls.length} URL(s) -> HTTP ${response.status}: ${body}`);

if (!response.ok) {
  process.exit(1);
}
