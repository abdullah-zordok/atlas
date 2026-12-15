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
  for (const width of process.argv.includes("edge") ? [360] : [768]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 1440 ? 900 : 844 },
      hasTouch: width < 500,
      reducedMotion: width === 360 ? "reduce" : "no-preference",
    });
    const page = await context.newPage();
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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo,.stays,.stayHead,.stayRow,.nightStrip,.stayFields,.stayPreview,.stayDefault,.stayEditor,.rangeDates,.rangeImpact,.splitRows>div,.rangeTools,.weeklyEditor,.weekGrid,.weekDays,.weekImpact,.moveReview,.moveDates,.moveChoice,.moveBlock,.moveInactive,.moveCompare,.moveTop,.reconcile,.settleGrid,.pair,.recordLog,.settleForm,.balancePreview,.settleAmount,.pairLeft,.receiptShares,.agenda,.agendaHead,.agendaDays,.agendaEvent,.agendaAllow",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({
        path: resolve("qa/round15/" + name + ".png"),
      });
    };
    await page.goto(base + "/");
    await click("New trip");
    await page.locator("dialog select[name=city]").selectOption("paris");
    await page.locator("dialog [name=date]").fill("2026-03-29");
    await page.locator("dialog [name=party]").fill("3");
    await click("Create trip");
    await click("Add place");
    for (let i = 0; i < 3; i++) await click("+ Add");
    await click("View itinerary (3)");
    const day = page.locator(".timeline").first(),
      events = day.locator(".event");
    const editVisit = async (i) =>
      events.nth(i).getByRole("button", { name: "Edit", exact: true }).click();

    const edge = process.argv.includes("edge");
    const panel = page.locator(".agenda"),
      head = panel.locator(".agendaHead"),
      save = panel.locator(".agendaSave");
    const press = async (b) => (width < 500 ? b.tap() : b.press("Enter"));
    const open = async () => {
      await click("Summary & export");
      await press(head);
    };
    const shot = async (name) => {
      await panel.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    const file = async (name) => {
      const d = page.waitForEvent("download");
      await press(save);
      const download = await d;
      assert.equal(download.suggestedFilename(), "atlas.ics");
      const raw = readFileSync(await download.path());
      const s = new TextDecoder("utf-8", { fatal: true }).decode(raw);
      assert.ok(s.endsWith("END:VCALENDAR\r\n"));
      assert.ok(!s.replace(/\r\n/g, "").match(/[\r\n]/));
      assert.ok(s.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
      if (name) writeFileSync(resolve("qa/round15/" + name + ".ics"), raw);
      const unfolded = s.replace(/\r\n /g, "");
      const ids = unfolded.match(/^UID:.+$/gm);
      assert.ok(ids && new Set(ids).size === ids.length);
      assert.equal(ids.length, unfolded.match(/BEGIN:VEVENT/g).length);
      assert.equal(
        ids.length,
        unfolded.match(/^DTSTART:\d{8}T\d{6}Z$/gm).length,
      );
      assert.equal(ids.length, unfolded.match(/^DTEND:\d{8}T\d{6}Z$/gm).length);
      assert.doesNotMatch(unfolded, /PRIVATE|Secret|EXPENSE|TRAVELER/);
      return { ids, unfolded };
    };
    await click("Summary & export");
    const data = {
      version: 4,
      trip: {
        id: "sample",
        name: "Secret",
        party: 2,
        slug: "paris",
        date: "2026-07-10",
        clock: "iana",
        room: 90,
        limit: 1000,
        currency: "USD",
        days: [{ stops: [], transport: 0, extra: 0, label: "" }],
        book: {
          aliases: ["Ana", "Tim"],
          entries: [
            {
              label: "EXPENSE",
              cents: 10000,
              shares: [
                [0, 5000],
                [1, 5000],
              ],
              equal: true,
              payer: 0,
            },
          ],
        },
      },
    };
    await page
      .locator("input[type=file]")
      .setInputFiles({
        name: "test.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
    await page.waitForURL("**/plan/*");
    await click("Budget");
    await page.locator(".settle article button").first().click();
    await page.locator(".settleForm").getByRole("textbox").fill("10.01");
    const retained = await page.evaluate(async () => {
      const target = document.querySelectorAll(".accountLine button")[1];
      document.querySelector(".settleForm").requestSubmit();
      target.focus();
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
      return document.activeElement === target;
    });
    console.log("statement focus retained", retained);
    assert.equal(retained, true);
    await page.keyboard.press("Enter");
    await page.locator("dialog.statement").waitFor();
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
