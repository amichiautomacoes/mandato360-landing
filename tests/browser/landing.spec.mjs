import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";

import { caption, content, gallery, modules, openHome, openLightbox, readyGallery, settled, swipe } from "./helpers.mjs";

const viewports = [
  [320, 780], [390, 844], [768, 1024], [820, 1180],
  [821, 900], [1024, 768], [1440, 900],
];

const browserErrors = new WeakMap();

test.beforeEach(({ page }) => {
  const errors = [];
  browserErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.message));
});

test.afterEach(({ page }) => {
  expect(browserErrors.get(page)).toEqual([]);
});

test.beforeAll(async () => {
  await fs.mkdir(".qa/browser/screenshots", { recursive: true });
});

test.describe("Layout e carregamento", () => {
  for (const [width, height] of viewports) {
    test(`${width}px: conteudo, imagens e limites da pagina`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const errors = [];
      const failedResponses = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
      });
      await openHome(page);
      await expect(page).toHaveTitle(content.meta.title);
      await expect(page.locator("html")).toHaveAttribute("lang", content.meta.language);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      const menu = page.locator(".menu-botao");
      if (width <= 820) await expect(menu).toBeVisible();
      else await expect(menu).toBeHidden();
      await fs.mkdir(".qa/browser/screenshots", { recursive: true });
      await page.screenshot({ path: `.qa/browser/screenshots/${width}-first.png` });
      for (const productModule of modules) {
        const region = await readyGallery(page, productModule.id, width <= 820);
        await expect(region).toBeVisible();
        const slides = width <= 820 ? productModule.gallery.mobile.slides : productModule.gallery.slides;
        await expect(caption(region)).toHaveText(slides[0].title);
      }
      await page.locator("footer.rodape").scrollIntoViewIfNeeded();
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await page.screenshot({ path: `.qa/browser/screenshots/${width}-full.png`, fullPage: true });
      expect(errors).toEqual([]);
      expect(failedResponses).toEqual([]);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    });
  }

  test("ancoras chegam abaixo do cabecalho e contatos usam a URL central", async ({ page }) => {
    await openHome(page);
    for (const link of content.navigation) {
      await page.locator(`#main-navigation a[href="#${link.target}"]`).click();
      await expect(page).toHaveURL(new RegExp(`#${link.target}$`));
      await expect.poll(() => page.evaluate((id) => {
        const target = document.getElementById(id).getBoundingClientRect();
        const header = document.getElementById("site-header").getBoundingClientRect();
        return target.top - header.bottom;
      }, link.target)).toBeGreaterThanOrEqual(0);
    }
    const contacts = page.locator(`a[href="${content.contact_button.url}"]`);
    expect(await contacts.count()).toBeGreaterThanOrEqual(4);
    for (const link of await contacts.all()) {
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", /noopener/);
      await expect(link).toHaveAttribute("rel", /noreferrer/);
    }
  });

  test("atalho de teclado leva ao conteudo principal", async ({ page }) => {
    await openHome(page);
    await page.keyboard.press("Tab");
    await expect(page.locator(".atalho-conteudo")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  });

  test("textos dos botoes de contato possuem contraste AA", async ({ page }) => {
    await openHome(page);
    const readContrasts = () => page.locator(".botao-contato").evaluateAll((elements) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      const luminance = (color) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const channels = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => {
          const channel = value / 255;
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      return elements.map((element) => {
        const style = getComputedStyle(element);
        const first = luminance(style.color);
        const second = luminance(style.backgroundColor);
        return { label: element.textContent.trim(), ratio: (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05) };
      });
    });
    for (const item of await readContrasts()) expect(item.ratio, item.label).toBeGreaterThanOrEqual(4.5);
    const primary = page.locator(".hero-acao-principal .botao-contato");
    await primary.hover();
    await expect.poll(async () => Math.min(...(await readContrasts()).map((item) => item.ratio))).toBeGreaterThanOrEqual(4.5);
    await primary.focus();
    await expect.poll(async () => Math.min(...(await readContrasts()).map((item) => item.ratio))).toBeGreaterThanOrEqual(4.5);
    await page.mouse.down();
    await expect.poll(async () => Math.min(...(await readContrasts()).map((item) => item.ratio))).toBeGreaterThanOrEqual(4.5);
    await page.mouse.move(5, 5);
    await page.mouse.up();
  });

  test("dashboard, healthcheck e pagina inexistente", async ({ page, request }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });
    await openHome(page);
    await page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: "Dashboard" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("RaioX Territorial");
    await expect(page.getByRole("status")).toHaveText("O catálogo de candidaturas está temporariamente indisponível.");
    await page.getByRole("link", { name: "DRE Campanha" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("DRE Campanha");
    const response = await page.goto("/pagina-inexistente-teste");
    expect(response.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Página não encontrada");
    await page.getByRole("link", { name: "Voltar para a página inicial" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("logos e icone de contato carregam sem baixar imagens desproporcionais", async ({ page, request }) => {
    await openHome(page);
    for (const selector of ["#site-header .marca-logo", ".rodape .marca-logo", ".contato-flutuante img"]) {
      const image = page.locator(selector);
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((element) => element.complete && element.naturalWidth > 0)).toBe(true);
      const source = await image.evaluate((element) => element.currentSrc);
      const response = await request.get(source);
      expect(response.status()).toBe(200);
      expect((await response.body()).length, selector).toBeLessThan(40_000);
    }
  });
});

test.describe("Galerias desktop", () => {
  for (const productModule of modules) {
    test(`${productModule.id}: setas, limites ciclicos, teclado e cliques rapidos`, async ({ page }) => {
      await openHome(page);
      const region = await readyGallery(page, productModule.id);
      const slides = productModule.gallery.slides;
      await region.locator("[data-gallery-next]").click();
      await expect(caption(region)).toHaveText(slides[1].title);
      await settled(region);
      await region.locator("[data-gallery-previous]").click();
      await expect(caption(region)).toHaveText(slides[0].title);
      await settled(region);
      await region.focus();
      await page.keyboard.press("End");
      await expect(caption(region)).toHaveText(slides.at(-1).title);
      await settled(region);
      await region.locator("[data-gallery-next]").click();
      await expect(caption(region)).toHaveText(slides[0].title);
      await settled(region);
      await region.locator("[data-gallery-next]").click({ clickCount: 3, delay: 30 });
      await expect(caption(region)).toHaveText(slides[3 % slides.length].title);
      await settled(region);
      await region.focus();
      await page.keyboard.press("Home");
      await expect(caption(region)).toHaveText(slides[0].title);
      await settled(region);
      if (slides.length === 2) {
        await expect(region.locator("[data-slide]")).toHaveCount(2);
        await expect(region.locator('figure[role="presentation"]')).toHaveCount(2);
      }
      for (let index = 0; index < slides.length; index++) {
        if (index > 0) await region.locator("[data-gallery-next]").click();
        await expect(caption(region)).toHaveText(slides[index].title);
        await settled(region);
        const currentImage = region.locator('[data-slide][data-pos="0"] img');
        await expect.poll(() => currentImage.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
      }
    });
  }

  test("arraste troca a imagem sem abrir a ampliacao", async ({ page }) => {
    await openHome(page);
    const region = await readyGallery(page, "raiox");
    const box = await region.locator(".carrossel-palco").boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.6, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.3, y, { steps: 10 });
    await page.mouse.up();
    await expect(caption(region)).toHaveText(modules[0].gallery.slides[1].title);
    await settled(region);
    await expect(page.locator("#dashboard-lightbox")).toBeHidden();
    await expect(region).not.toHaveClass(/carrossel-arrastando/);
  });

  test("reducao de movimento durante a transicao conclui a troca", async ({ page }) => {
    await openHome(page);
    const region = await readyGallery(page, "raiox");
    await region.locator("[data-gallery-next]").click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(caption(region)).toHaveText(modules[0].gallery.slides[1].title);
    await settled(region);
    await expect.poll(() => region.evaluate((element) => element.getAnimations({ subtree: true }).filter((animation) => animation.playState === "running").length)).toBe(0);
  });
});

test.describe("Celular e gestos", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("menu fecha por Escape, toque externo, ancora e troca de largura", async ({ page }) => {
    await openHome(page);
    const menu = page.locator(".menu-botao");
    const navigation = page.locator("#main-navigation");
    await menu.tap();
    await expect(navigation).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(navigation).toBeHidden();
    await expect(menu).toBeFocused();
    await menu.tap();
    const headerBottom = await page.locator("#site-header").evaluate((element) => element.getBoundingClientRect().bottom);
    await page.touchscreen.tap(8, headerBottom + 32);
    await expect(navigation).toBeHidden();
    await menu.tap();
    await navigation.locator('a[href="#section-audience"]').tap();
    await expect(navigation).toBeHidden();
    await expect(page).toHaveURL(/#section-audience$/);
    await menu.tap();
    await page.setViewportSize({ width: 821, height: 900 });
    await expect(menu).toBeHidden();
    await expect(navigation).toBeVisible();
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(menu).toBeVisible();
    await expect(navigation).toBeHidden();
  });

  for (const productModule of modules) {
    test(`${productModule.id}: setas com limites, teclado e legenda`, async ({ page }) => {
      await openHome(page);
      const region = await readyGallery(page, productModule.id, true);
      const slides = productModule.gallery.mobile.slides;
      await expect(region.locator("[data-mobile-anterior]")).toBeDisabled();
      await region.locator("[data-mobile-proxima]").tap();
      await expect(caption(region)).toHaveText(slides[1].title);
      await region.focus();
      await page.keyboard.press("End");
      await expect(caption(region)).toHaveText(slides.at(-1).title);
      await expect(region.locator("[data-mobile-proxima]")).toBeDisabled();
      await region.focus();
      await page.keyboard.press("Home");
      await expect(caption(region)).toHaveText(slides[0].title);
      await expect(region.locator("[data-mobile-anterior]")).toBeDisabled();
      for (let index = 0; index < slides.length; index++) {
        if (index > 0) await region.locator("[data-mobile-proxima]").tap();
        await expect(caption(region)).toHaveText(slides[index].title);
        const currentImage = region.locator("[data-slide] img").nth(index);
        await expect.poll(() => currentImage.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
      }
    });
  }

  test("swipe horizontal navega e gesto vertical preserva rolagem da pagina", async ({ page }) => {
    await openHome(page);
    const region = await readyGallery(page, "raiox", true);
    const track = region.locator("[data-mobile-faixa]");
    await swipe(page, track, -240);
    await expect(caption(region)).toHaveText(modules[0].gallery.mobile.slides[1].title);
    await expect(page.locator("#dashboard-lightbox")).toBeHidden();
    const scrollBefore = await page.evaluate(() => scrollY);
    await swipe(page, track, 0, -180);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrollBefore + 40);
    await expect(caption(region)).toHaveText(modules[0].gallery.mobile.slides[1].title);
  });

  test("ampliacao por toque, zoom e fechamento", async ({ page }) => {
    await openHome(page);
    const { dialog, trigger } = await openLightbox(page, "raiox", true);
    await dialog.locator("[data-lightbox-aumentar]").tap();
    await expect(dialog.locator("[data-lightbox-escala]")).toHaveText("150%");
    await dialog.locator("[data-lightbox-fechar]").tap();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test.describe("Ampliacao, foco e erros", () => {
  test("zoom, arraste, foco contido, Escape e retorno ao acionador", async ({ page }) => {
    await openHome(page);
    const { dialog, trigger } = await openLightbox(page);
    await expect(dialog.locator("[data-lightbox-fechar]")).toBeFocused();
    await dialog.locator("[data-lightbox-aumentar]").click({ clickCount: 2, delay: 60 });
    await expect(dialog.locator("[data-lightbox-escala]")).toHaveText("225%");
    const area = dialog.locator("[data-lightbox-area]");
    const before = await area.evaluate((element) => element.scrollLeft);
    const box = await area.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2 + 50, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => area.evaluate((element) => element.scrollLeft)).toBeLessThan(before - 40);
    await page.keyboard.press("0");
    await expect(dialog.locator("[data-lightbox-escala]")).toHaveText("100%");
    await dialog.locator("[data-lightbox-original]").focus();
    await page.keyboard.press("Tab");
    await expect(dialog.locator("[data-lightbox-aumentar]")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(dialog.locator("[data-lightbox-original]")).toBeFocused();
    await page.screenshot({ path: ".qa/browser/screenshots/lightbox-desktop.png" });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(page.locator("html")).not.toHaveClass(/lightbox-aberto/);
  });

  test("troca de desktop para celular com dialogo aberto restaura foco na galeria visivel", async ({ page }) => {
    await openHome(page);
    const { dialog } = await openLightbox(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: ".qa/browser/screenshots/lightbox-mobile.png" });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(gallery(page, "raiox", true)).toBeFocused();
  });

  test("clique no fundo externo fecha o dialogo", async ({ page }) => {
    await openHome(page);
    const { dialog } = await openLightbox(page);
    await page.mouse.click(2, 2);
    await expect(dialog).toBeHidden();
  });

  test("falha do PNG mostra mensagem e permite fechar e tentar novamente", async ({ page }) => {
    await page.route("**/img/desktop/raiox/1.png", (route) => route.abort());
    await openHome(page);
    const region = await readyGallery(page, "raiox");
    await region.locator('[data-slide][data-pos="0"] a').click();
    const dialog = page.locator("#dashboard-lightbox");
    await expect(dialog.locator("[data-lightbox-status]")).toHaveText(content.lightbox.error);
    await expect(dialog.locator("[data-lightbox-aumentar]")).toBeDisabled();
    await expect(dialog.locator("[data-lightbox-original]")).toHaveAttribute("href", "/img/desktop/raiox/1.png");
    await page.keyboard.press("Escape");
    await page.unroute("**/img/desktop/raiox/1.png");
    await openLightbox(page);
    await page.keyboard.press("Escape");
  });
});

test.describe("Video e preferencia de movimento", () => {
  test("reproduz sem som, pausa por escolha e preserva a pausa ao mudar de largura", async ({ page }) => {
    await openHome(page);
    const video = page.locator("#hero-video");
    await expect.poll(() => video.evaluate((element) => !element.paused && element.readyState >= 2)).toBe(true);
    expect(await video.evaluate((element) => element.muted)).toBe(true);
    await page.getByRole("button", { name: content.hero.video.pause }).click();
    await expect.poll(() => video.evaluate((element) => element.paused)).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(video).toHaveAttribute("src", `/${content.hero.video.mobile_path}`);
    await expect.poll(() => video.evaluate((element) => element.paused)).toBe(true);
    await page.getByRole("button", { name: content.hero.video.play }).click();
    await expect.poll(() => video.evaluate((element) => !element.paused)).toBe(true);
  });

  test("movimento reduzido evita download inicial e permite reproducao explicita", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const videoRequests = [];
    page.on("request", (request) => { if (request.url().includes(".mp4")) videoRequests.push(request.url()); });
    await openHome(page);
    await page.waitForTimeout(400);
    expect(videoRequests).toEqual([]);
    await expect(page.locator("#hero-video")).not.toHaveAttribute("src", /.+/);
    await page.getByRole("button", { name: content.hero.video.play }).click();
    await expect.poll(() => page.locator("#hero-video").evaluate((element) => !element.paused)).toBe(true);
    const region = await readyGallery(page, "raiox");
    await region.locator("[data-gallery-next]").click();
    await expect(caption(region)).toHaveText(modules[0].gallery.slides[1].title);
    await settled(region);
    await expect.poll(() => region.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
  });

  test("falha do video conserva a capa e o restante da pagina", async ({ page }) => {
    await page.route(/\/video\/.*\.mp4(?:\?.*)?$/, (route) => route.abort());
    await openHome(page);
    await expect.poll(() => page.locator("#hero-video").evaluate((element) => element.error !== null)).toBe(true);
    await expect(page.locator("[data-video-controle]")).toBeHidden();
    await expect(page.locator(".hero-video-fundo picture img")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(content.hero.title);
  });
});

test.describe("Alternativa sem JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  for (const width of [390, 1440]) {
    test(`${width}px: navegacao, imagens e abertura nativa continuam disponiveis`, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.locator("#main-navigation")).toBeVisible();
      await expect(page.locator(".menu-botao")).toBeHidden();
      await expect(page.locator("h1")).toHaveText(content.hero.title);
      const region = gallery(page, "raiox", width <= 820);
      await region.scrollIntoViewIfNeeded();
      const link = region.locator("[data-slide] a").first();
      const popupPromise = context.waitForEvent("page");
      await link.click();
      const popup = await popupPromise;
      await popup.waitForLoadState("domcontentloaded");
      await expect(popup).toHaveURL(new RegExp(`/img/${width <= 820 ? "mobile" : "desktop"}/raiox/1.png$`));
      await popup.close();
    });
  }
});
