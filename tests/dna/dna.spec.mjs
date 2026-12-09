import { test, expect } from "@playwright/test";

const route = "/dashboard?modulo=dna&candidato=padrao";
for (const width of [1440, 1024, 768, 390]) {
  test(`DNA renders and selects demographic categories at ${width}px`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(route);
    const distribution = page.getByRole("figure", { name: "Distribuição por Gênero", exact: true });
    await expect(distribution.locator(".recharts-pie-sector")).toHaveCount(2);
    await expect(page.getByRole("figure", { name: /Participação de Feminino/ })).toBeVisible();
    await distribution.getByRole("button", { name: /Feminino/ }).click();
    await expect(page.getByRole("combobox", { name: "Categoria de Gênero" })).toHaveValue("Feminino");
    await expect(distribution.getByRole("button", { name: /Feminino/ })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Faixa etária", exact: true }).click();
    const age = page.getByRole("figure", { name: "Distribuição por Faixa etária", exact: true });
    await expect(age.locator(".recharts-pie-sector")).toHaveCount(5);
    await age.getByRole("button", { name: /Outros/ }).click();
    await expect(page.getByRole("combobox", { name: "Categoria de Faixa etária" })).toHaveValue("Outros");
    await expect(page.getByText("Outros · 4% da distribuição", { exact: true })).toBeVisible();
    await age.getByRole("button", { name: /Outros/ }).press("Enter");
    await expect(page.getByRole("combobox", { name: "Categoria de Faixa etária" })).toHaveValue("");
    const svg = age.locator("svg.recharts-surface");
    const box = await svg.boundingBox();
    const radius = Math.min(box.width, box.height) * 0.42;
    await svg.hover({ position: { x: box.width / 2 + radius * Math.SQRT1_2, y: box.height / 2 - radius * Math.SQRT1_2 } });
    await expect(age.getByText("36% da distribuição", { exact: true })).toBeVisible();
    await svg.click({ position: { x: box.width / 2 + radius * Math.SQRT1_2, y: box.height / 2 - radius * Math.SQRT1_2 } });
    await expect(page.getByRole("combobox", { name: "Categoria de Faixa etária" })).toHaveValue("35 a 44 anos");
    await age.getByRole("button", { name: /35 a 44 anos/ }).click();
    await expect(page.locator('[data-map-ready="true"]')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    const gaugePaths = page.getByRole("figure", { name: /escala de 0/ }).locator("svg path");
    expect(await gaugePaths.count()).toBeGreaterThan(0);
    const clippedGauges = await gaugePaths.evaluateAll((paths) => paths.some((path) => {
      const bounds = path.getBBox();
      const view = path.ownerSVGElement.viewBox.baseVal;
      return bounds.x < -1 || bounds.y < -1 || bounds.x + bounds.width > view.width + 1 || bounds.y + bounds.height > view.height + 1;
    }));
    expect(clippedGauges).toBe(false);
    await page.getByRole("heading", { name: "DNA do Eleitor", exact: true }).click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `.qa/dna/dna-${width}.png`, fullPage: true });
  });
}

test("DNA preserves municipal filters and loads local opportunity map", async ({ page }) => {
  await page.goto(`${route}&municipio=3106200&exp_municipio=3106200`);
  await expect(page.getByRole("figure", { name: "Distribuição por Gênero", exact: true }).getByText("12.345", { exact: true })).toBeVisible();
  await expect(page.locator('[data-map-ready="true"]')).toHaveCount(2);
  await page.getByRole("button", { name: "Ampliar mapa", exact: true }).first().click();
  await expect(page.locator('[data-zoomed="true"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Centralizar mapa", exact: true }).first().click();
  await expect(page.locator('[data-zoomed="true"]')).toHaveCount(0);
  const filter = page.getByRole("form", { name: "Filtrar distribuição" });
  await filter.getByRole("button", { name: "Filtrar distribuição" }).click();
  await expect(page).toHaveURL(/municipio=3106200/);
  await expect(page).toHaveURL(/exp_municipio=3106200/);
});

test("DNA distinguishes unavailable indicators from zero", async ({ page }) => {
  await page.goto("/dashboard?modulo=dna&candidato=ausente");
  await expect(page.getByText("Indicador indisponível para este recorte.", { exact: true })).toBeVisible();
  await expect(page.getByText("Distribuição demográfica indisponível para este recorte.", { exact: true })).toBeVisible();
  await page.goto("/dashboard?modulo=dna&candidato=zero");
  await expect(page.getByRole("figure", { name: /escala de 0/ })).toHaveCount(4);
  await expect(page.getByText("Distribuição demográfica indisponível para este recorte.", { exact: true })).toBeVisible();
});

test("DNA maps fall back to Canvas without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return String(type).includes("webgl") ? null : original.call(this, type, ...args);
    };
  });
  await page.goto(route);
  await expect(page.getByRole("img", { name: "Potencial demográfico dos municípios de Minas Gerais", exact: true })).toBeVisible();
  await expect(page.locator('[data-map-renderer="maplibre"]')).toHaveCount(0);
});
