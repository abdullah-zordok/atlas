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
      hasTouch: width < 500,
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
        document.activeElement?.blur();
        if (top) scrollTo(0, 0);
        await document.fonts.ready;
        await Promise.all(
          [...document.images].map((i) => i.decode().catch(() => {})),
        );
      }, top);
      await page.waitForTimeout(150);
      const flags = await page.evaluate(() => {
        const errors = [];
        for (const image of document.querySelectorAll(
          ".brand img,.flexBanner img",
        )) {
          if (
            image.width < 25 ||
            image.width > 38 ||
            image.height !== image.width ||
            getComputedStyle(image).transform !== "none"
          )
            errors.push("logo sizing");
        }
        const num = document.querySelector(".spending strong");
        if (num && getComputedStyle(num).color !== "rgb(255, 255, 255)")
          errors.push("amount contrast");
        const receipt = document.querySelector(".receipt");
        if (
          receipt &&
          receipt.clientWidth < receipt.parentElement.clientWidth - 2
        )
          errors.push("narrow receipt");
        if (document.documentElement.scrollWidth > innerWidth)
          errors.push("overflow");
        if ([...document.images].some((i) => !i.naturalWidth))
          errors.push("image");
        for (const el of document.querySelectorAll(
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({ path: resolve("qa/round6/" + name + ".png") });
    };
    const day = (city, transfer, stops = []) => ({
      city,
      transfer,
      stops,
      extra: 0,
      label: "",
      transport: 0,
    });

    await page.goto(base + "/");
    await page.waitForTimeout(720);
    const logo = page.locator(".brand img");
    assert.equal(await logo.getAttribute("alt"), "");
    assert.equal(
      await page.locator("link[rel=icon]").getAttribute("href"),
      "/brand/favicon.svg",
    );
    assert.equal(
      await logo.evaluate((el) => getComputedStyle(el).transform),
      "none",
    );
    assert.ok(
      await logo.evaluate((el) => el.width >= 29 && el.naturalWidth > 0),
    );
    assert.equal(
      await page.getByRole("button", { name: "ATLAS", exact: true }).count(),
      1,
    );
    await snap(
      width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-home",
    );
    const cards = page.locator(".strip button");
    if (width < 500) await cards.nth(1).tap();
    else await cards.nth(1).press("Enter");
    await page.waitForTimeout(700);
    assert.equal(await cards.nth(1).getAttribute("aria-pressed"), "true");
    assert.equal(
      await page.locator(".pin.selected").getAttribute("aria-pressed"),
      "true",
    );
    await snap(width + "-card", false);
    await click("العربية");
    await page.waitForTimeout(700);
    await snap(width + "-home-ar");
    if (width === 360 || width === 1440) {
      const sample = await page.evaluate(async () => {
        const el = document.createElement("div");
        el.id = "iconTest";
        el.style =
          "position:fixed;left:0;top:0;z-index:500;background:white;padding:16px;display:flex;align-items:center;gap:14px";
        document.body.append(el);
        for (const [name, w, bg] of [
          ["favicon", 16, "white"],
          ["mark", 29, "white"],
          ["inverse", 25, "#073e70"],
        ]) {
          const icon = new Image();
          icon.src = "/brand/" + name + ".svg";
          icon.alt = "";
          icon.style = "width:" + w + "px;height:" + w + "px;background:" + bg;
          el.append(icon);
          await icon.decode();
        }
        return el.children.length;
      });
      assert.equal(sample, 3);
      await page
        .locator("#iconTest")
        .screenshot({ path: resolve("qa/round6/" + width + "-icons.png") });
      await page.locator("#iconTest").evaluate((el) => el.remove());
    }
    assert.equal(
      await logo.evaluate((el) => getComputedStyle(el).transform),
      "none",
    );
    await click("English");
    await page.waitForTimeout(720);
    const other = page.locator(".pin:not(.selected):visible").first();
    if (await other.count()) {
      await other.click();
      await page.waitForTimeout(700);
      assert.equal(await cards.nth(1).getAttribute("aria-pressed"), "false");
    }
    const data = {
      version: 4,
      trip: {
        id: "sample",
        slug: "paris",
        date: "2026-07-14",
        party: 3,
        currency: "USD",
        room: 150,
        limit: 1800,
        name: "",
        clock: "iana",
        book: {
          aliases: ["Lina", "Noor", "Omar"],
          entries: [
            {
              label: "Dinner",
              payer: 0,
              cents: 10000,
              equal: true,
              shares: [
                [0, 3334],
                [1, 3333],
                [2, 3333],
              ],
            },
          ],
        },
        days: [
          day("paris", undefined, [
            { place: 0, start: 540, duration: 90, price: 40, fixed: true },
            { place: 1, start: 660, duration: 150, price: 25 },
            { place: 2, start: 840, duration: 60, price: 0 },
            { place: 3, start: 960, duration: 45, price: 15 },
          ]),
          day("dubai", { start: 600, duration: 420, price: 270 }),
        ],
      },
    };
    await page.goto(base + "/trips");
    const restore = async (json) => {
      await page.locator("input[type=file]").setInputFiles({
        name: "atlas.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(json)),
      });
      await page.waitForURL("**/plan/*");
    };
    await restore(data);
    const panel = page.locator(".flexPanel").first();
    const show = async (name) => {
      await panel.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    const cap = panel.locator("input");
    await click("Plan a lighter day");
    await cap.fill("80");
    assert.match(await panel.innerText(), /minimum of 90/);
    await cap.fill("200");
    assert.equal(await panel.locator(".postpone").count(), 1);
    await show(
      width === 1440
        ? "feature"
        : width === 390
          ? "feature-mobile"
          : width + "-compare",
    );
    await click("Save alternative");
    await page.reload();
    assert.equal(await cap.inputValue(), "200");
    await click("العربية");
    await click("تكلفة أقل");
    await cap.fill("270");
    assert.equal(await panel.locator(".postpone").count(), 2);
    await show(width === 390 ? "arabic" : width + "-ar");
    await click("تطبيق البديل");
    await click("استعادة الأصل");
    await click("English");
    await click("Less time");
    await cap.fill("200");
    await click("Apply alternative");
    await show(width === 1440 ? "result" : width + "-result");
    assert.equal(
      await page.locator(".timeline").first().locator(".event").count(),
      3,
    );
    await click("Summary & export");
    const file = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await file).path()));
    assert.equal(saved.version, 5);
    assert.deepEqual(saved.trip.book, data.trip.book);
    assert.deepEqual(saved.trip.days[1].transfer, data.trip.days[1].transfer);
    assert.equal(saved.trip.days[0].stops[0].start, 540);
    assert.equal(saved.trip.days[0].stops[0].fixed, true);
    assert.deepEqual(saved.trip.days[0].flex.deferred, [1]);
    await restore(saved);
    await click("Restore original");
    assert.equal(
      await page.locator(".timeline").first().locator(".event").count(),
      4,
    );
    await click("Budget");
    assert.equal(
      await page.locator(".spending strong").first().innerText(),
      "$100.00",
    );
    await page.close();
    console.log("passed", width);
  }
  console.log({ problems });
  writeFileSync(
    resolve("qa/round6/checks.json"),
    JSON.stringify(problems, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
