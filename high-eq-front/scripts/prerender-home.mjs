import http from "node:http";
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const distDir = path.join(projectRoot, "dist");
const indexPath = path.join(distDir, "index.html");
const sitemapPath = path.join(distDir, "sitemap.xml");
const scenarioGuides = JSON.parse(
  readFileSync(path.join(projectRoot, "shared/scenarios.json"), "utf8")
);
const seoBlockPattern = /    <!-- SEO:PAGE_START -->[\s\S]*?    <!-- SEO:PAGE_END -->/;
const noscriptBlockPattern = /\s*<noscript>[\s\S]*?<\/noscript>\s*/;
const blockedHosts = new Set([
  "hm.baidu.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
]);

const pageSeo = {
  "/": {
    title: "HighEQ 高情商回复生成助手 - 5条候选、截图识别和继续聊",
    description:
      "HighEQ 根据聊天内容、关系和真实想法生成 5 条高情商回复，支持动态风格标签、人物档案、聊天截图识别和继续聊上下文记录。",
    keywords:
      "HighEQ,高情商回复,AI回复生成,AI聊天助手,智能回复生成,社交聊天,情商助手,聊天技巧,聊天截图识别,继续聊,风格标签,人物档案,恋爱聊天回复,职场沟通",
    canonicalUrl: "https://www.higheq.top/",
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: "高情商回复生成助手",
        alternateName: "HighEQ",
        url: "https://www.higheq.top/",
        description:
          "HighEQ 是 AI 高情商回复生成助手，支持聊天截图识别、5 条智能候选、动态风格标签、人物档案和继续聊上下文记录，帮你把一段聊天自然接下去。",
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Web",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "CNY",
        },
      },
    ],
  },
  "/talktype": {
    title: "TalkType 情商测试 - 免费测你的高情商沟通人格",
    description:
      "完成 24 道真实沟通场景题，测出你的 TalkType 沟通人格、SWBC 四维代码、表达优势和沟通盲区。",
    keywords:
      "TalkType,沟通人格测试,情商测试,EQ测试,高情商测试,MBTI式人格测试,高情商回复",
    canonicalUrl: "https://www.higheq.top/talktype",
    twitterCard: "summary",
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "Quiz",
        name: "TalkType 沟通人格测试",
        description:
          "完成 24 道真实沟通场景题，测出你的 TalkType 沟通人格、SWBC 四维代码、表达优势和沟通盲区。",
        url: "https://www.higheq.top/talktype",
        inLanguage: "zh-CN",
        educationalUse: "Self assessment",
        assesses: ["沟通人格", "情绪洞察", "表达温度", "边界稳定", "局势掌控"],
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "TalkType 是情商测试吗？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "TalkType 更像一个高情商沟通人格测试，会用真实聊天场景观察你的表达倾向。它适合自我了解和沟通训练，不等同于心理诊断或正式测评。",
            },
          },
          {
            "@type": "Question",
            name: "测试会保存我的聊天隐私吗？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "TalkType 使用的是预设沟通场景题，不需要上传真实聊天记录。结果只用于展示你的沟通人格、四维分数和表达建议。",
            },
          },
          {
            "@type": "Question",
            name: "结果是怎么算出来的？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "每个选项会影响 S 情绪洞察、W 表达温度、B 边界稳定、C 局势掌控四个维度，再匹配最接近的 TalkType 人格中心点。",
            },
          },
          {
            "@type": "Question",
            name: "为什么不是直接给一个 EQ 分数？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "单一分数很难解释你到底哪里强、哪里容易踩坑。TalkType 更关注你的沟通风格，所以会给人格类型和四维画像。",
            },
          },
        ],
      },
    ],
  },
  "/high-eq-reply": {
    title: "高情商回复生成器 - 多风格标签和继续聊长上下文",
    description:
      "HighEQ 高情商回复生成器根据聊天内容生成多条带风格标签的 AI 回复，帮你快速判断不同表达差异，并通过继续聊保留长上下文聊天内容。",
    keywords:
      "高情商回复生成器,高情商回复,AI聊天回复,风格标签,继续聊,长上下文聊天,AI回复生成器,职场回复,恋爱聊天回复",
    canonicalUrl: "https://www.higheq.top/high-eq-reply",
    twitterCard: "summary",
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: "高情商回复生成器",
        alternateName: "HighEQ",
        url: "https://www.higheq.top/high-eq-reply",
        description:
          "HighEQ 高情商回复生成器可以根据聊天内容、关系和表达目的生成多条带风格标签的 AI 回复，并通过继续聊保留长上下文聊天内容。",
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Web",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "CNY",
        },
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "高情商回复生成器适合什么场景？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "适合不知道怎么回、担心说重了、想拒绝又怕伤关系、想安慰但怕显得敷衍等聊天场景。HighEQ 会根据关系、上下文和你的真实想法生成多条候选回复。",
            },
          },
          {
            "@type": "Question",
            name: "生成的回复会不会很像模板？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "HighEQ 默认给出多条不同表达角度的回复，并用风格标签标注差异。标签会根据具体聊天关系和语境变化生成，帮助你更快选出最贴近当下的一条。",
            },
          },
          {
            "@type": "Question",
            name: "继续聊和普通回复生成有什么区别？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "普通生成更适合快速回一句。继续聊会保留前面的聊天内容、你采纳过的回复和对方后续回应，形成长上下文记录，适合一段对话持续推进。",
            },
          },
          {
            "@type": "Question",
            name: "可以上传聊天截图吗？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "可以。HighEQ 支持聊天截图识别，也支持直接粘贴文字。截图适合长对话和复杂上下文，文字适合快速生成一句回复。",
            },
          },
          {
            "@type": "Question",
            name: "为什么不是只给一个标准答案？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "聊天没有唯一正确答案。不同关系、不同语气和不同目的会对应不同表达方式，所以 HighEQ 更适合提供几条可选回复，让你选最像自己的那条。",
            },
          },
        ],
      },
    ],
  },
  "/scenarios": {
    title: "高情商回复场景话术库 - 职场、恋爱、相亲、亲戚聊天示范 | HighEQ",
    description:
      "精选 8 大高频难回聊天场景：拒绝同事甩锅、领导夸奖回复、客户压价催进度、暧昧冷场接话、相亲破冰、吵架道歉、安慰朋友和应对亲戚催婚，提供可直接复制的高情商示范。",
    keywords:
      "高情商回复话术,高情商聊天场景,职场高情商回复,恋爱聊天回复,相亲回复话术,亲戚催婚回复,怎么高情商回消息,HighEQ",
    canonicalUrl: "https://www.higheq.top/scenarios",
    twitterCard: "summary",
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "高情商回复场景话术库",
        url: "https://www.higheq.top/scenarios",
        description:
          "覆盖职场拒绝、领导夸奖、客户催进度、暧昧冷场、相亲破冰、吵架道歉、安慰朋友和亲戚催婚等 8 大高频聊天场景的高情商回复示范与避坑指南。",
        hasPart: scenarioGuides.map((item) => ({
          "@type": "Article",
          headline: item.title,
          url: `https://www.higheq.top/scenarios/${item.slug}`,
        })),
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "首页",
            item: "https://www.higheq.top/",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "高情商回复场景库",
            item: "https://www.higheq.top/scenarios",
          },
        ],
      },
    ],
  },
  ...Object.fromEntries(
    scenarioGuides.map((item) => {
      const canonicalUrl = `https://www.higheq.top/scenarios/${item.slug}`;
      return [
        `/scenarios/${item.slug}`,
        {
          title: item.seoTitle,
          description: item.seoDescription,
          keywords: item.keywords,
          canonicalUrl,
          ogType: "article",
          twitterCard: "summary",
          structuredData: [
            {
              "@context": "https://schema.org",
              "@type": "Article",
              headline: item.title,
              description: item.seoDescription,
              mainEntityOfPage: canonicalUrl,
              inLanguage: "zh-CN",
              author: {
                "@type": "Organization",
                name: "HighEQ",
                url: "https://www.higheq.top/",
              },
              publisher: {
                "@type": "Organization",
                name: "HighEQ",
                url: "https://www.higheq.top/",
              },
            },
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                {
                  "@type": "ListItem",
                  position: 1,
                  name: "首页",
                  item: "https://www.higheq.top/",
                },
                {
                  "@type": "ListItem",
                  position: 2,
                  name: "高情商回复场景库",
                  item: "https://www.higheq.top/scenarios",
                },
                {
                  "@type": "ListItem",
                  position: 3,
                  name: item.shortTitle,
                  item: canonicalUrl,
                },
              ],
            },
            {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: item.faq.map((faqItem) => ({
                "@type": "Question",
                name: faqItem.question,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: faqItem.answer,
                },
              })),
            },
          ],
        },
      ];
    })
  ),
};

const prerenderRoutes = [
  { path: "/", output: "index.html", waitForText: "HighEQ" },
  { path: "/talktype", output: "talktype.html", waitForText: "TalkType 沟通人格测试" },
  { path: "/high-eq-reply", output: "high-eq-reply.html", waitForText: "高情商回复生成器" },
  { path: "/scenarios", output: "scenarios.html", waitForText: "高情商回复场景话术库" },
  ...scenarioGuides.map((item) => ({
    path: `/scenarios/${item.slug}`,
    output: `scenarios/${item.slug}.html`,
    waitForText: item.title,
  })),
];

const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".ico", "image/x-icon"],
  [".txt", "text/plain; charset=utf-8"],
  [".xml", "application/xml; charset=utf-8"],
]);

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function indentBlock(value, spaces = 6) {
  const padding = " ".repeat(spaces);
  return value
    .split("\n")
    .map((line) => `${padding}${line}`)
    .join("\n");
}

function renderMetaTag(attributes) {
  const renderedAttributes = Object.entries(attributes)
    .map(([key, value]) => `${key}="${escapeHtml(value)}"`)
    .join(" ");
  return `    <meta ${renderedAttributes} />`;
}

function renderSeoBlock(seo) {
  const tags = [
    "    <!-- SEO:PAGE_START -->",
    `    <title>${escapeHtml(seo.title)}</title>`,
    renderMetaTag({ name: "description", content: seo.description }),
    renderMetaTag({ name: "keywords", content: seo.keywords }),
    renderMetaTag({ name: "robots", content: "index,follow" }),
    `    <link rel="canonical" href="${escapeHtml(seo.canonicalUrl)}" />`,
    renderMetaTag({ property: "og:type", content: seo.ogType || "website" }),
    renderMetaTag({ property: "og:url", content: seo.canonicalUrl }),
    renderMetaTag({ property: "og:title", content: seo.title }),
    renderMetaTag({ property: "og:description", content: seo.description }),
    renderMetaTag({ property: "og:site_name", content: "HighEQ" }),
  ];

  if (seo.twitterCard) {
    tags.push(
      renderMetaTag({ name: "twitter:card", content: seo.twitterCard }),
      renderMetaTag({ name: "twitter:title", content: seo.title }),
      renderMetaTag({ name: "twitter:description", content: seo.description })
    );
  }

  for (const item of seo.structuredData || []) {
    tags.push(
      "    <script type=\"application/ld+json\">",
      indentBlock(JSON.stringify(item, null, 2)),
      "    </script>"
    );
  }

  tags.push("    <!-- SEO:PAGE_END -->");
  return tags.join("\n");
}

function validatePrerenderConfig() {
  for (const route of prerenderRoutes) {
    if (!pageSeo[route.path]) {
      throw new Error(`Missing SEO config for prerender route: ${route.path}`);
    }
  }
}

async function resolveBrowserPath() {
  const candidates = [
    process.env.PRERENDER_BROWSER_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
    "/usr/lib64/chromium-browser/headless_shell",
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try the next common browser path.
    }
  }

  throw new Error(
    "No Chrome/Edge executable found. Set PRERENDER_BROWSER_PATH to a Chromium-based browser."
  );
}

async function createStaticServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const requestUrl = new URL(req.url || "/", "http://127.0.0.1");
      const rawPath = decodeURIComponent(requestUrl.pathname);
      const normalizedPath = path.normalize(rawPath).replace(/^[/\\]+/, "");
      let filePath = path.resolve(distDir, normalizedPath);
      if (!filePath.startsWith(distDir + path.sep) && filePath !== distDir) {
        res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Forbidden");
        return;
      }

      const stat = await fs.stat(filePath).catch(() => null);
      if (!stat || stat.isDirectory()) {
        filePath = indexPath;
      }

      const body = await fs.readFile(filePath);
      res.writeHead(200, {
        "Content-Type": contentTypes.get(path.extname(filePath)) || "application/octet-stream",
      });
      res.end(body);
    } catch (error) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(String(error));
    }
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    server,
    origin: `http://127.0.0.1:${address.port}`,
  };
}

async function closeStaticServer(server) {
  if (!server.listening) {
    return;
  }
  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

async function main() {
  validatePrerenderConfig();
  const browserPath = await resolveBrowserPath();
  const { server, origin } = await createStaticServer();
  let browser;

  try {
    browser = await chromium.launch({
      executablePath: browserPath,
      headless: true,
    });

    const page = await browser.newPage({
      viewport: { width: 1366, height: 900 },
    });

    page.on("console", (message) => {
      if (message.type() === "error") {
        if (message.text().includes("Failed to load resource: net::ERR_FAILED")) {
          return;
        }
        console.warn(`[prerender console] ${message.text()}`);
      }
    });

    await page.route("**/*", async (route) => {
      const hostname = new URL(route.request().url()).hostname;
      if (blockedHosts.has(hostname)) {
        await route.abort();
        return;
      }
      await route.continue();
    });

    const indexHtml = await fs.readFile(indexPath, "utf8");
    if (!indexHtml.includes('<div id="root"></div>')) {
      throw new Error('Expected empty <div id="root"></div> in dist/index.html.');
    }
    if (!seoBlockPattern.test(indexHtml)) {
      throw new Error("Expected SEO marker block in dist/index.html.");
    }

    // 生成极简无预渲染 DOM 的应用壳 app-shell.html，供 /app、/profiles 等登录态路由使用，避免 PWA 冷启动下载并丢弃整页落地页 DOM
    const appShellHtml = indexHtml.replace(noscriptBlockPattern, "\n    ");
    await fs.writeFile(path.join(distDir, "app-shell.html"), appShellHtml, "utf8");
    console.log("Generated lightweight app shell into dist/app-shell.html");

    for (const route of prerenderRoutes) {
      await page.goto(`${origin}${route.path}`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForFunction(
        (text) => {
          const root = document.getElementById("root");
          return !!root && root.children.length > 0 && !!root.textContent?.includes(text);
        },
        route.waitForText,
        { timeout: 30000 }
      );
      await page.waitForTimeout(1000);

      const rootHtml = await page.$eval("#root", (element) => element.innerHTML);
      if (!rootHtml.trim()) {
        throw new Error(`Rendered #root is empty for ${route.path}.`);
      }

      const prerenderedHtml = indexHtml
        .replace(seoBlockPattern, renderSeoBlock(pageSeo[route.path]))
        .replace(noscriptBlockPattern, "\n    ")
        .replace(
          '<div id="root"></div>',
          `<div id="root" data-prerendered-route="${route.path}">${rootHtml}</div>`
        );

      const outputPath = path.join(distDir, route.output);
      await fs.mkdir(path.dirname(outputPath), { recursive: true });
      await fs.writeFile(outputPath, prerenderedHtml, "utf8");
      console.log(`Prerendered ${route.path} into ${path.relative(projectRoot, outputPath)}`);
    }

    await refreshSitemapLastmod();
  } finally {
    if (browser) {
      await browser.close();
    }
    await closeStaticServer(server);
  }
}

async function refreshSitemapLastmod() {
  const existing = await fs.readFile(sitemapPath, "utf8").catch(() => null);
  if (!existing) {
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const updated = existing.replace(
    /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g,
    `<lastmod>${today}</lastmod>`
  );
  await fs.writeFile(sitemapPath, updated, "utf8");
  console.log(`Updated dist/sitemap.xml lastmod to ${today}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
