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
        path: resolve("qa/round13/" + name + ".png"),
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
    await record();
    await input.fill("10.01");
    await click("Save record");
    const accounts = box.locator(".account");
    assert.equal(await left(), "$56.65");

    const sheet = page.locator("dialog.statement"),
      net = sheet.locator(".netLine .entryMoney");
    const openRead = async (i) => {
      const btn = accounts.nth(i).locator(".accountLine button");
      if (width < 500) await btn.tap();
      else await btn.press("Enter");
      await sheet.waitFor();
    };
    const closeRead = async () => {
      await page.keyboard.press("Escape");
      await sheet.waitFor({ state: "hidden" });
    };
    await openRead(1);
    assert.equal(await net.innerText(), "-$23.32");
    await closeRead();
    await click("Add expense");
    await fields.first().fill("Airport transfer");
    await fields.nth(1).fill("75");
    await click("Custom amounts");
    await form.locator("[type=checkbox]").first().uncheck();
    await fields.nth(2).fill("30");
    await fields.nth(3).fill("45");
    await click("Save expense");
    await click("Add expense");
    await fields.first().fill("Unrelated expense");
    await fields.nth(1).fill("12");
    await form.locator("select").selectOption("2");
    await form.locator("[type=checkbox]").nth(0).uncheck();
    await form.locator("[type=checkbox]").nth(1).uncheck();
    await click("Save expense");
    await record();
    await input.fill("5");
    await click("Save record");
    await undo();
    await openRead(0);
    assert.equal(await net.innerText(), "+$131.65");
    assert.equal(await sheet.locator(".billRow").count(), 2);
    assert.match(await sheet.innerText(), /Not in split/);
    assert.equal(
      await sheet.locator(".excluded .neutral").innerText(),
      "$0.00",
    );
    const saveSheet = async () => {
      const d = page.waitForEvent("download");
      await sheet.locator(".readerTools button").click();
      const file = await d;
      const data = readFileSync(await file.path(), "utf8");
      assert.match(data, /131.65/);
      assert.doesNotMatch(
        data,
        /Omar|Noor|Unrelated|2026-12-23|aliases|settlements":/,
      );
      return data;
    };
    if (!edge)
      await snap(
        width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
        false,
      );
    const txt = await saveSheet();
    if (!edge && width === 1440)
      writeFileSync(resolve("qa/round13/sample.txt"), txt);
    assert.match(txt, /175.00 − 33.34 \+ 0.00 − 10.01 = 131.65/);
    await sheet.getByRole("button", { name: "العربية" }).click();
    if (!edge)
      await snap(
        width === 1440
          ? "ar-desktop"
          : width === 390
            ? "ar-mobile"
            : width + "-ar",
        false,
      );
    assert.match(await saveSheet(), /ملغاة/);
    await sheet.evaluate((e) => (e.scrollTop = e.scrollHeight));
    if (edge || width === 360) await snap(edge ? "edge" : "after", false);
    if (!edge) {
      const identity = sheet.locator(".readerName");
      assert.match(await identity.innerText(), /Lina/);
      assert.ok(
        await identity.evaluate(
          (el) =>
            el.getBoundingClientRect().y >= 0 &&
            el.getBoundingClientRect().bottom < innerHeight,
        ),
      );
      assert.equal(await sheet.locator(".excludedFlag").innerText(), "ملغاة");
      assert.ok(
        await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
    }
    const source = async (sel, target) => {
      const b = sheet.locator(sel + " .visitEntry").last();
      await b.scrollIntoViewIfNeeded();
      const top = await sheet.evaluate((e) => e.scrollTop);
      await b.click();
      await page.locator(target + ".sourceMarked").waitFor();
      if (sel === ".billRow")
        assert.match(
          await page.locator(".sourceMarked").innerText(),
          /Dinner in Paris/,
        );
      else
        assert.match(await page.locator(".sourceMarked").innerText(), /ملغاة/);
      await page.locator(".sourceReturn button").click();
      await sheet.waitFor();
      assert.ok(Math.abs((await sheet.evaluate((e) => e.scrollTop)) - top) < 4);
      assert.ok(await b.evaluate((e) => e === document.activeElement));
    };
    await source(".noteRow", "[data-record]");
    await source(".billRow", "[data-bill='2']");
    if (!edge && width === 390) {
      await sheet.locator(".billRow .visitEntry").first().click();
      await page.locator("[data-bill='1'].sourceMarked").waitFor();
      await snap("source", false);
      await page.locator(".sourceReturn button").click();
    }
    await sheet.getByRole("button", { name: "English" }).click();
    await closeRead();
    await openRead(1);
    assert.equal(await net.innerText(), "-$53.32");
    await closeRead();
    await box
      .locator(".receipt")
      .nth(1)
      .getByRole("button", { name: "Edit" })
      .click();
    await fields.nth(2).fill("35");
    await fields.nth(3).fill("40");
    await click("Save expense");
    await openRead(1);
    assert.equal(await net.innerText(), "-$58.32");
    await closeRead();
    await box
      .locator(".receipt")
      .nth(1)
      .getByRole("button", { name: "Delete" })
      .click();
    await openRead(1);
    assert.equal(await net.innerText(), "-$23.32");
    if (width === 360) {
      const other = await context.newPage();
      await other.goto(page.url());
      await other.getByRole("button", { name: "Undo settlement" }).click();
      await other.getByRole("button", { name: "Confirm reversal" }).click();
      await sheet.locator(".changedLedger").waitFor();
      assert.equal(await net.innerText(), "-$33.33");
      await other.close();
    }
    await closeRead();
    await page.reload();
    await openRead(1);
    assert.equal(await net.innerText(), width === 360 ? "-$33.33" : "-$23.32");
    await closeRead();
    await page.goBack();
    await click("Budget");
    await click("Summary & export");
    assert.equal(await page.locator(".accountLine").count(), 0);
    assert.equal(await page.locator(".receipt").count(), 2);
    if (width === 1440)
      await page.pdf({
        path: resolve("qa/round13/summary.pdf"),
        format: "A4",
        printBackground: true,
      });
    await context.close();
    console.log("passed", width);
  }
  console.log(problems);
  writeFileSync(
    resolve(
      "qa/round13/" +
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
