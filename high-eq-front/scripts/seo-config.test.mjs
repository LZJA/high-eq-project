import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(projectRoot, "..");

const scenarios = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "shared/scenarios.json"), "utf8")
);
const indexHtml = fs.readFileSync(
  path.join(projectRoot, "client/index.html"),
  "utf8"
);
const sitemap = fs.readFileSync(
  path.join(projectRoot, "client/public/sitemap.xml"),
  "utf8"
);
const prerenderScript = fs.readFileSync(
  path.join(projectRoot, "scripts/prerender-home.mjs"),
  "utf8"
);
const nginxConfig = fs.readFileSync(
  path.join(repoRoot, "deployment/nginx-front.conf"),
  "utf8"
);

test("sitemap contains only canonical public pages", () => {
  assert.match(sitemap, /<loc>https:\/\/www\.higheq\.top\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/www\.higheq\.top\/talktype<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/www\.higheq\.top\/high-eq-reply<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/www\.higheq\.top\/scenarios<\/loc>/);
  for (const item of scenarios) {
    assert.match(
      sitemap,
      new RegExp(`<loc>https://www\\.higheq\\.top/scenarios/${item.slug}</loc>`)
    );
  }
  assert.doesNotMatch(sitemap, /<loc>https:\/\/www\.higheq\.top\/app<\/loc>/);
  assert.doesNotMatch(sitemap, /<loc>https:\/\/www\.higheq\.top\/eq-score<\/loc>/);
  assert.doesNotMatch(sitemap, /<loc>https:\/\/www\.higheq\.top\/eq-emergency<\/loc>/);
});

test("scenarios library has 8 complete guides for prerender and SEO", () => {
  assert.equal(scenarios.length, 8);
  assert.match(prerenderScript, /shared\/scenarios\.json/);
  assert.match(prerenderScript, /"\/scenarios"/);
  for (const item of scenarios) {
    assert.ok(item.slug && item.title && item.seoTitle && item.seoDescription);
    assert.ok(item.recommendedReplies.length >= 4);
    assert.ok(item.avoidExamples.length >= 2);
    assert.ok(item.faq.length >= 3);
  }
});

test("high-eq-reply is a prerendered public SEO route", () => {
  assert.match(prerenderScript, /"\/high-eq-reply"/);
  assert.match(prerenderScript, /high-eq-reply\.html/);
  assert.match(prerenderScript, /https:\/\/www\.higheq\.top\/high-eq-reply/);
  assert.match(prerenderScript, /高情商回复生成器/);
  assert.match(prerenderScript, /风格标签/);
  assert.match(prerenderScript, /继续聊/);
  assert.match(prerenderScript, /长上下文/);
});

test("nginx redirects apex domain to canonical www host", () => {
  assert.match(nginxConfig, /server_name\s+higheq\.top;/);
  assert.match(
    nginxConfig,
    /return\s+301\s+https:\/\/www\.higheq\.top\$request_uri;/
  );
});

test("app-only routes are marked noindex", () => {
  assert.match(
    nginxConfig,
    /location\s+~\s+\^\(\/app|\/guest-reply-chat|\/login|\/register|\/history|\/favorites|\/profiles|\/admin\)/
  );
  assert.match(
    nginxConfig,
    /add_header\s+X-Robots-Tag\s+"noindex, nofollow"\s+always;/
  );
  assert.match(nginxConfig, /try_files\s+\/index\.html\s+=404;/);
});

test("public SPA routes can serve prerendered html files", () => {
  assert.match(nginxConfig, /try_files\s+\$uri\s+\$uri\.html\s+\$uri\/\s+\/index\.html;/);
});

test("index.html avoids blocked Google Fonts and declares Baidu responsive meta", () => {
  assert.doesNotMatch(indexHtml, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
  assert.match(
    indexHtml,
    /<meta\s+name="applicable-device"\s+content="pc,mobile"\s*\/>/
  );
  assert.doesNotMatch(indexHtml, /<noscript>[\s\S]*?<h1[\s>]/);
});

test("prerender strips noscript fallback and refreshes sitemap lastmod", () => {
  assert.match(prerenderScript, /noscriptBlockPattern/);
  assert.match(prerenderScript, /refreshSitemapLastmod/);
});
