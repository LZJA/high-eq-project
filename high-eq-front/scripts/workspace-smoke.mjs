import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const browser = await chromium.launch({
  executablePath:
    process.env.PRERENDER_BROWSER_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const index = fs.readFileSync("dist/index.html", "utf8");
const shell =
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  index.match(/<(?:script|link)[^>]*\/assets\/[^>]+>(?:<\/script>)?/g).join("") +
  '<div id="root"></div>';
const errors = [];
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      hasTouch: width < 600,
      permissions: ["clipboard-read", "clipboard-write"],
      colorScheme: width === 375 ? "light" : "dark",
    });
    console.log("start", width);
    page.on("console", (m) => {
      if (m.type() === "error") console.warn(m.text().slice(0, 140));
    });
    page.setDefaultTimeout(14000);
    page.on("pageerror", (err) => {
      console.log(err.message);
      errors.push(err.message);
    });
    await page.addInitScript(() => {
      localStorage.setItem("user", JSON.stringify({ id: "test", username: "demo" }));
      localStorage.setItem("access_token", "mock");
    });
    const generated = [];
    let items = [];
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        p = url.pathname;
      if (url.host !== "test.local") return route.abort();
      if (p.startsWith("/assets/") || p.startsWith("/images/"))
        return route.fulfill({ path: path.join("dist", p) });
      if (!p.startsWith("/api/")) return route.fulfill({ contentType: "text/html", body: shell });
      let data = [];
      if (p.endsWith("/oss/presign"))
        data = {
          uploadUrl: "https://test.local/api/upload",
          publicUrl: "https://test.local/safe.jpg",
          contentType: "image/jpeg",
        };
      if (p.endsWith("quota/status")) data = { tier: "lite", remainingQuota: 50, dailyQuota: 50 };
      if (p.endsWith("/chat-sessions"))
        data =
          req.method() === "POST"
            ? { id: "new" }
            : { items: [{ id: "other", title: "其他对话", status: "active" }], total: 1 };
      if (/chat-sessions\/(new|other)$/.test(p))
        data = {
          id: p.split("/").pop(),
          status: "active",
          title: "工作安排",
          messages: [],
          latestSuggestions: p.endsWith("other") ? [] : items,
          mode: "reply",
        };
      if (p.includes("/suggestions")) {
        const body = req.postDataJSON();
        generated.push(body);
        items = Array.from({ length: 5 }, (_, i) => ({
          id: generated.length + "-" + i,
          styleLabel: "语气" + i,
          content: "回复" + generated.length + "-" + i,
          reason: "理由",
        }));
        data = { suggestions: items };
      }
      if (p.endsWith("/refine")) data = { content: "修改完成" };
      if (p.endsWith("/analyze")) data = "这是测试报告";
      return route.fulfill({ json: { code: 200, data } });
    });
    const button = (name) => page.getByRole("button", { name, exact: true }).first();
    const txt = (str) => page.getByText(str, { exact: true }).first();
    async function noOverflow() {
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(scroll <= width + 1, "横向溢出 " + scroll + "/" + width);
    }
    await page.goto("https://test.local/app");

    await button("帮我润色草稿").click();
    await page.locator("#copilot-draft-reply").fill("我的原句");
    await noOverflow();
    console.log("width check ok");
    await page.locator(".compose-action button").click();
    await txt("回复1-0").waitFor();
    await button("语气1").click();
    await txt("回复1-1").waitFor();
    await button("微调").click();
    await txt("缩短一点").click();
    await txt("修改完成").waitFor();
    await page.keyboard.press("2");
    await txt("已复制").waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "修改完成");
    await page.getByText(/换一批 ·/).click();
    await txt("回复2-0").waitFor();
    assert.equal(generated[1].draftReply, "我的原句");
    await button("← 上一批").click();
    await button("查看全部").click();
    await txt("修改完成").waitFor();
    await noOverflow();
    console.log("width check ok");
    await button("帮我回消息").click();
    await page.locator("#copilot-opponent-msg").fill("这是一条草稿");
    if (width < 600) await button("对话").click();
    await page.getByRole("button", { name: /其他对话/ }).click();
    await page.waitForURL("**/reply-chat/other");
    assert.equal(await page.locator("#copilot-opponent-msg").inputValue(), "");
    await page.goto("https://test.local/reply-chat/new");
    assert.equal(await page.locator("#copilot-opponent-msg").inputValue(), "这是一条草稿");
    await button("发送前检查").click();
    await page.getByRole("dialog").locator("textarea").fill("随便");
    await button("检查表达风险 · 1 点").click();
    await txt("这是测试报告").waitFor();
    await page.keyboard.press("Escape");
    if (width === 375) {
      const tab = (name) =>
        page.locator("nav[aria-label=移动端主导航]").getByText(name, { exact: true });
      await tab("人格").click();
      await button("开始测试").click();
      await page.locator("button.min-h-14").first().click();
      await tab("话术库").click();
      await txt("最近使用").click();
      await txt("修改完成").waitFor();
      await tab("人格").click();
      await page.getByText(/继续测试/).waitFor();
    }
    await page.goto("https://test.local/app");
    await page.locator("#copilot-opponent-msg").waitFor();
    await button("我的风格").click();
    await page.getByRole("dialog").getByRole("combobox").first().selectOption("极简");
    await button("保存并应用").click();
    await button("场景工具箱").click();
    await button("拒绝借钱").click();
    assert.ok((await page.locator("#copilot-intent").inputValue()).includes("拒绝"));
    const file = {
      name: "demo.png",
      mimeType: "image/png",
      buffer: fs.readFileSync("dist/images/beian_icon.png"),
    };
    await page.locator("input[type=file]").setInputFiles([file, file]);
    await txt("识别 2 张 · 共 3 点").waitFor();
    await button("移除").click();
    await txt("识别 1 张 · 共 3 点").waitFor();
    await txt("识别 1 张 · 共 3 点").click();
    await page.getByRole("dialog").locator("textarea").fill("对方：今天能交付吗？");
    await page.getByText(/确认使用 ·/).click();
    assert.ok(
      (await page.locator("#copilot-opponent-msg").inputValue()).includes("对方：今天能交付吗？"),
    );
    await page.goto("https://test.local/orders");
    await txt("点数使用明细").click();
    await txt("用同一句话对比模型").click();
    await noOverflow();
    await page.goto("https://test.local/");
    await page.getByLabel("输入对方说的话快速试用").fill("能帮我看一下吗");
    await button("直接生成 · 1 点").click();
    await txt("回复3-0").waitFor();
    assert.equal(generated.length, 3);
    assert.equal(generated[2].modelPreference, "deepseek-v4-flash");
    assert.ok(generated[2].talkTypeContext.includes("极简"));
    await page.close();
    console.log(width, "passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
