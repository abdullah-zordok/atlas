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
        if (document.documentElement.scrollWidth > innerWidth)
          errors.push("overflow");
        if ([...document.images].some((i) => !i.naturalWidth))
          errors.push("image");
        for (const el of document.querySelectorAll(
          ".ticket,.terminal,.terminal strong,.flight,.modeBanner,.boardTitle,.fold,.ticketTop,.transferFields",
        )) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(el.className + " clips");
        }
        return errors;
      });
      problems.push(...flags.map((v) => width + "/" + name + " " + v));
      await page.screenshot({ path: resolve("qa/round4/" + name + ".png") });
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
    await restore(legacy);
    const sum = await page.locator(".bar strong").innerText();
    assert.equal(sum, "$1,680");
    await click("Transfer times");
    const ticket = page.locator(".ticket").first();
    const end = () => ticket.locator(".terminal strong").last().innerText();
    const date = page.locator(".boardTitle input");
    assert.equal(await end(), "05:00");
    await click("Preview conversion");
    assert.equal(await end(), "11:00");
    await snap(
      width === 1440
        ? "feature"
        : width === 390
          ? "feature-mobile"
          : width + "-preview",
    );
    await click("Cancel");
    assert.equal(await end(), "05:00");
    await click("Preview conversion");
    await click("Use local clocks");
    await page.reload();
    assert.equal(await end(), "11:00");
    await click("Undo conversion");
    assert.equal(await end(), "05:00");
    await click("Preview conversion");
    await click("Use local clocks");
    await ticket.locator("summary").click();
    const dep = ticket.locator("input[type=time]");
    await ticket.locator("select").selectOption("prior");
    await ticket.getByText("Fixed appointments will not move.").waitFor();
    assert.equal(
      await ticket.getByRole("button", { name: "Start after arrival" }).count(),
      0,
    );
    await dep.fill("19:00");
    assert.equal(await end(), "08:00");
    await ticket.locator("summary").click();
    assert.equal(
      await page
        .locator(".ticket")
        .nth(1)
        .locator(".terminal strong")
        .last()
        .innerText(),
      "20:00",
    );
    await date.fill("2026-07-14");
    assert.equal(
      await page
        .locator(".ticket")
        .nth(1)
        .locator(".terminal strong")
        .last()
        .innerText(),
      "19:00",
    );
    await snap(
      width === 1440 ? "desktop" : width === 390 ? "mobile" : width + "-board",
    );
    await click("العربية");
    await snap(width === 390 ? "arabic" : width + "-arabic");
    await click("English");
    await ticket.locator("summary").click();
    await date.fill("2026-03-08");
    await dep.fill("02:30");
    await ticket.getByText(/does not exist/).waitFor();
    assert.equal(await end(), "—");
    await ticket
      .locator(".issue")
      .evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap(width + "-gap", false);
    await date.fill("2026-11-01");
    await dep.fill("01:30");
    assert.equal(await end(), "—");
    await ticket.getByRole("button", { name: /First UTC/ }).click();
    assert.equal(await end(), "13:30");
    await ticket.getByRole("button", { name: /Second UTC/ }).click();
    assert.equal(await end(), "14:30");
    await ticket
      .locator(".fold")
      .evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap(width + "-fold", false);
    await click("العربية");
    await ticket
      .locator(".fold")
      .evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap(width + "-fold-ar", false);
    await click("English");
    await page.reload();
    assert.equal(await end(), "14:30");
    await click("Summary & export");
    const file = page.waitForEvent("download");
    await click("Export JSON");
    const stored = JSON.parse(readFileSync(await (await file).path()));
    assert.equal(stored.version, 3);
    assert.equal(stored.trip.clock, "converted");
    assert.equal(stored.trip.days[1].stops[0].start, 540);
    assert.ok(stored.trip.days[1].transfer.occurrence);
    await restore(stored);
    assert.equal(await page.locator(".bar strong").innerText(), sum);
    await click("Transfer times");
    assert.equal(await end(), "14:30");
    await ticket.locator("summary").click();
    await dep.fill("19:00");
    await date.fill("2026-07-14");
    await click("Summary & export");
    await page
      .locator(".printDay .ticket")
      .first()
      .evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap(width === 1440 ? "result" : width + "-result", false);
    await click("العربية");
    await page
      .locator(".printDay .ticket")
      .first()
      .evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap(width + "-summary-ar", false);
    if (width === 1440)
      await page.pdf({
        path: resolve("qa/round4/times-ar.pdf"),
        format: "A4",
        printBackground: true,
      });
    await page.close();
    console.log("passed", width);
  }
  console.log({ problems });
  writeFileSync(
    resolve("qa/round4/checks.json"),
    JSON.stringify(problems, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser?.close();
  await new Promise((done) => server.httpServer.close(done));
}
