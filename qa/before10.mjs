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
  for (const width of [390]) {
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
          ".brand,.flexBanner,.flexPanel,.visitLine,.compareDays,.flexNote,.flexTotals,.toggleFlex,.flexButtons,.qLine,.qHead,.chooser,.qCompare,.qFields,.qDiff,.qChoices,.scheduled,.transitEditor,.segmentMap,.segmentList button,.transitPick,.neighborList,.legInfo,.stays,.stayHead,.stayRow,.nightStrip,.stayFields,.stayPreview,.stayDefault,.stayEditor,.rangeDates,.rangeImpact,.splitRows>div,.rangeTools",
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
    await page.goto(base+"/")
 await click("New trip")
 await page.locator("dialog select[name=city]").selectOption("paris")
 await page.locator("dialog [name=date]").fill("2026-12-23")
 await page.locator("dialog [name=days]").fill("12")
 await click("Create trip")
 await click("Add city")
 await page.locator("[name=destination]").selectOption("rome")
 await page.locator("[name=stay]").fill("2")
 await click("Add to route")
 await click("Budget")
 const box=page.locator(".stays"), form=box.locator(".rangeEditor")
 await click("Set night range")
 await form.locator("[name=first]").selectOption("2026-12-25")
 await form.locator("[name=last]").selectOption("2027-01-02")
 await form.locator("[name=rate]").fill("220")
 console.log(await form.innerText())
 await form.evaluate(e=>e.scrollIntoView({block:"start"}))
 await snap("before",false)
 await click("Cancel")
 for(const [a,b] of [["2026-12-25","2026-12-26"],["2027-01-01","2027-01-02"]]){
 await click("Set night range");await form.locator("[name=first]").selectOption(a);await form.locator("[name=last]").selectOption(b);await form.locator("[name=rate]").fill("220");await click("Apply range")
 }
 console.log(await box.locator(".splitRows").innerText())
 await page.locator("button.back").click();await click("Show Rome");page.once("dialog",d=>d.accept());await click("Move city earlier");await click("Budget")
 console.log(await box.locator(".stayHead").innerText(),problems)
 await page.close()
 }
}finally{await browser?.close();await new Promise(done=>server.httpServer.close(done))}
