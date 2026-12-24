import { chromium } from "playwright-core";
import { preview } from "vite";
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
let port = 4713;
const start = () =>
  preview({ preview: { port, host: "127.0.0.1", strictPort: true } });
const server = await start().catch((e) => {
  if (e.code !== "EACCES") throw e;
  port = 14713;
  console.log("4713 reserved by OS, using", port);
  return start();
});
let browser;
const problems = [],
  metrics = [];
try {
  const cache = process.env.LOCALAPPDATA + "/ms-playwright";
  const executablePath =
    process.env.ATLAS_BROWSER ||
    (!existsSync(chromium.executablePath()) && existsSync(cache)
      ? readdirSync(cache)
          .sort()
          .reverse()
          .filter((v) => v.startsWith("chromium_headless_shell-"))
          .map(
            (v) =>
              cache +
              "/" +
              v +
              "/chrome-headless-shell-win64/chrome-headless-shell.exe",
          )
          .find(existsSync)
      : undefined);
  browser = await chromium.launch({
    executablePath,
    args: ["--disable-webgl"],
  });
  for (const width of [1440, 390, 768, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 1440 ? 900 : 844 },
      reducedMotion: width === 360 ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(5500);
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(m.text());
    });
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) problems.push(r.url());
    });
    await page.addInitScript(() => {
      window.metrics = { lcp: 0, cls: 0 };
      new PerformanceObserver((l) => {
        for (const e of l.getEntries())
          if (!e.hadRecentInput) window.metrics.cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver(
        (l) => (window.metrics.lcp = l.getEntries().at(-1).startTime),
      ).observe({ type: "largest-contentful-paint", buffered: true });
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const shot = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(390);
      const checks = await page.evaluate(() => {
        const issues = [];
        for (const svg of document.querySelectorAll(".sketch figcaption svg")) {
          if (
            svg.getBoundingClientRect().height !== 17 ||
            svg.getBoundingClientRect().width !== 17
          )
            issues.push("oversized icon");
        }
        for (const amount of document.querySelectorAll(
          ".bar strong bdi,.dayHead bdi",
        )) {
          const range = document.createRange();
          range.selectNodeContents(amount);
          const tops = Array.from(range.getClientRects(), (r) =>
            Math.round(r.top),
          );
          if (
            Math.max(...tops) - Math.min(...tops) > 5 ||
            amount.parentElement.scrollWidth >
              amount.parentElement.clientWidth + 2
          )
            issues.push("amount wrap " + amount.textContent);
        }
        for (const row of document.querySelectorAll(".dayHead,.quick")) {
          const boxes = Array.from(row.children, (e) =>
            e.getBoundingClientRect(),
          );
          if (
            boxes.some((box, i) =>
              boxes
                .slice(i + 1)
                .some(
                  (b) =>
                    Math.min(box.right, b.right) - Math.max(box.left, b.left) >
                      1 &&
                    Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top) >
                      1,
                ),
            )
          )
            issues.push("overlap");
        }
        return issues;
      });
      problems.push(...checks.map((msg) => width + " " + name + " " + msg));
      await page.screenshot({
        path: resolve("qa/" + width + "-" + name + ".png"),
        fullPage: true,
      });
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        problems.push(width + " overflow " + name);
    };
    await page.goto("http://127.0.0.1:" + port + "/");
    await shot("home");
    metrics.push({ width, ...(await page.evaluate(() => window.metrics)) });
    await click("العربية");
    await shot("ar");
    await click("English");
    await click("New trip");
    await page.keyboard.press("Escape");
    assert.equal(
      await page.evaluate(() => document.activeElement.textContent),
      "New trip",
    );
    if (width === 768)
      await page.locator(".strip button").first().press("Enter");
    else await page.locator(".pin.selected").click();
    await page.waitForURL("**/destination/paris");
    await shot("guide");
    await click("+ Add");
    await click("+ Add");
    await click("View itinerary (2)");
    await page.getByLabel("Move to").first().selectOption("1");
    await page.getByRole("spinbutton", { name: "Travelers" }).fill("2");
    assert.match(await page.locator(".bar strong").innerText(), /430/);
    await page.reload();
    await shot("plan");
    assert.match(await page.locator(".bar strong").innerText(), /430/);
    await click("Budget");
    await page.getByLabel("Shared transport").first().fill("50");
    await page.getByLabel("Shared amount").first().fill("20");
    assert.match(await page.locator(".metrics").innerText(), /250/);
    await page.locator("main").focus();
    await shot("budget");
    await click("Summary & export");
    const file = page.waitForEvent("download");
    await click("Export JSON");
    const bytes = readFileSync(await (await file).path());
    const data = JSON.parse(bytes);
    assert.deepEqual(
      data.trip.days.map((d) => d.stops.length),
      [1, 1],
    );
    await page.locator("input[type=file]").setInputFiles({
      name: "atlas.json",
      mimeType: "application/json",
      buffer: bytes,
    });
    await page.waitForURL("**/plan/*");
    assert.equal(
      await page.locator("main input[type=date]").inputValue(),
      data.trip.date,
    );
    assert.match(await page.locator(".bar strong").innerText(), /500/);
    await click("العربية");
    await page.locator("nav button").nth(3).click();
    await shot("summary-ar");
    if (width === 1440)
      await page.pdf({ path: resolve("qa/arabic.pdf"), format: "A4" });
    await page.goBack();
    await page.waitForURL("**/plan/*");
    await click("English");
    await click("New trip");
    await page.locator("dialog select[name=city]").selectOption("paris");
    await click("Create trip");
    assert.equal(await page.locator(".vacant").count(), 2);
    await click("Add place");
    for (let j = 0; j < 4; j++) await click("+ Add");
    await click("View itinerary (4)");
    const names = () => page.locator(".eventInfo b").allTextContents();
    const original = await names();
    await click("Edit");
    await page.getByLabel("Fix time").check();
    assert.ok(await page.getByLabel("Move to").first().isDisabled());
    await click("Edit");
    await click("Suggest shorter route");
    await shot("suggest");
    await click("Apply order");
    assert.equal((await names())[1], "Arc de Triomphe");
    await click("Undo change");
    assert.deepEqual(await names(), original);
    await click("Suggest shorter route");
    await click("Apply order");
    await page.reload();
    assert.equal((await names())[1], "Arc de Triomphe");
    assert.ok(await page.getByLabel("Move to").first().isDisabled());
    await shot("timeline");
    await page
      .getByRole("button", { name: "Edit", exact: true })
      .nth(1)
      .click();
    await page.locator(".editor input[type=time]").fill("09:15");
    await page.getByText("Time conflict").first().waitFor();
    await shot("conflict");
    await click("العربية");
    await shot("timeline-ar");
    await page.locator("nav button").nth(2).click();
    await shot("budget-ar");
    await page.locator("nav button").nth(3).click();
    await shot("route-print-ar");
    if (width === 1440)
      await page.pdf({ path: resolve("qa/route-arabic.pdf"), format: "A4" });
    const exported = page.waitForEvent("download");
    await click("تصدير JSON");
    const saved = readFileSync(await (await exported).path());
    assert.equal(JSON.parse(saved).trip.days[0].stops[0].fixed, true);
    await page.locator("input[type=file]").setInputFiles({
      name: "route.json",
      mimeType: "application/json",
      buffer: saved,
    });
    await page.waitForURL("**/plan/*");
    assert.ok(await page.locator(".quick select").first().isDisabled());
    assert.equal((await names())[1], "قوس النصر");
    if (width === 390) {
      const identical = JSON.parse(saved);
      const first = identical.trip.days[0].stops[0];
      identical.trip.days[0].stops = [
        first,
        { ...first, start: 720, fixed: false },
      ];
      await page.locator("nav button").nth(3).click();
      await page.locator("input[type=file]").setInputFiles({
        name: "same.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(identical)),
      });
      await page.waitForURL("**/plan/*");
      assert.equal(await page.locator(".sketch svg[role=img] g").count(), 1);
      await shot("coincident-ar");
    }
    if (width === 390 || width === 1440) {
      await click("English");
      await click("Explore");
      await page.getByRole("searchbox").fill("القاهرة");
      await page.waitForTimeout(700);
      assert.equal(await page.locator("h1").innerText(), "Cairo");
      await shot("cairo");
      await page.getByRole("searchbox").fill("zzzz");
      await click("Clear filters");
      await click("Next");
      await page.waitForTimeout(720);
      await click("New trip");
      await page.locator("dialog input[name=days]").fill("1");
      await page.locator("dialog select[name=currency]").selectOption("SAR");
      await click("Create trip");
      assert.match(await page.locator(".bar strong").innerText(), /0/);
      await click("My trips");
      const count = await page.locator("main .row").count();
      await click("Duplicate");
      assert.equal(await page.locator("main .row").count(), count + 1);
      page.once("dialog", (d) => d.accept());
      await click("Delete");
      assert.equal(await page.locator("main .row").count(), count);
      await page.locator("input[type=file]").setInputFiles({
        name: "bad.json",
        mimeType: "application/json",
        buffer: Buffer.from("{}"),
      });
      await page.getByRole("alert").waitFor();
      await page.evaluate(() => localStorage.setItem("atlas.v1", "bad"));
      await page.reload();
      await page.getByRole("alert").waitFor();
      page.once("dialog", (d) => d.accept());
      await click("Reset");
      await page.waitForURL("**/");
    }
    await page.close();
    console.log("passed", width);
  }
  console.log({ problems, metrics });
  writeFileSync(
    resolve("qa/metrics.json"),
    JSON.stringify({ problems, metrics }, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
