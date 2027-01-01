// From repo root, after building web/public. Requires Playwright + Chromium.
const { chromium } = require("playwright")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: "block" })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on("pageerror", e => errors.push(e.message))
    await page.route("**/*", route => {
      const url = new URL(route.request().url())
      if (url.host !== "localhost:4173") return route.abort()
      const file = url.pathname.slice(1) || "index.html"
      const src = ["web", "web/public"].map(dir => path.join(dir, file)).find(f => fs.existsSync(f))
      return src ? route.fulfill({ path: src }) : route.fulfill({ status: 404 })
    })
    await page.goto("http://localhost:4173/")
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("ortho_autosave_v1")))
    await page.waitForFunction(() => localStorage.getItem("ortho_autosave_v1"))
    const initial = await read()
    const key = k => page.keyboard.press(k)
    const preset = label => page.locator("#preset-select").selectOption({ label })
    await page.evaluate(() => {
      window.writes = []
      window.choices = 0
      window.showSaveFilePicker = async () => {
        if (window.cancelPicker) throw new DOMException("cancel", "AbortError")
        const name = ++window.choices + ".ortho.json"
        return { name, createWritable: async () => ({
          write: async s => { window.lastWritten = JSON.parse(s); window.writes.push([name, window.lastWritten.title]) },
          close: async () => { if (window.waitClose) await new Promise(r => window.finishSave = r) }
        }) }
      }
    })
    await key("Control+s")
    await preset("Kosong (6x12m)")
    await key("Control+s")
    await key("Control+s")
    assert.deepEqual(await page.evaluate(() => window.writes), [
      ["1.ortho.json", initial.title], ["2.ortho.json", "Denah Rumah Baru"], ["2.ortho.json", "Denah Rumah Baru"],
    ])
    await key("Control+z")
    assert.equal((await read()).title, "Denah Rumah Baru")
    await page.evaluate(() => window.cancelPicker = true)
    await key("Control+Shift+s")
    await key("Control+s")
    assert.equal(await page.evaluate(() => window.writes.at(-1)[0]), "2.ortho.json")
    await page.evaluate(() => { window.cancelPicker = false; window.waitClose = true })
    await key("Control+Shift+s")
    await page.waitForFunction(() => window.finishSave)
    await preset("Tipe 45 (6x12m)")
    await page.evaluate(() => { window.waitClose = false; window.finishSave() })
    await key("Control+s")
    assert.equal(await page.evaluate(() => window.writes.at(-1)[0]), "4.ortho.json")
    await page.locator("#file-open-input").setInputFiles({
      name: "invalid.json", mimeType: "application/json", buffer: Buffer.from('{"title":"bad"}')
    })
    await page.waitForFunction(() => document.querySelector("#cmd-feedback").textContent.includes("tidak valid"))
    await key("Control+s")
    assert.equal(await page.evaluate(() => window.writes.at(-1)[0]), "4.ortho.json")
    console.log("D01: isolated save targets, undo boundary, cancelled and late Save As")
    await page.locator("#zone-select").selectOption("bali")
    const before = await read()
    const moveWall = async () => {
      // Left exterior wall of the Tipe 45 preset at this fixed viewport.
      await page.mouse.move(405, 395)
      await page.mouse.down()
      await page.mouse.move(374, 395, { steps: 12 })
    }
    await moveWall()
    await page.mouse.up()
    const after = await read()
    assert.notDeepEqual(after.vertices, before.vertices)
    await key("Control+z")
    assert.deepEqual(await read(), before)
    await key("Control+y")
    assert.deepEqual(await read(), after)
    await key("Control+z")
    for (const action of ["Escape", "blur", "pointercancel"]) {
      await moveWall()
      if (action === "Escape") await key(action)
      else if (action === "blur") await page.evaluate(() => window.dispatchEvent(new Event("blur")))
      else await page.locator("#cad-canvas").dispatchEvent("pointercancel")
      await page.mouse.up()
      await key("Control+s")
      assert.deepEqual(await read(), before)
      assert.deepEqual(await page.evaluate(() => window.lastWritten), before)
    }
    await page.locator("#zone-select").selectOption({ label: "Jawa Timur" })
    const branch = await read()
    await key("Control+y")
    assert.deepEqual(await read(), branch)
    console.log("D02: drag undo/redo, cancel, focus loss and history branching")

    const shower = page.locator('.rab-int-inp[data-aid="shower_tray"]')
    const setShower = value => shower.evaluate((input, n) => {
      input.value = String(n)
      input.dispatchEvent(new Event("change", { bubbles: true }))
    }, value)
    const idr = async selector => Number((await page.locator(selector).textContent()).replace(/[^0-9]/g, ""))
    const full = () => page.locator("#rab-mode-full").evaluate(el => el.click())
    await full()
    const base = await idr("#rab-total")
    assert.equal(await shower.inputValue(), "3400000")
    await setShower(1234567)
    assert.equal(await idr("#rab-total"), base - 3400000 + 1234567)
    await key("Control+z")
    assert.equal(await idr("#rab-total"), base)
    await key("Control+y")
    assert.equal(await shower.inputValue(), "1234567")
    await key("Control+s")
    const saved = await page.evaluate(() => window.lastWritten)
    assert.deepEqual(saved.price_overrides, [{ sku: "interior:shower_tray", unit_price_idr: 1234567 }])
    await preset("Kosong (6x12m)")
    await preset("Tipe 45 (6x12m)")
    assert.equal(await shower.inputValue(), "3400000")
    await page.locator("#file-open-input").setInputFiles({
      name: "custom.ortho.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(saved))
    })
    await page.waitForFunction(() => document.querySelector('[data-aid="shower_tray"].rab-int-inp')?.value === "1234567")
    await full()
    await setShower(0)
    assert.equal(await idr("#rab-total"), base - 3400000)
    await page.locator('[data-reset-aid="shower_tray"]').evaluate(el => el.click())
    assert.equal(await idr("#rab-total"), base)
    assert.deepEqual((await read()).price_overrides, [])
    await page.evaluate(() => localStorage.setItem("ortho_interior_prices_v1", JSON.stringify({
      shower_tray: 789000, unused_asset: 10000
    })))
    page.once("dialog", dialog => dialog.accept())
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.rab-int-inp[data-aid="shower_tray"]')?.value === "789000")
    assert.deepEqual((await read()).price_overrides, [{ sku: "interior:shower_tray", unit_price_idr: 789000 }])
    await preset("Tipe 45 (6x12m)")
    assert.equal(await shower.inputValue(), "3400000")
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.rab-int-inp[data-aid="shower_tray"]')?.value === "3400000")
    console.log("R01: prices survive save, reopen and undo, remain isolated and support zero, reset and migration")
    const existing = await read()
    await page.locator("#btn-generator").evaluate(el => el.click())
    await page.locator("#gen-w").fill("5")
    await page.locator("#gen-d").fill("8")
    await page.locator("#gen-beds").selectOption("4")
    await page.locator("#btn-gen-run").click()
    assert.equal(await page.locator(".gen-apply-btn").count(), 0)
    assert.match(await page.locator("#gen-results").textContent(), /Belum ditemukan/)
    assert.deepEqual(await read(), existing)
    await page.locator("#gen-w").fill("6")
    await page.locator("#gen-d").fill("12")
    await page.locator("#gen-beds").selectOption("3")
    await page.locator("#gen-floors").selectOption("2")
    await page.locator("#btn-gen-run").click()
    assert.equal(await page.locator(".gen-apply-btn").count(), 3)
    await page.locator("#gen-d").fill("13")
    assert.equal(await page.locator(".gen-apply-btn").count(), 0)
    await page.locator("#btn-gen-run").click()
    await page.locator(".gen-apply-btn").first().click()
    assert.equal((await read()).lot_depth_mm, 13000)
    console.log("L01: no stale or invalid options, exact selected brief")
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
main().catch(err => { console.error(err); process.exitCode = 1 })
