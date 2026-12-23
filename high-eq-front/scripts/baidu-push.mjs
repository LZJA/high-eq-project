import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const sitemapPath = path.join(projectRoot, "client/public/sitemap.xml");

const site = process.env.BAIDU_PUSH_SITE || "https://www.higheq.top";
const token = process.env.BAIDU_PUSH_TOKEN;

if (!token) {
  console.error(
    "Missing BAIDU_PUSH_TOKEN. Usage: BAIDU_PUSH_TOKEN=your_token pnpm run seo:baidu-push"
  );
  process.exit(1);
}

const sitemapXml = await fs.readFile(sitemapPath, "utf8");
const urls = Array.from(sitemapXml.matchAll(/<loc>(.*?)<\/loc>/g))
  .map((match) => match[1].trim())
  .filter(Boolean);

if (!urls.length) {
  console.error("No URLs found in client/public/sitemap.xml");
  process.exit(1);
}

const endpoint = `http://data.zz.baidu.com/urls?site=${encodeURIComponent(site)}&token=${encodeURIComponent(token)}`;
const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "Content-Type": "text/plain; charset=utf-8",
  },
  body: urls.join("\n"),
});

const body = await response.text();
console.log(`HTTP ${response.status}: ${body}`);

if (!response.ok) {
  process.exit(1);
}
