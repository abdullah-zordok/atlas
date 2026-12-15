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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo,.stays,.stayHead,.stayRow,.nightStrip,.stayFields,.stayPreview,.stayDefault,.stayEditor,.rangeDates,.rangeImpact,.splitRows>div,.rangeTools,.weeklyEditor,.weekGrid,.weekDays,.weekImpact,.moveReview,.moveDates,.moveChoice,.moveBlock,.moveInactive,.moveCompare,.moveTop",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({
        path: resolve("qa/round11/" + name + ".png"),
      });
    };
    await page.goto(base + "/");
    await click("New trip");
    await page.locator("dialog select[name=city]").selectOption("paris");
    await page.locator("dialog [name=date]").fill("2026-12-23");
    await page.locator("dialog [name=days]").fill("12");
    await click("Create trip");
    await click("Add city");
    await page.locator("[name=destination]").selectOption("rome");
    await page.locator("[name=stay]").fill("2");
    await click("Add to route");
    await click("Budget");

    const edge = process.argv.includes("edge"),
      box = page.locator(".stays"),
      f = box.locator(".weeklyEditor");
    const show = async (name, el = f) => {
      await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    const amount = () => box.locator(".stayHead>div>bdi").innerText();
    const open = async () => {
      const b = box.locator(".weeklyOpen");
      if (width < 500) await b.tap();
      else await b.press("Enter");
    };
    const wd = (d) => f.locator("[data-day='" + d + "']"),
      rate = f.locator("[name=rate]"),
      rooms = f.locator("[name=rooms]");
    assert.equal(await amount(), "$3,900");
    await click("Set night range");
    const manual = box.locator(".rangeEditor");
    await manual.locator("[name=first]").selectOption("2026-12-25");
    assert.match(
      await manual.locator("[name=first] option:checked").innerText(),
      /Fri/,
    );
    await manual.locator("[name=rate]").fill("110");
    await click("Apply range");
    assert.equal(await amount(), "$3,710");

    await open();
    await wd(5).click();
    await wd(6).click();
    await rate.fill("220");
    await click("Apply weekly rate");
    assert.equal(await amount(), "$3,470");
    const panel = page.locator(".moveReview"),
      date = panel.locator("input[type=date]"),
      settings = page.locator(".settings summary");
    const check = async () => {
      assert.equal(
        await panel.locator("[data-mode=keep] .moveSum").innerText(),
        "$3,900",
      );
      assert.equal(
        await panel.locator("[data-mode=shift] .moveSum").innerText(),
        "$3,390",
      );
    };
    const begin = async () => {
      await page.locator("button.back").click();
      await settings.click();
    };
    await begin();
    await date.fill("2027-01-05");
    await check();
    const top = () =>
      panel
        .locator(".moveChoice button")
        .evaluateAll((bs) => bs.map((b) => b.offsetTop));
    const buttonsBefore = await top();
    await panel.locator(".moveInactive summary").click();
    assert.deepEqual(await top(), buttonsBefore);
    assert.equal(await panel.locator(".moveInactive p").count(), 2);
    await panel.locator(".moveCompare summary").click();
    assert.equal(await panel.locator(".moveCompare>div").count(), 14);
    await panel.locator(".moveCompare summary").click();
    await click("العربية");
    if (edge || width === 360) await show(edge ? "edge" : "after", panel);
    await click("إلغاء");
    assert.equal(await date.inputValue(), "2026-12-23");
    await click("English");
    await click("Later week");
    assert.equal(await date.inputValue(), "2026-12-30");
    assert.equal(
      await panel.locator("[data-mode=shift] .moveSum").innerText(),
      "$3,470",
    );
    await date.press("Escape");
    await date.fill("2028-02-29");
    await page.reload();
    await settings.click();
    assert.equal(await date.inputValue(), "2026-12-23");
    await date.fill("2027-01-05");
    await click("Apply fixed dates");
    await page.reload();
    await settings.click();
    assert.equal(await date.inputValue(), "2027-01-05");
    await click("Undo date change");
    assert.equal(await date.inputValue(), "2026-12-23");
    await date.fill("2027-01-05");
    await check();
    if (!edge)
      await show(
        width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
        panel,
      );
    await click("العربية");
    if (!edge)
      await show(
        width === 1440
          ? "ar-desktop"
          : width === 390
            ? "ar-mobile"
            : width + "-ar",
        panel,
      );
    const shift = panel.locator("[data-mode=shift] button");
    if (width < 500) await shift.tap();
    else await shift.press("Enter");
    await click("English");
    await click("Budget");
    assert.equal(await amount(), "$3,390");
    await page.goBack();
    await settings.click();
    assert.equal(await date.inputValue(), "2027-01-05");
    await click("Budget");
    const file = page.waitForEvent("download");
    await click("Nights CSV");
    const csv = readFileSync(await (await file).path(), "utf8");
    const lines = csv.split("\r\n").slice(1);
    assert.equal(lines.filter((v) => v.endsWith("Weekly")).length, 4);
    assert.equal(
      lines.reduce((s, v) => s + Number(v.split(",")[4]), 0),
      3390,
    );
    await click("Summary & export");
    assert.equal(await amount(), "$3,390");
    if (!edge && width === 1440) {
      writeFileSync(resolve("qa/round11/nights.csv"), csv);
      await page.pdf({
        path: resolve("qa/round11/move.pdf"),
        format: "A4",
        printBackground: true,
      });
    }
    const wait = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await wait).path()));
    assert.equal(saved.trip.date, "2027-01-05");
    assert.equal(saved.trip.moveBack, undefined);
    assert.equal(saved.trip.stay.periods[0].date, "2027-01-07");
    await page.locator("input[type=file]").setInputFiles({
      name: "date.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(saved)),
    });
    await page.waitForURL("**/plan/*");
    await click("Budget");
    assert.equal(await amount(), "$3,390");
    if (width === 360 && !edge) {
      const other = structuredClone(saved);
      other.trip.stay.periods.push({
        slug: "paris",
        date: "2027-01-20",
        rate: 75,
        rooms: 1,
      });
      await click("Summary & export");
      await page
        .locator("input[type=file]")
        .setInputFiles({
          name: "collision.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(other)),
        });
      await page.waitForURL("**/plan/*");
      await settings.click();
      await date.fill("2027-01-18");
      assert.equal(await panel.locator(".moveBlock").count(), 1);
      assert.equal(await panel.locator("[data-mode=shift] button").count(), 0);
      await show("collision", panel);
      await click("Cancel");
      assert.equal(await date.inputValue(), "2027-01-05");
    }
    await page.close();
    console.log("passed", width);
  }
  console.log(problems);
  writeFileSync(
    resolve(
      "qa/round11/" +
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
