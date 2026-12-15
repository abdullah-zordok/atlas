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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo,.stays,.stayHead,.stayRow,.nightStrip,.stayFields,.stayPreview,.stayDefault,.stayEditor,.rangeDates,.rangeImpact,.splitRows>div,.rangeTools,.weeklyEditor,.weekGrid,.weekDays,.weekImpact,.moveReview,.moveDates,.moveChoice,.moveBlock,.moveInactive,.moveCompare,.moveTop,.reconcile,.settleGrid,.pair,.recordLog,.settleForm,.balancePreview,.settleAmount,.pairLeft,.receiptShares,.repair,.repairLine,.repairLine>*,.repairTitle,.repairConflict,.repairStats",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({
        path: resolve("qa/round14/" + name + ".png"),
      });
    };
    await page.goto(base + "/");
    await click("New trip");
    await page.locator("dialog select[name=city]").selectOption("paris");
    await page.locator("dialog [name=date]").fill("2026-12-23");
    await page.locator("dialog [name=party]").fill("3");
    await click("Create trip");
    await click("Add place");
    for (let i = 0; i < 3; i++) await click("+ Add");
    await click("View itinerary (3)");
    const day = page.locator(".timeline").first(),
      events = day.locator(".event");
    const editVisit = async (i) =>
      events.nth(i).getByRole("button", { name: "Edit", exact: true }).click();
    for (const [i, [start, duration]] of [
      ["09:00", "60"],
      ["10:10", "30"],
      ["10:50", "30"],
    ].entries()) {
      await editVisit(i);
      await day.locator(".editor [type=time]").fill(start);
      await day.locator(".editor [type=number]").fill(duration);
      await editVisit(i);
    }
    await day.locator(".transitOpen").first().click();
    await day.locator(".transitEditor input").fill("20");
    await click("Apply to trip");
    assert.equal(await day.locator(".legInfo.miss").count(), 2);
    const show = async (name, el) => {
      await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };

    const edge = process.argv.includes("edge"),
      panel = day.locator(".repair");
    const press = async (name) => {
      const b = panel.getByRole("button", { name, exact: true });
      if (width < 500) await b.tap();
      else await b.press("Enter");
    };
    const previewGap = () => press("Preview gap repair");
    const times = async () =>
      (await day.locator(".hours bdi").allTextContents()).map((s) =>
        s.slice(0, 5),
      );
    const original = ["09:00", "10:10", "10:50"],
      fixed = ["09:00", "10:20", "11:10"];
    const cost = await day.locator(".dayHead bdi").first().textContent();
    await previewGap();
    assert.deepEqual(await times(), original);
    assert.match(await panel.innerText(), /30 min/);
    const verifyPairs = async (ar) => {
      const pairs = panel.locator(".repairPair");
      assert.equal(await pairs.count(), 3);
      assert.deepEqual(
        await pairs.first().locator("bdi").allTextContents(),
        ar ? ["١١:٢٠", "١١:٤٠"] : ["11:20", "11:40"],
      );
      assert.ok(
        await pairs.evaluateAll(
          (els, rtl) =>
            els.every((el) => {
              const [before, arrow, after] = [...el.children];
              const [a, b, c] = [before, arrow, after].map(
                (e) => e.getBoundingClientRect().x,
              );
              return rtl
                ? a > b && b > c && arrow.textContent === "←"
                : a < b && b < c && arrow.textContent === "→";
            }),
          ar,
        ),
      );
    };
    await verifyPairs(false);
    assert.deepEqual(
      await panel.locator(".repairLine>bdi:nth-child(3)").allTextContents(),
      fixed,
    );
    if (!edge)
      await show(
        width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
        panel,
      );
    await click("العربية");
    await panel.getByText("تطبيق التأخير").waitFor();
    await verifyPairs(true);
    if (!edge)
      await show(
        width === 1440
          ? "ar-desktop"
          : width === 390
            ? "ar-mobile"
            : width + "-ar",
        panel,
      );
    await click("English");
    await press("Cancel");
    await previewGap();
    await panel.getByText("Apply delays").press("Escape");
    await panel.getByText("Preview gap repair").waitFor();
    await editVisit(2);
    await day.getByLabel("Fix time").check();
    await editVisit(2);
    await previewGap();
    assert.equal(await panel.getByText("Apply delays").count(), 0);
    assert.match(await panel.innerText(), /fixed/);
    assert.deepEqual(
      await panel.locator(".repairConflict bdi").allTextContents(),
      ["10:50", "11:10", "20 min"],
    );
    await click("العربية");
    assert.equal(
      await panel.locator(".repairConflict bdi").first().textContent(),
      "١٠:٥٠",
    );
    if (width === 360) await show("blocked-ar", panel);
    await click("English");
    assert.deepEqual(await times(), original);
    if (width === 360) await show(edge ? "edge" : "after", panel);
    await press("Review visit");
    assert.ok(await day.getByLabel("Fix time").isChecked());
    await day.getByLabel("Fix time").uncheck();
    await editVisit(2);
    await previewGap();
    if (width === 360) {
      const other = await context.newPage();
      await other.goto(page.url());
      const first = other.locator(".timeline").first();
      await first
        .locator(".event")
        .nth(2)
        .getByRole("button", { name: "Edit", exact: true })
        .click();
      await first.getByLabel("Fix time").check();
      await panel.getByText(/schedule changed/).waitFor();
      await other.close();
      await press("Review again");
      await press("Review visit");
      await day.getByLabel("Fix time").uncheck();
      await editVisit(2);
      await previewGap();
    }
    await press("Apply delays");
    assert.deepEqual(await times(), fixed);
    assert.equal(await day.locator(".legInfo.miss").count(), 0);
    assert.equal(await day.locator(".dayHead bdi").first().textContent(), cost);
    await page.reload();
    await press("Undo delays");
    assert.equal(await panel.getByText("Undo delays").count(), 0);
    assert.deepEqual(await times(), original);
    await previewGap();
    await press("Apply delays");
    await click("Summary & export");
    await page.goBack();
    await day.waitFor();
    assert.deepEqual(await times(), fixed);
    await click("Summary & export");
    const wait = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await wait).path()));
    assert.deepEqual(
      saved.trip.days[0].stops.map((v) => v.start),
      [540, 620, 670],
    );
    assert.equal(saved.trip.repairBack, undefined);
    await page.locator("input[type=file]").setInputFiles({
      name: "demo.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(saved)),
    });
    await page.waitForURL("**/plan/*");
    assert.deepEqual(await times(), fixed);

    await context.close();
    console.log("passed", width);
  }
  console.log(problems);
  writeFileSync(
    resolve(
      "qa/round14/" +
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
