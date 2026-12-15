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
  for (const width of process.argv.includes("edge")
    ? [360]
    : [1440, 390, 768, 360]) {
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
    await editVisit(0);
    await day.locator(".editor [type=time]").fill("02:20");
    await open();
    assert.ok(await save.isDisabled());
    assert.match(await panel.innerText(), /Missing local time/);
    await press(panel.locator(".agendaFilter"));
    assert.equal(await panel.locator(".agendaEvent").count(), 1);
    await click("العربية");
    if (width >= 500) await head.hover();
    assert.equal(
      await head.evaluate((el) => getComputedStyle(el).color),
      "rgb(255, 255, 255)",
    );
    assert.equal(
      await panel
        .locator(".agendaAllow")
        .evaluate((el) => getComputedStyle(el).display),
      "flex",
    );
    if (width === 360) await shot(edge ? "edge" : "after");
    await panel.locator("input").check();
    const partial = await file(
      width === 360 ? (edge ? "partial-edge" : "partial") : null,
    );
    assert.equal(partial.ids.length, 2);
    assert.match(partial.unfolded, /[\u0600-\u06ff]/);
    await click("English");
    await press(panel.locator(".agendaEvent button").first());
    await day.locator(".editor").waitFor();
    assert.equal(
      await day.locator(".editor [type=time]").inputValue(),
      "02:20",
    );
    await page.goBack();
    await press(head);
    assert.ok(await save.isDisabled());
    await page.reload();
    await press(head);
    assert.ok(await save.isDisabled());
    const visit = { place: 0, price: 35, start: 540, duration: 60 };
    const makeDay = (city, stops = [], transfer) => ({
      city,
      transfer,
      stops,
      label: "PRIVATE",
      transport: 0,
      extra: 0,
    });
    const sample = {
      version: 3,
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
        days: [
          makeDay("paris", [visit, { ...visit }]),
          makeDay("dubai", [{ ...visit, start: 600 }], {
            previous: true,
            start: 1380,
            duration: 360,
            price: 420,
          }),
        ],
      },
    };
    const restore = async (data) => {
      await page.locator("input[type=file]").setInputFiles({
        name: "atlas.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
      await page.waitForURL("**/plan/*");
      await open();
    };
    const privateTrip = structuredClone(sample);
    privateTrip.version = 4;
    privateTrip.trip.book = {
      aliases: ["TRAVELER", "PRIVATE"],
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
    };
    await restore(privateTrip);
    const en = await file(
      width === 360 ? (edge ? "sample-edge" : "sample") : null,
    );
    assert.equal(en.ids.length, 4);
    assert.deepEqual(await panel.locator(".agendaRepeat").allTextContents(), [
      "Repeat 1 of 2",
      "Repeat 2 of 2",
    ]);
    assert.match(en.unfolded, /SUMMARY:Eiffel Tower · Repeat 2 of 2/);
    assert.ok(
      en.unfolded.includes(
        "DTSTART:20260710T210000Z\r\nDTEND:20260711T030000Z",
      ),
    );
    assert.deepEqual((await file()).ids, en.ids);
    assert.equal(
      await panel
        .locator(".agendaDays>div")
        .first()
        .locator(".agendaEvent")
        .count(),
      3,
    );
    if (!edge)
      await shot(
        width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
      );
    await click("العربية");
    if (!edge)
      await shot(
        width === 1440
          ? "ar-desktop"
          : width === 390
            ? "ar-mobile"
            : width + "-ar",
      );
    const ar = await file(
      width === 360 ? (edge ? "arabic-edge" : "arabic") : null,
    );
    assert.match(ar.unfolded, /برج إيفل · تكرار ٢ من ٢/);
    assert.deepEqual(ar.ids, en.ids);
    await click("English");
    const first = page.waitForEvent("download");
    await click("Export JSON");
    const json = JSON.parse(readFileSync(await (await first).path()));
    assert.equal(json.trip.name, "Secret");
    assert.deepEqual(json.trip.book, privateTrip.trip.book);
    assert.equal(json.trip.days[0].stops[0].start, 540);
    if (width === 360) {
      const legacy = structuredClone(sample);
      legacy.version = 2;
      delete legacy.trip.clock;
      await restore(legacy);
      assert.ok(await save.isDisabled());
      await press(panel.locator(".agendaEvent button").first());
      await page.locator(".modeBanner button").waitFor();
      await click("Preview conversion");
      await click("Use local clocks");
      await open();
      assert.ok(await save.isEnabled());
      const fold = structuredClone(sample);
      fold.trip.date = "2026-10-25";
      fold.trip.days[1].transfer.start = 90 + 60;
      await restore(fold);
      assert.match(await panel.innerText(), /Repeated local time/);
      await press(panel.locator(".agendaEvent button").first());
      await page.locator(".ticket .fold").waitFor();
      await click("Summary & export");
      const empty = structuredClone(sample);
      empty.trip.days = [makeDay("paris")];
      await restore(empty);
      assert.ok(await save.isDisabled());
    }

    await context.close();
    console.log("passed", width);
  }
  console.log(problems);
  writeFileSync(
    resolve(
      "qa/round15/" +
        (process.argv.includes("edge") ? "edge" : "checks") +
        ".json",
    ),
    JSON.stringify(problems),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
