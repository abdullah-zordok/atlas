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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo,.stays,.stayHead,.stayRow,.nightStrip,.stayFields,.stayPreview,.stayDefault,.stayEditor,.rangeDates,.rangeImpact,.splitRows>div,.rangeTools",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({
        path: resolve("qa/round9-plus/" + name + ".png"),
      });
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

    data.version = 8;
    data.trip.date = "2026-12-30";
    data.trip.stay = {
      rooms: 1,
      cities: [{ slug: "rome", rate: 150, rooms: 1 }],
    };
    data.trip.days = [
      day("paris", undefined, [
        { place: 0, start: 540, duration: 90, price: 40, fixed: true },
      ]),
      day("paris"),
      day("paris"),
      day("paris"),
      day("rome", { start: 480, duration: 120, price: 90 }),
      day("rome"),
      day("cairo", { start: 540, duration: 180, price: 140 }),
    ];
    await restore(data);
    await click("Budget");
    const box = page.locator(".stays"),
      form = box.locator(".rangeEditor");
    const amount = () => box.locator(".stayHead>div>bdi").innerText();
    const show = async (name, el = box) => {
      await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    const open = async () => {
      let button = box.locator(".rangeTools button").first();
      if (width < 500) await button.tap();
      else await button.press("Enter");
    };
    const rate = form.locator("[name=rate]"),
      rooms = form.locator("[name=rooms]");
    assert.equal(await amount(), "$900");
    await open();
    await form.locator("[name=city]").selectOption("rome");
    assert.equal(await form.locator("[name=first] option").count(), 2);
    await rate.press("Escape");
    await open();
    await form.locator("[name=first]").selectOption("2026-12-31");
    await form.locator("[name=last]").selectOption("2027-01-01");
    await rooms.fill("0");
    assert.equal(await form.getByRole("alert").count(), 1);
    await rooms.fill("2");
    await rate.fill("250");
    assert.match(await form.innerText(), /Over by/);
    await form.locator(".rangeLimit button").click();
    assert.equal(await rate.inputValue(), "212");
    await rate.fill("210");
    assert.equal(await amount(), "$900");
    assert.match(await form.innerText(), /1,790/);
    await show(
      width === 1440
        ? "feature"
        : width === 390
          ? "feature-mobile"
          : width + "-edit",
      form,
    );
    await click("Apply range");
    assert.equal(await amount(), "$1,440");
    await page.reload();
    assert.equal(await amount(), "$1,440");
    assert.equal(await box.locator(".splitRows>div").count(), 3);
    await show(
      width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
    );
    const csv = async () => {
      const wait = page.waitForEvent("download");
      await box.locator(".rangeTools button").last().click();
      const lines = readFileSync(await (await wait).path(), "utf8").split(
        "\r\n",
      );
      assert.equal(lines.length, 7);
      assert.match(lines[2], /2026-12-31,.*,2,210,420,USD/);
      assert.equal(
        lines.slice(1).reduce((s, v) => s + Number(v.split(",")[4]), 0),
        1440,
      );
      return lines[0];
    };
    assert.match(await csv(), /Night/);
    await click("العربية");
    await show(
      width === 1440
        ? "ar-desktop"
        : width === 390
          ? "ar-mobile"
          : width + "-ar",
    );
    assert.match(await csv(), /الليلة/);
    await box.locator(".splitSpecial button").click();
    await form.getByRole("checkbox").check();
    await show(width === 390 ? "arabic" : width + "-ar-remove", form);
    await click("إزالة الفترة");
    assert.equal(await box.locator(".splitSpecial").count(), 0);
    await click("تراجع عن الإقامة");
    await click("English");
    await box.locator(".splitSpecial button").click();
    await form.locator("[name=first]").selectOption("2027-01-01");
    await form.locator("[name=last]").selectOption("2027-01-02");
    await rate.fill("100");
    await rooms.fill("1");
    await click("Apply range");
    assert.equal(await amount(), "$1,070");
    await click("Undo lodging");
    assert.equal(await amount(), "$1,440");
    await click("Summary & export");
    assert.equal(await box.locator(".splitSpecial").count(), 1);
    await show(width === 1440 ? "result" : width + "-summary");
    if (width === 1440)
      await page.pdf({
        path: resolve("qa/round9-plus/ranges.pdf"),
        format: "A4",
        printBackground: true,
      });
    const wait = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await wait).path()));
    assert.equal(saved.version, 9);
    assert.deepEqual(saved.trip.book, data.trip.book);
    assert.deepEqual(
      saved.trip.days,
      JSON.parse(JSON.stringify(data.trip.days)),
    );
    await restore(saved);
    await click("Budget");
    assert.equal(await amount(), "$1,440");
    await page.locator("button.back").click();
    await click("Show Rome");
    page.once("dialog", (d) => d.accept());
    await click("Move city earlier");
    await click("Budget");
    assert.equal(await amount(), "$1,170");
    await box.locator(".paused summary").click();
    await click("Clear inactive nights");
    assert.equal(await box.locator(".paused").count(), 0);
    await click("Undo lodging");
    assert.equal(await box.locator(".paused").count(), 1);
    await page.close();
    console.log("passed", width);
  }
  console.log({ problems });
  writeFileSync(
    resolve("qa/round9-plus/checks.json"),
    JSON.stringify(problems),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
