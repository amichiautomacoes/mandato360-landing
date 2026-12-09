import { test, expect } from "@playwright/test";
const route = "/dashboard?modulo=impacto&candidato=validacao";

for (const width of [1440, 1024, 768, 390]) {
  test(`Impacto: maps, classes and keyboard search at ${width}px`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(route);
    await expect(page.locator('[data-map-ready="true"]')).toHaveCount(2);
    await expect(page.getByText("Território neutro", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: /Alianças de alto retorno/ }).click();
    await expect(page).toHaveURL(/classe=/);
    await expect(page.getByRole("link", { name: /Alianças de alto retorno/ })).toHaveAttribute("aria-current", "true");
    const search = page.getByRole("combobox", { name: "Município da força local" });
    await search.fill("uberlandia");
    await expect(page.getByRole("option", { name: "Uberlândia" })).toBeVisible();
    await search.press("ArrowDown");
    await search.press("Enter");
    await expect(search).toHaveValue("Uberlândia");
    await page.getByRole("button", { name: "Consultar força local", exact: true }).click();
    await expect(page).toHaveURL(/forca_cidade=3170206/);
    await expect(page).toHaveURL(/classe=/);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog").getByText("Representante de validação", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Fechar detalhamento" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `.qa/impact/impact-${width}.png`, fullPage: true });
  });
}

test("Impacto: amendment detail, search validation and empty data", async ({ page }) => {
  await page.goto(route);
  const search = page.getByRole("combobox", { name: "Município das emendas" });
  await search.fill("inexistente");
  await expect(page.getByText("Nenhum município encontrado.")).toBeVisible();
  await page.getByRole("button", { name: "Consultar emendas", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await search.fill("belo");
  await page.getByRole("option", { name: "Belo Horizonte" }).click();
  await page.getByRole("button", { name: "Consultar emendas", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("table")).toContainText("Saúde");
  await page.getByRole("dialog").press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/dashboard?modulo=impacto&candidato=ausente");
  await expect(page.getByText("Força política local indisponível para esta candidatura.")).toBeVisible();
  await expect(page.getByText("Atuação parlamentar indisponível para esta candidatura.")).toBeVisible();
});

test("Impacto: map hover, zoom and direct municipal selection", async ({ page }) => {
  await page.goto(route);
  const map = page.locator('[data-map-renderer="maplibre"]').first();
  await expect(map.locator('[data-map-ready="true"]')).toBeVisible();
  await map.getByRole("button", { name: "Ampliar mapa" }).click();
  await expect(map.locator('[data-zoomed="true"]')).toBeVisible();
  await map.getByRole("button", { name: "Centralizar mapa" }).click();
  await expect(map.locator('[data-zoomed="true"]')).toHaveCount(0);
  const canvas = map.locator("canvas");
  const box = await canvas.boundingBox();
  const position = { x: box.width / 2, y: box.height / 2 - 40 };
  await canvas.hover({ position });
  await expect(map.getByText("Capital político: 62", { exact: true })).toBeVisible();
  await canvas.click({ position });
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/forca_cidade=/);
});

test("Impacto: Canvas fallback without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
      return getContext.call(this, type, ...args);
    };
  });
  await page.goto(route);
  await expect(page.getByRole("img", { name: "Mapa da força política local", exact: true })).toBeVisible();
  await expect(page.locator('[data-map-renderer="maplibre"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Ampliar mapa" }).first().click();
  await expect(page.locator('canvas[data-zoomed="true"]')).toHaveCount(1);
});
