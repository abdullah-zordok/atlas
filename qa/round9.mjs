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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo,.stays,.stayHead,.stayRow,.nightStrip,.stayFields,.stayPreview,.stayDefault,.stayEditor",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({ path: resolve("qa/round9/" + name + ".png") });
    };
    const day = (city, transfer, stops = []) => ({
      city,
      transfer,
      stops,
      extra: 0,
      label: "",
      transport: 0,
    });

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

    data.version = 7;
    data.trip.date = "2026-12-30";
    data.trip.transit = { mode: "fixed", value: 20 };
    data.trip.days = [
      day("paris", undefined, [
        { place: 0, start: 540, duration: 90, price: 40, fixed: true },
      ]),
      day("paris"),
      day("rome", { start: 480, duration: 120, price: 90 }),
      day("rome"),
      day("cairo", { start: 540, duration: 180, price: 140 }),
      day("cairo"),
    ];
    const box = page.locator(".stays");
    const show = async (name, el = box) => {
      await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    const amount = () => box.locator(".stayHead>div>bdi").innerText();
    const planned = () => page.locator(".bar strong").innerText();
    const price = box.locator("input[name=rate]");
    const rooms = box.locator("input[name=rooms]");
    const change = async (name, rate, count) => {
      const btn = box.getByRole("button", { name: "Edit lodging for " + name });
      if (width < 500) await btn.tap();
      else await btn.press("Enter");
      await price.fill(String(rate));
      await rooms.fill(String(count));
    };
    const one = structuredClone(data);
    one.version = 1;
    one.trip.days = one.trip.days.slice(0, 1);
    delete one.trip.book;
    delete one.trip.transit;
    await restore(one);
    await click("Budget");
    assert.equal(await amount(), "$0");
    assert.match(await box.innerText(), /One day only/);
    await show(width + "-single");
    await page.goto(base + "/trips");
    await restore(data);
    await click("Budget");
    assert.equal(await amount(), "$750");
    assert.equal(await planned(), "$1,100");
    if (width < 500) {
      await click("Show dates");
      await click("Hide dates");
      await click("Show dates");
    }
    assert.equal(await box.locator(".nightStrip li").count(), 5);
    assert.deepEqual(
      await box
        .locator("time")
        .evaluateAll((els) => els.map((el) => el.dateTime)),
      ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"],
    );
    await change("Rome", 125, 2);
    await rooms.press("Escape");
    await page.waitForTimeout(60);
    assert.equal(await box.locator("form").count(), 0);
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.getAttribute("aria-label"),
      ),
      "Edit lodging for Rome",
    );
    assert.equal(await planned(), "$1,100");
    await change("Rome", 95, 0);
    assert.equal(await box.getByRole("alert").count(), 1);
    await rooms.fill("2");
    assert.equal(await planned(), "$1,100");
    assert.match(await box.locator(".stayPreview").innerText(), /1,180/);
    await show(
      width === 1440
        ? "feature"
        : width === 390
          ? "feature-mobile"
          : width + "-edit",
      box.locator(".stayEditor"),
    );
    await click("Apply lodging");
    assert.equal(await amount(), "$830");
    await page.reload();
    assert.equal(await planned(), "$1,180");
    await click("Undo lodging");
    assert.equal(await amount(), "$750");
    await click("Edit default");
    await price.fill("100");
    await rooms.fill("2");
    await click("Apply lodging");
    assert.equal(await amount(), "$1,000");
    await click("Undo lodging");
    await change("Rome", 95, 2);
    await click("Apply lodging");
    await change("Paris", 175, 2);
    await click("Apply lodging");
    assert.equal(await amount(), "$1,230");
    assert.equal(await planned(), "$1,580");
    await click("Edit lodging for Rome");
    await box.getByRole("checkbox").check();
    await click("Apply lodging");
    assert.equal(await amount(), "$1,150");
    await click("Undo lodging");
    assert.equal(await amount(), "$1,230");
    if (width < 500) await click("Show dates");
    await show(
      width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
    );
    await click("العربية");
    await show(
      width === 1440
        ? "ar-desktop"
        : width === 390
          ? "ar-mobile"
          : width + "-ar",
    );
    await click("English");
    await page.getByRole("spinbutton", { name: "Travelers" }).fill("4");
    assert.equal(await amount(), "$1,230");
    assert.equal(await planned(), "$1,620");
    assert.equal(
      await page.locator(".spending strong").first().innerText(),
      "$100.00",
    );
    await page.getByRole("spinbutton", { name: "Travelers" }).fill("3");
    await show(width + "-final-budget");
    await click("العربية");
    await click("تعديل إقامة روما");
    await price.fill("125");
    await show(
      width === 390 ? "arabic" : width + "-edit-ar",
      box.locator(".stayEditor"),
    );
    await click("اعتماد الإقامة");
    await click("تراجع عن الإقامة");
    await click("English");
    await click("Summary & export");
    assert.equal(await amount(), "$1,230");
    assert.equal(await box.count(), 1);
    assert.equal(await page.locator(".stayRow").count(), 3);
    await show(width + "-summary");
    if (width === 1440)
      await page.pdf({
        path: resolve("qa/round9/stays.pdf"),
        format: "A4",
        printBackground: true,
      });
    const file = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await file).path()));
    assert.equal(saved.version, 8);
    assert.deepEqual(saved.trip.book, data.trip.book);
    assert.deepEqual(
      saved.trip.days,
      JSON.parse(JSON.stringify(data.trip.days)),
    );
    assert.deepEqual(saved.trip.transit, data.trip.transit);
    await restore(saved);
    assert.equal(await planned(), "$1,580");
    await click("Show Rome");
    page.once("dialog", (d) => d.accept());
    await click("Move city earlier");
    await click("Budget");
    assert.equal(await amount(), "$1,230");
    assert.equal(
      await box.locator(".stayRow").first().locator(".stayAmount").innerText(),
      "$380",
    );
    await show(width === 1440 ? "result" : width + "-result");
    await page.locator("button.back").click();
    await click("Show Rome");
    await click("Remove day");
    await click("Budget");
    assert.equal(await amount(), "$1,040");
    await page.locator("button.back").click();
    await click("Show Rome");
    page.once("dialog", (d) => d.accept());
    await click("Remove city");
    await click("Budget");
    assert.equal(await amount(), "$850");
    assert.equal(await box.locator(".stayRow").count(), 2);
    await page.close();
    console.log("passed", width);
  }
  console.log({ problems });
  writeFileSync(
    resolve("qa/round9/checks.json"),
    JSON.stringify(problems, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
