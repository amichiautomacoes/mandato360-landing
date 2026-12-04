import { expect } from "@playwright/test";
import fs from "node:fs";

export const content = JSON.parse(fs.readFileSync(new URL("../../src/data/content.json", import.meta.url), "utf8"));
export const modules = content.solution.modules;

export async function openHome(page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#site-header")).toHaveClass(/menu-interativo/);
  await page.evaluate(() => document.fonts.ready);
}

export function gallery(page, id, mobile = false) {
  return page.locator(`#module-${id} ${mobile ? "[data-carrossel-mobile]" : "[data-carrossel]"}`);
}

export async function readyGallery(page, id, mobile = false) {
  const region = gallery(page, id, mobile);
  await region.scrollIntoViewIfNeeded();
  await expect(region).toHaveClass(mobile ? /carrossel-mobile-pronto/ : /carrossel-pronto/);
  const image = region.locator(mobile ? "[data-slide] img" : '[data-slide][data-pos="0"] img').first();
  await expect.poll(() => image.evaluate((element) => element.complete && element.naturalWidth > 0)).toBe(true);
  return region;
}

export function caption(region) {
  return region.locator("[data-gallery-caption]");
}

export async function settled(region) {
  await expect(region).not.toHaveAttribute("aria-busy", "true");
}

export async function openLightbox(page, id = "raiox", mobile = false) {
  const region = await readyGallery(page, id, mobile);
  const trigger = region.locator(mobile ? "[data-slide] a" : '[data-slide][data-pos="0"] a').first();
  await trigger.click();
  const dialog = page.locator("#dashboard-lightbox");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-busy", "false");
  await expect(dialog.locator("[data-lightbox-imagem]")).toBeVisible();
  return { dialog, trigger, region };
}

export async function swipe(page, locator, dx, dy = 0) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("Area do gesto indisponivel");
  const viewport = page.viewportSize();
  const x = box.x + box.width * (dx < 0 ? 0.8 : 0.2);
  const y = Math.max(70, Math.min(box.y + box.height / 2, viewport.height - 70));
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 0 }] });
    for (let step = 1; step <= 10; step++) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx * step / 10, y: y + dy * step / 10, id: 0 }] });
      await page.waitForTimeout(25);
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}
