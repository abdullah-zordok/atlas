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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo,.stays,.stayHead,.stayRow,.nightStrip,.stayFields,.stayPreview,.stayDefault,.stayEditor,.rangeDates,.rangeImpact,.splitRows>div,.rangeTools,.weeklyEditor,.weekGrid,.weekDays,.weekImpact",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({
        path: resolve("qa/round10/" + name + ".png"),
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
    assert.equal(await f.locator(".weekDays [aria-pressed=true]").count(), 0);
    await f.locator("[name=last]").selectOption("2026-12-23");
    await wd(5).click();
    assert.equal(await f.getByRole("alert").count(), 1);
    await f.locator("[name=last]").selectOption("2027-01-02");
    await wd(6).click();
    await rooms.fill("51");
    assert.equal(await f.getByRole("alert").count(), 1);
    await rooms.fill("50");
    await rate.fill("99999999");
    await click("العربية");
    if (edge) await show("edge");
    else if (width === 360) await show("after");
    if (!edge) {
      const issues = await f.evaluate((el) =>
        [
          ...el.querySelectorAll(
            ".weekDays button,.weekGrid bdi,.nightRead bdi,.weekImpact bdi",
          ),
        ]
          .filter((v) => {
            if (!v.offsetWidth) return false;
            const r = document.createRange();
            r.selectNodeContents(v);
            return (
              new Set([...r.getClientRects()].map((x) => Math.round(x.y)))
                .size > 1 || v.scrollWidth > v.clientWidth + 2
            );
          })
          .map((v) => v.textContent),
      );
      problems.push(...issues.map((v) => width + " text wrapping " + v));
      const night = f.locator(".weekGrid .manual");
      await night.click();
      assert.match(await f.locator(".nightRead").innerText(), /يدوي/);
      await f.locator(".weekGrid .recurs").first().press("Enter");
      assert.match(await f.locator(".nightRead").innerText(), /أسبوعي/);
    }
    await click("إلغاء");
    await click("English");
    assert.equal(await amount(), "$3,710");
    await open();
    await f.locator("[name=first]").selectOption("2026-12-25");
    await f.locator("[name=last]").selectOption("2027-01-02");
    await wd(5).click();
    await wd(6).click();
    await rate.fill("220");
    assert.equal(await f.locator(".recurs").count(), 3);
    if (!edge) {
      await wd(6).hover();
      await f.locator(".weekDays").evaluate(async (el) => {
        await new Promise((done) => requestAnimationFrame(done));
        await Promise.all(
          el
            .getAnimations({ subtree: true })
            .map((a) => a.finished.catch(() => {})),
        );
      });
      const color = (d) =>
        wd(d).evaluate((b) => getComputedStyle(b).backgroundColor);
      assert.equal(await color(6), await color(5));
      assert.notEqual(await color(6), await color(2));
    }
    assert.equal(await f.locator(".manual").count(), 1);
    if (!edge)
      await show(
        width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
      );
    await click("العربية");
    if (!edge)
      await show(
        width === 1440
          ? "ar-desktop"
          : width === 390
            ? "ar-mobile"
            : width + "-ar",
      );
    await click("اعتماد السعر الأسبوعي");
    await click("English");
    await page.reload();
    assert.equal(await amount(), "$3,470");
    await open();
    assert.ok(await f.locator("button.primary").isDisabled());
    await f.getByRole("checkbox").check();
    await click("Remove rule");
    assert.equal(await amount(), "$3,710");
    await click("Undo lodging");
    assert.equal(await amount(), "$3,470");
    await page.goBack();
    await click("Budget");
    assert.equal(await amount(), "$3,470");
    const file = page.waitForEvent("download");
    await click("Nights CSV");
    const csv = readFileSync(await (await file).path(), "utf8");
    const lines = csv.split("\r\n").slice(1);
    assert.equal(lines.filter((v) => v.endsWith("Weekly")).length, 3);
    assert.equal(
      lines.reduce((s, v) => s + Number(v.split(",")[4]), 0),
      3470,
    );
    await click("Summary & export");
    assert.equal(await amount(), "$3,470");
    if (!edge && width === 1440) {
      writeFileSync(resolve("qa/round10/nights.csv"), csv);
      await page.pdf({
        path: resolve("qa/round10/weekly.pdf"),
        format: "A4",
        printBackground: true,
      });
    }
    const wait = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await wait).path()));
    assert.equal(saved.version, 10);
    await page.locator("input[type=file]").setInputFiles({
      name: "week.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(saved)),
    });
    await page.waitForURL("**/plan/*");
    await click("Show Rome");
    page.once("dialog", (d) => d.accept());
    await click("Move city earlier");
    await click("Budget");
    assert.equal(await amount(), "$3,470");
    await click("Set night range");
    await manual.locator("[name=city]").selectOption("paris");
    await manual.locator("[name=first]").selectOption("2026-12-25");
    await manual.getByRole("checkbox").check();
    await click("Remove range");
    assert.equal(await amount(), "$3,580");
    await click("Undo lodging");
    assert.equal(await amount(), "$3,470");
    await page.close();
    console.log("passed", width);
  }
  console.log(problems);
  writeFileSync(
    resolve(
      "qa/round10/" +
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
