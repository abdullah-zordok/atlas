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
          ".ledger,.spending,.account,.settle,.receipt,.expenseForm,.member,.cash",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({ path: resolve("qa/round5/" + name + ".png") });
    };
    const day = (city, transfer, stops = []) => ({
      city,
      transfer,
      stops,
      extra: 0,
      label: "",
      transport: 0,
    });
    const legacy = {
      version: 2,
      trip: {
        id: "sample",
        name: "",
        slug: "new-york",
        date: "2026-01-14",
        party: 2,
        currency: "USD",
        room: 150,
        limit: 3000,
        days: [
          day("new-york"),
          day("paris", { start: 1320, duration: 420, price: 400 }, [
            { place: 0, start: 540, duration: 90, price: 40, fixed: true },
          ]),
          day("dubai", { start: 600, duration: 420, price: 270 }),
          day("tokyo", { start: 420, duration: 570, price: 480 }),
        ],
      },
    };
    await page.goto(base + "/trips");
    const restore = async (data) => {
      await page.locator("input[type=file]").setInputFiles({
        name: "atlas.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
      await page.waitForURL("**/plan/*");
    };
    legacy.trip.party = 3;
    legacy.version = 3;
    legacy.trip.clock = "iana";
    await restore(legacy);
    await click("Budget");
    const box = page.locator(".ledger");
    const show = async (name) => {
      await box.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await snap(name, false);
    };
    const form = page.locator(".expenseForm");
    const fields = form.locator("input:not([type=checkbox])");
    const open = async () => {
      const btn = box.getByRole("button", { name: "Add expense" });
      if (width < 500) await btn.tap();
      else await btn.press("Enter");
    };
    assert.ok(await box.locator(".noSpend").isVisible());
    await click("Names");
    for (const [i, name] of ["Lina", "Omar", "Noor"].entries())
      await fields.nth(i).fill(name);
    await click("Save names");
    await open();
    await click("Save expense");
    await form.getByRole("alert").waitFor();
    await fields.first().fill("Dinner in Paris");
    await fields.nth(1).fill("100");
    assert.deepEqual(await form.locator(".cash").allInnerTexts(), [
      "$33.34",
      "$33.33",
      "$33.33",
    ]);
    await click("Save expense");
    await open();
    await fields.first().fill("Airport transfer");
    await fields.nth(1).fill("75");
    await form.locator("select").selectOption("1");
    await click("Custom amounts");
    await form.locator("[type=checkbox]").nth(1).uncheck();
    await fields.nth(2).fill("30");
    await click("Save expense");
    await form.getByRole("alert").waitFor();
    await fields.nth(3).fill("45");
    await snap(
      width === 1440
        ? "feature"
        : width === 390
          ? "feature-mobile"
          : width + "-feature",
      false,
    );
    await click("Save expense");
    const spent = box.locator(".spending strong").first();
    assert.equal(await spent.innerText(), "$175.00");
    await click("Edit");
    await fields.nth(1).fill("85");
    await fields.nth(2).fill("40");
    await click("Save expense");
    assert.equal(await spent.innerText(), "$185.00");
    await click("Undo");
    assert.equal(await spent.innerText(), "$175.00");
    await click("Delete");
    assert.equal(await spent.innerText(), "$100.00");
    await click("Undo");
    const party = page.locator(".bar input").first();
    await party.fill("2");
    await party.blur();
    assert.equal(await party.inputValue(), "3");
    await page.locator("aside[role=status]").waitFor();
    await party.focus();
    await party.pressSequentially("12");
    assert.equal(await party.inputValue(), "12");
    await party.fill("4");
    assert.equal(await spent.innerText(), "$175.00");
    await party.fill("3");
    await page.reload();
    assert.equal(await spent.innerText(), "$175.00");
    await show(
      width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-en",
    );
    await click("العربية");
    await show(width === 390 ? "arabic" : width + "-ar");
    await click("أضف مصروفًا");
    await fields.first().fill("تذاكر المتحف");
    await fields.nth(1).fill("٦٠٫٥٠");
    await form.locator("select").selectOption("2");
    await snap(width + "-entry-ar", false);
    await click("حفظ المصروف");
    await click("تعديل");
    await fields.nth(1).fill("٦٠");
    await click("حفظ المصروف");
    await click("حذف");
    await click("تراجع");
    await click("English");
    assert.equal(await spent.innerText(), "$235.00");
    await open();
    await page.keyboard.press("Escape");
    await form.waitFor({ state: "detached" });
    await click("Summary & export");
    await show(width === 1440 ? "result" : width + "-result");
    if (width === 1440)
      await page.pdf({
        path: resolve("qa/round5/group.pdf"),
        format: "A4",
        printBackground: true,
      });
    const file = page.waitForEvent("download");
    await click("Export JSON");
    const data = JSON.parse(readFileSync(await (await file).path()));
    assert.equal(data.version, 4);
    assert.equal(data.trip.book.entries.length, 3);
    assert.equal(data.trip.clock, "iana");
    assert.equal(data.trip.days[1].stops[0].start, 540);
    await restore(data);
    await click("Transfer times");
    assert.equal(
      await page
        .locator(".ticket")
        .first()
        .locator(".terminal strong")
        .last()
        .innerText(),
      "11:00",
    );
    await click("Budget");
    assert.equal(await spent.innerText(), "$235.00");
    await page.close();
    console.log("passed", width);
  }
  console.log({ problems });
  writeFileSync(
    resolve("qa/round5/checks.json"),
    JSON.stringify(problems, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
