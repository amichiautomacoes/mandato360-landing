import { test, expect } from "@playwright/test";

test("o cargo filtra a lista de candidatos e acompanha a navegação", async ({ page }) => {
  await page.goto("/dashboard?modulo=dre&candidato=padrao");
  const office = page.getByLabel("Cargo", { exact: true });
  const candidate = page.getByLabel("Candidato", { exact: true });
  await expect(office).toHaveValue("deputado_estadual");
  await expect(candidate.locator("option")).toHaveCount(4);

  await office.selectOption("deputado_federal");
  await expect(page).toHaveURL(/cargo=deputado_federal/);
  await expect(candidate.locator("option")).toHaveText(["Candidatura federal de validação", "Outra candidatura federal"]);
  await expect(candidate).toHaveValue("deputado_federal:padrao");
  await expect(page.getByRole("heading", { name: "Dinheiro / Espécie", exact: true })).toBeVisible();

  await candidate.selectOption("deputado_federal:outra");
  await expect(page.getByRole("region", { name: "Candidatura selecionada" })).toContainText("Outra candidatura federal");
  await expect(page.getByRole("link", { name: "DNA do Eleitor" })).toHaveAttribute("href", /cargo=deputado_federal/);

  await office.selectOption("deputado_estadual");
  await expect(candidate.locator("option")).toHaveCount(4);
  await expect(candidate).toHaveValue("padrao");
});

for (const width of [1440, 1024, 768, 390]) {
  test(`DRE: gráficos e leitura em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/dashboard?modulo=dre&candidato=padrao");
    await expect(page.getByRole("heading", { name: "DRE Campanha", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Dinheiro / Espécie", exact: true })).toBeVisible();
    const figures = page.locator("figure");
    await expect(figures).toHaveCount(7);
    for (const figure of await figures.all()) {
      await figure.scrollIntoViewIfNeeded();
      await expect(figure.locator("svg.recharts-surface").first()).toBeVisible();
      expect(await figure.locator(".recharts-pie-sector, .recharts-bar-rectangle path").count()).toBeGreaterThan(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const wrappedValues = await page.locator("dl > div > dd:first-of-type").evaluateAll((values) => values.filter((element) => {
      const style = getComputedStyle(element);
      return element.getBoundingClientRect().height > parseFloat(style.lineHeight) + 1;
    }).map((element) => element.textContent));
    expect(wrappedValues).toEqual([]);
    const gauge = page.getByRole("figure", { name: /Comprometimento do orçamento/ });
    const clippedGauge = await gauge.locator("svg").evaluate((svg) => [...svg.querySelectorAll("path")].some((path) => {
      const box = path.getBBox();
      return box.x < -1 || box.y < -1 || box.x + box.width > svg.viewBox.baseVal.width + 1 || box.y + box.height > svg.viewBox.baseVal.height + 1;
    }));
    expect(clippedGauge).toBe(false);
    expect(errors).toEqual([]);
  });
}

test("tooltips, filtros e tabelas preservam o recorte", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard?modulo=dre&candidato=padrao");
  const ring = page.getByRole("figure", { name: "Composição das receitas", exact: true });
  // The sector's bounding-box center falls inside the donut's empty center.
  await ring.locator("svg.recharts-surface").hover({ position: { x: 240, y: 130 } });
  await expect(ring.locator(".recharts-tooltip-wrapper")).toContainText("Entrada financeira");
  const donors = page.getByRole("form", { name: "Filtrar doadores", exact: true });
  await donors.getByLabel("Tipo de doador", { exact: true }).selectOption("originario");
  await donors.getByLabel("Top 10 vs. Todos").selectOption("false");
  await donors.getByRole("button").click();
  await expect(page).toHaveURL(/tipo_doador=originario/);
  await expect(page).toHaveURL(/top10=false/);
  await expect(page.getByRole("figure", { name: "Valor atribuído por doador" }).locator("ol > li")).toHaveCount(24);
  await page.getByText("Ver detalhamento dos doadores", { exact: true }).click();
  await expect(page.getByRole("table", { name: "Ranking de doadores" })).toContainText("Origem identificada 24");
  const destination = page.getByRole("form", { name: "Filtrar destinação" });
  await destination.getByLabel("Destinação por", { exact: true }).selectOption("fornecedor");
  await destination.getByRole("button").click();
  await expect(page.getByRole("table", { name: "Destino dos recursos" })).toContainText("Fornecedor de validação");
  await expect(page).toHaveURL(/tipo_doador=originario/);
});

test("escala acima de 100%, zero e ausência de dados", async ({ page }) => {
  await page.goto("/dashboard?modulo=dre&candidato=excesso");
  await expect(page.getByRole("figure", { name: /Comprometimento do orçamento, 140.*escala de 0 a 150/ })).toBeVisible();
  await page.goto("/dashboard?modulo=dre&candidato=zero");
  await expect(page.getByText("Composição indisponível para este recorte.")).toHaveCount(2);
  await expect(page.getByText("Indicador indisponível para este recorte.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Arrecadação (Receitas)" })).toContainText("R$ 0,00");
  await page.goto("/dashboard?modulo=dre&candidato=ausente");
  await expect(page.getByText("Balanço indisponível para a candidatura.")).toBeVisible();
  await expect(page.getByText("Execução das despesas indisponível.")).toBeVisible();
});

test("valores desconhecidos não viram zero e navegação por teclado funciona", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dashboard?modulo=dre&candidato=padrao");
  const chart = page.getByRole("figure", { name: "Comparação de contratado e pago" });
  const missing = chart.locator("ol > li").filter({ hasText: "Pagamento desconhecido" });
  await expect(missing).toContainText("—");
  const knownZero = chart.locator("ol > li").filter({ hasText: "Contrato sem pagamento" });
  await expect(knownZero).toContainText("R$ 0,00");
  const filter = page.getByRole("form", { name: "Filtrar doadores", exact: true }).getByLabel("Tipo de doador", { exact: true });
  await filter.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Top 10 vs. Todos")).toBeFocused();
});
