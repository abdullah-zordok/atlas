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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo,.stays,.stayHead,.stayRow,.nightStrip,.stayFields,.stayPreview,.stayDefault,.stayEditor,.rangeDates,.rangeImpact,.splitRows>div,.rangeTools,.weeklyEditor,.weekGrid,.weekDays,.weekImpact,.moveReview,.moveDates,.moveChoice,.moveBlock,.moveInactive,.moveCompare,.moveTop,.reconcile,.settleGrid,.pair,.recordLog,.settleForm,.balancePreview,.settleAmount,.pairLeft,.receiptShares",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({
        path: resolve("qa/round12/" + name + ".png"),
      });
    };
    await page.goto(base + "/");
    await click("New trip");
    await page.locator("dialog select[name=city]").selectOption("paris");
    await page.locator("dialog [name=date]").fill("2026-12-23");
    await page.locator("dialog [name=party]").fill("3");
    await click("Create trip");
    await click("Budget");
    const box = page.locator(".ledger"),
      form = box.locator(".expenseForm"),
      fields = form.locator("input:not([type=checkbox])");
    const show = async (name, el = box) => {
      await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    await click("Names");
    for (const [i, name] of ["Lina", "Omar", "Noor"].entries())
      await fields.nth(i).fill(name);
    await click("Save names");
    await click("Add expense");
    await fields.first().fill("Dinner in Paris");
    await fields.nth(1).fill("100");
    await click("Save expense");

    const edge = process.argv.includes("edge"),
      panel = page.locator(".reconcile"),
      editor = panel.locator(".settleForm"),
      input = editor.getByRole("textbox"),
      left = () => panel.locator(".outstanding .cash").innerText(),
      spent = () => box.locator(".spending strong").first().innerText();
    const record = async () => {
      const b = panel.locator(".settle article button").first();
      if (width < 500) await b.tap();
      else await b.press("Enter");
    };
    const undo = async () => {
      await click("Undo settlement");
      await click("Confirm reversal");
    };
    assert.equal(await spent(), "$100.00");
    assert.equal(await left(), "$66.66");
    assert.ok(
      await panel
        .locator(".settle article")
        .first()
        .evaluate((el) => el.clientWidth >= el.parentElement.clientWidth - 34),
    );
    await record();
    for (const value of ["0", "٣٣٫٣٤", "0.001", "-5"]) {
      await input.fill(value);
      assert.ok(await editor.locator("button.primary").isDisabled());
      assert.equal(await editor.getByRole("alert").count(), 1);
    }
    await input.fill("١٠٫٠١");
    await click("العربية");
    if (edge || width === 360) await show(edge ? "edge" : "after", panel);
    await click("إلغاء");
    await click("English");
    assert.equal(await left(), "$66.66");
    await record();
    await input.fill("10.01");
    await click("Edit");
    await form.locator("select").selectOption("1");
    await click("Save expense");
    assert.ok(await editor.locator("button.primary").isDisabled());
    assert.equal(await editor.getByRole("alert").count(), 1);
    await click("Cancel");
    await click("Undo");
    await record();
    await input.fill("١٠٫٠١");
    assert.equal(
      await editor.locator(".pairLeft .cash").first().innerText(),
      "$23.32",
    );
    assert.equal(
      await editor.locator(".pairLeft .cash").last().innerText(),
      "$56.65",
    );
    assert.equal(await box.locator(".receiptShares>span").count(), 3);
    assert.match(await editor.innerText(), /23.32/);
    assert.match(await editor.innerText(), /56.65/);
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
    if (width < 500) await editor.locator("button.primary").tap();
    else await input.press("Enter");
    await click("English");
    assert.equal(await left(), "$56.65");
    assert.equal(await spent(), "$100.00");
    await page.reload();
    assert.equal(await left(), "$56.65");
    await record();
    await input.fill("10.01");
    assert.ok(await editor.locator("button.primary").isDisabled());
    await editor.getByRole("checkbox").check();
    assert.ok(await editor.locator("button.primary").isEnabled());
    await input.press("Escape");
    assert.equal(await panel.locator(".recordLog article").count(), 1);
    await record();
    if (width === 360 && !edge) {
      await input.fill("10");
      const other = await context.newPage();
      await other.goto(page.url());
      await other.locator(".settle article button").first().click();
      await other.getByRole("button", { name: "Full amount" }).click();
      await other.getByRole("button", { name: "Save record" }).click();
      await editor.getByRole("alert").waitFor();
      assert.ok(await editor.locator("button.primary").isDisabled());
      await click("Cancel");
      await other.close();
    } else {
      await click("Full amount");
      await click("Save record");
    }
    assert.equal(await left(), "$33.33");
    await record();
    await click("Full amount");
    await click("Save record");
    assert.equal(await left(), "$0.00");
    assert.equal(await spent(), "$100.00");
    assert.equal(await panel.locator(".settle article").count(), 0);
    await page.reload();
    await undo();
    assert.equal(await left(), "$33.33");
    await click("Edit");
    await form.locator("select").selectOption("1");
    await click("Save expense");
    assert.match(
      await panel.locator(".settle article").first().innerText(),
      /Lina[\s\S]*Omar/,
    );
    await click("Undo");
    assert.equal(await left(), "$33.33");
    await click("Delete");
    assert.equal(await spent(), "$0.00");
    assert.equal(await left(), "$33.33");
    const party = page.locator(".bar input").first();
    await party.fill("2");
    await party.blur();
    assert.equal(await party.inputValue(), "3");
    await click("Undo");
    assert.equal(await spent(), "$100.00");
    await page.goBack();
    await click("Budget");
    assert.equal(await left(), "$33.33");
    if (!edge && width === 390) await show("history", panel);
    await click("Summary & export");
    assert.equal(await left(), "$33.33");
    assert.equal(await panel.locator(".recordLog article").count(), 3);
    if (!edge && width === 1440)
      await page.pdf({
        path: resolve("qa/round12/records.pdf"),
        format: "A4",
        printBackground: true,
      });
    const d = page.waitForEvent("download");
    await click("Export JSON");
    const saved = JSON.parse(readFileSync(await (await d).path()));
    assert.equal(saved.version, 11);
    assert.equal(saved.trip.book.settlements.length, 3);
    assert.equal(saved.trip.book.entries[0].cents, 10000);
    await page.locator("input[type=file]").setInputFiles({
      name: "demo.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(saved)),
    });
    await page.waitForURL("**/plan/*");
    await click("Budget");
    assert.equal(await left(), "$33.33");
    await undo();
    assert.equal(await left(), "$56.65");
    await context.close();
    console.log("passed", width);
  }
  console.log(problems);
  writeFileSync(
    resolve(
      "qa/round12/" +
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
