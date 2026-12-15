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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({ path: resolve("qa/round7/" + name + ".png") });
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

    data.version = 5;
    const d = data.trip.days[0];
    d.flex = {
      mode: "cost",
      limit: 270,
      source: d.stops,
      deferred: [1, 3],
      applied: true,
    };
    d.stops = [d.stops[0], d.stops[2]];
    await restore(data);
    const queue = page.locator(".queue").first();
    const show = async (name, el = queue) => {
      await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    await click("Find a time");
    assert.match(await queue.innerText(), /No other day/);
    await show(width + "-no-day");
    await page.goto(base + "/trips");
    data.trip.days.splice(
      1,
      0,
      day("paris", undefined, [
        { place: 0, start: 540, duration: 90, fixed: true, price: 40 },
        { place: 2, start: 930, duration: 60, price: 0 },
      ]),
    );
    Object.assign(data.trip.days[2].transfer, { start: 1200, previous: true });
    await restore(data);
    const start = queue.locator("input[type=time]");
    const trigger = queue.getByRole("button", { name: "Find a time" }).first();
    if (width < 500) await trigger.tap();
    else await trigger.press("Enter");
    await show(
      width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
    );
    await start.fill("09:00");
    assert.match(await queue.innerText(), /overlaps/);
    await start.fill("19:00");
    assert.match(await queue.innerText(), /departure window/);
    await start.fill("12:00");
    assert.equal(await queue.locator(".qDiff").count(), 3);
    await show(
      width === 1440
        ? "feature"
        : width === 390
          ? "feature-mobile"
          : width + "-custom",
    );
    await click("العربية");
    await show(width === 390 ? "arabic" : width + "-ar");
    await click("تأكيد الموعد");
    await click("تراجع عن الجدولة");
    await click("اختر موعدًا");
    await queue.locator(".qChoices button").last().click();
    await click("تأكيد الموعد");
    await click("English");
    await page.reload();
    assert.equal(await queue.locator(".scheduled").count(), 1);
    await click("Find a time");
    await click("Confirm time");
    assert.equal(await queue.locator(".scheduled").count(), 2);
    await show(width === 1440 ? "result" : width + "-result");
    await click("Summary & export");
    assert.equal(await queue.locator(".scheduled").count(), 2);
    await click("Undo scheduling");
    await click("Find a time");
    await click("Confirm time");
    const file = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await file).path()));
    assert.equal(saved.version, 6);
    assert.deepEqual(saved.trip.book, data.trip.book);
    assert.equal(saved.trip.days[1].stops.filter((o) => o.slot).length, 2);
    assert.deepEqual(saved.trip.days[2].transfer, data.trip.days[2].transfer);
    if (width === 1440)
      await page.pdf({
        path: resolve("qa/round7/summary.pdf"),
        format: "A4",
        printBackground: true,
      });
    await restore(saved);
    const planned = await page.locator(".bar strong").innerText();
    await click("Restore original");
    assert.equal(await page.locator(".bar strong").innerText(), planned);
    assert.equal(await page.locator(".timeline .event").count(), 6);
    await click("Apply alternative");
    assert.equal(await page.locator(".timeline .event").count(), 4);
    await click("Find a time");
    await click("Confirm time");
    await show(width + "-updated");
    await page.goto(base + "/trips");
    const changed = structuredClone(saved);
    changed.trip.days[1].stops.find((o) => o.slot).fixed = true;
    await restore(changed);
    assert.match(await queue.innerText(), /Protected/);
    assert.equal(
      await page
        .getByRole("button", { name: "Restore original", exact: true })
        .count(),
      0,
    );
    await show(width + "-protected");
    await page.goto(base + "/trips");
    const other = structuredClone(data);
    other.trip.days.splice(
      2,
      0,
      day("paris", undefined, [
        { place: 3, start: 0, duration: 1440, price: 0, fixed: true },
      ]),
    );
    await restore(other);
    await click("Find a time");
    await queue.locator("select").selectOption("2");
    assert.match(await queue.innerText(), /No continuous time/);
    await show(width + "-packed");
    await queue.locator("select").selectOption("1");
    assert.equal(await queue.locator(".qCompare").count(), 1);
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
    resolve("qa/round7/checks.json"),
    JSON.stringify(problems, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
