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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({ path: resolve("qa/round8/" + name + ".png") });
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

    data.version = 6;
    data.trip.days.splice(
      1,
      0,
      day("paris", undefined, [
        { place: 0, start: 540, duration: 90, price: 40, fixed: true },
        { place: 2, start: 930, duration: 60, price: 0 },
        { place: 3, start: 1005, duration: 45, price: 15 },
      ]),
    );
    Object.assign(data.trip.days[2].transfer, { start: 1200, previous: true });
    await restore(data);
    const day2 = page.locator(".timeline").nth(1);
    const control = day2.locator(".transitOpen").first();
    const open = async () => {
      if (width < 500) await control.tap();
      else await control.press("Enter");
    };
    const editor = day2.locator(".transitEditor");
    const show = async (name, el = editor) => {
      await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    assert.match(await control.innerText(), /Off/);
    await open();
    await click("By speed");
    await editor.locator("input").fill("0");
    assert.ok(await editor.locator("[role=alert]").isVisible());
    await editor.locator("input").fill("5");
    await editor.locator(".segmentList button").nth(1).click();
    assert.equal(await editor.locator(".focusedPath").count(), 1);
    await show(
      width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
    );
    await click("العربية");
    await show(width === 390 ? "arabic" : width + "-ar");
    await click("تطبيق على الرحلة");
    await day2.locator(".legInfo").last().click();
    assert.equal(await day2.locator(".routePanel .focusedPath").count(), 1);
    await show(width + "-day-ar", day2.locator(".dayBody"));
    await click("English");
    await day2.getByRole("button", { name: "Undo setting" }).click();
    assert.match(await control.innerText(), /Off/);
    await open();
    await editor.locator("input").fill("20");
    await click("Apply to trip");
    await page.reload();
    assert.match(await control.innerText(), /20 min/);
    const queue = page.locator(".queue").first();
    await click("Find a time");
    const start = queue.locator("input[type=time]");
    await start.fill("10:30");
    assert.equal(await queue.locator(".neighborList .miss").count(), 1);
    assert.equal(await queue.locator(".qCompare").count(), 0);
    await show(
      width === 1440
        ? "feature"
        : width === 390
          ? "feature-mobile"
          : width + "-first",
      queue.locator(".chooser"),
    );
    await start.fill("13:00");
    assert.match(
      await queue.locator(".neighborList .miss").innerText(),
      /Notre-Dame/,
    );
    await click("العربية");
    await show(width + "-next-ar", queue.locator(".chooser"));
    await start.fill("11:30");
    await show(width + "-ready-ar", queue.locator(".chooser"));
    await click("تأكيد الموعد");
    await click("English");
    await day2.locator(".legInfo").first().click();
    await show(
      width === 1440 ? "result" : width + "-result",
      day2.locator(".dayBody"),
    );
    await click("Summary & export");
    const download = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await download).path()));
    assert.equal(saved.version, 7);
    assert.deepEqual(saved.trip.transit, { mode: "fixed", value: 20 });
    assert.deepEqual(saved.trip.book, data.trip.book);
    assert.deepEqual(saved.trip.days[2].transfer, data.trip.days[2].transfer);
    assert.equal(saved.trip.days[1].stops[0].start, 540);
    assert.equal(saved.trip.days[1].stops[1].start, 690);
    await restore(saved);
    await click("Undo scheduling");
    assert.equal(await day2.locator(".event").count(), 3);
    await click("Find a time");
    await queue.locator(".transitOpen").click();
    await queue.getByRole("button", { name: "Off", exact: true }).click();
    await queue.getByRole("button", { name: "Apply to trip" }).click();
    await start.fill("10:31");
    assert.equal(await queue.locator(".qCompare").count(), 1);
    await queue.getByRole("button", { name: "Undo setting" }).click();
    assert.equal(await queue.locator(".qCompare").count(), 0);
    const titles = () => day2.locator(".eventInfo b").allInnerTexts();
    const original = await titles();
    const segments = () => day2.locator(".legInfo").allInnerTexts();
    const first = await segments();
    await day2.locator(".quick button").nth(1).click();
    await day2.getByRole("button", { name: "Down", exact: true }).click();
    assert.equal((await titles())[0], original[0]);
    assert.equal((await titles())[1], original[2]);
    assert.notDeepEqual(await segments(), first);
    await day2
      .getByRole("button", { name: "Undo change", exact: true })
      .click();
    assert.deepEqual(await titles(), original);
    assert.deepEqual(await segments(), first);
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
    resolve("qa/round8/checks.json"),
    JSON.stringify(problems, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
