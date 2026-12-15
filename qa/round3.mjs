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
    const base = "http://127.0.0.1:" + port;
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const snap = async (name, top = true) => {
      await page.evaluate(async (top) => {
        if (top) scrollTo(0, 0);
        document.activeElement?.blur();
        await document.fonts.ready;
        await Promise.all(
          [...document.images].map((i) => i.decode().catch(() => {})),
        );
      }, top);
      await page.waitForTimeout(230);
      const flags = await page.evaluate(() => {
        const errors = [];
        if (document.documentElement.scrollWidth > innerWidth)
          errors.push("overflow");
        if ([...document.images].some((i) => !i.naturalWidth))
          errors.push("missing image");
        for (const el of document.querySelectorAll(
          ".bar strong,.mapIndex,.chain button,.legLine,.transferFields,.quick,.bookTop,.dayHead",
        ))
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({ path: resolve("qa/round3/" + name + ".png") });
    };
    await page.goto(base + "/");
    assert.equal(await page.locator(".strip button").count(), 10);
    await snap(width + "-home");
    await page.getByRole("searchbox").fill("مراكش");
    await page.waitForTimeout(700);
    await page.locator(".strip button").first().click();
    await snap(width + "-guide");
    await click("+ Add");
    await click("View itinerary (1)");
    await page.locator(".settings summary").click();
    await page.locator(".settings input[type=date]").fill("2026-12-12");
    const add = async (slug) => {
      await click("Add city");
      await page.locator("select[name=destination]").selectOption(slug);
      await page.locator("input[name=stay]").fill("1");
      await click("Add to route");
    };
    await add("rome");
    await page.locator(".timeline .dayHead button").last().click();
    await page.waitForURL("**/destination/rome");
    assert.equal(await page.locator(".addDock select").inputValue(), "2");
    await click("+ Add");
    await click("View itinerary (2)");
    await page.locator(".leg summary").first().click();
    await page.locator(".leg input[type=number]").first().fill("270");
    await page.locator(".leg input[type=number]").nth(1).fill("125");
    await page
      .locator(".leg")
      .first()
      .evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap(
      width === 1440
        ? "feature"
        : width === 390
          ? "feature-mobile"
          : width + "-transfer",
      false,
    );
    await click("Start after arrival");
    assert.equal(await page.locator(".issue").count(), 0);
    await add("dubai");
    await click("Add day");
    assert.equal(await page.locator(".timeline").count(), 5);
    await click("Remove day");
    await click("Show Rome");
    assert.equal(await page.locator(".cityPoster h2").innerText(), "Rome");
    const order = () => page.locator(".chain b").allTextContents();
    const before = await order();
    page.once("dialog", (d) => d.accept());
    await click("Move city earlier");
    assert.deepEqual(await order(), ["Rome", "Marrakech", "Dubai"]);
    await click("Undo reorder");
    assert.deepEqual(await order(), before);
    page.once("dialog", (d) => d.accept());
    await click("Move city earlier");
    await page.reload();
    assert.equal(
      await page.locator(".eventInfo b").first().innerText(),
      "Colosseum",
    );
    await click("Review transfer conflicts");
    await click("Start after arrival");
    assert.equal(await page.locator(".issue").count(), 0);
    await page.getByRole("spinbutton", { name: "Travelers" }).fill("2");
    await click("Budget");
    const sum = await page.locator(".bar strong").innerText();
    assert.match(sum, /1,173/);
    await snap(width + "-budget");
    await click("Summary & export");
    await snap(width === 1440 ? "result" : width + "-result");
    const file = page.waitForEvent("download");
    await click("Export JSON");
    const bytes = readFileSync(await (await file).path());
    const json = JSON.parse(bytes);
    assert.equal(json.version, 3);
    assert.equal(json.trip.days[1].transfer.price, 125);
    assert.equal(json.trip.days[0].stops[0].start, 690);
    await page.locator("input[type=file]").setInputFiles({
      name: "route.json",
      mimeType: "application/json",
      buffer: bytes,
    });
    await page.waitForURL("**/plan/*");
    assert.equal(await page.locator(".bar strong").innerText(), sum);
    assert.deepEqual(await order(), ["Rome", "Marrakech", "Dubai"]);
    if (width === 1440) {
      await click("Summary & export");
      const legacy = {
        version: 1,
        trip: { ...json.trip, slug: "rome", days: [json.trip.days[0]] },
      };
      delete legacy.trip.days[0].city;
      await page.locator("input[type=file]").setInputFiles({
        name: "legacy.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(legacy)),
      });
      await page.waitForURL("**/plan/*");
      assert.equal(
        await page.locator(".eventInfo b").first().innerText(),
        "Colosseum",
      );
      await page.reload();
      assert.equal(await page.locator(".timeline").count(), 1);
    }
    await click("My trips");
    await click("Try sample trip");
    await click("Show Rome");
    await snap(
      width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-route",
    );
    await click("العربية");
    await click("اعرض دبي");
    await snap(width === 390 ? "arabic" : width + "-arabic");
    await page.locator("nav button").last().click();
    await snap(width + "-print-ar");
    if (width === 1440)
      await page.pdf({
        path: resolve("qa/round3/arabic.pdf"),
        format: "A4",
        printBackground: true,
      });
    await page.close();
    console.log("passed", width);
  }
  console.log({ problems });
  writeFileSync(
    resolve("qa/round3/checks.json"),
    JSON.stringify(problems, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
