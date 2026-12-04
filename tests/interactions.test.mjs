import assert from "node:assert/strict";
import test from "node:test";

import { CoverflowSession, INITIAL_COVERFLOW_STATE } from "../.test-build/lib/coverflow-session.js";
import { connectHeroVideo, INITIAL_VIDEO_STATE } from "../.test-build/lib/hero-video-session.js";
import { coverflowPose, slideFrames, COVERFLOW_TIMING } from "../.test-build/lib/coverflow.js";
import { isHorizontalGesture, isPlainClick, keyDestination, relativeIndex, wrapIndex } from "../.test-build/lib/gallery-navigation.js";
import { clampZoom, fitImage, zoomedLayout } from "../.test-build/lib/lightbox-geometry.js";

const tick = () => new Promise((resolve) => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

function flowFixture(total = 7, options = {}) {
  let state = { ...INITIAL_COVERFLOW_STATE };
  let reduced = options.reduced ?? false;
  const history = [], animations = [];
  const element = (index) => ({
    querySelector: () => ({ decode: () => options.decode?.(index) ?? Promise.resolve() }),
    animate(frames, timing) {
      const done = deferred();
      const animation = {
        frames, timing, finished: done.promise, settled: false, cancelled: false,
        finish() { this.settled = true; done.resolve(); },
        cancel() { this.cancelled = true; this.settled = true; done.reject(new Error("cancelled")); },
      };
      animations.push(animation);
      return animation;
    },
  });
  const map = () => new Map(Array.from({ length: total }, (_, index) => [index, element(index)]));
  const track = { clientWidth: 1000, animate() {} };
  const session = new CoverflowSession({
    total, elements: { track, figures: map(), masks: map(), mirrors: map(), mirrorMasks: map() },
    reducedMotion: () => reduced,
    publish: (patch) => { state = { ...state, ...patch }; history.push({ ...state }); },
  });
  session.resize();
  return {
    session, track, animations, history, state: () => state,
    reduce(value) { reduced = value; if (value) session.finish(); },
    async settle() {
      for (let index = 0; index < 5; index++) {
        animations.filter((animation) => !animation.settled).forEach((animation) => animation.finish());
        await tick();
      }
    },
  };
}

test("desktop: indices ciclicos e teclas Home/End preservam todas as capturas", () => {
  for (const total of [2, 4, 7]) for (let value = -25; value < 25; value++) assert.ok(wrapIndex(value, total) >= 0 && wrapIndex(value, total) < total);
  assert.equal(wrapIndex(-1, 7), 6);
  assert.equal(wrapIndex(7, 7), 0);
  assert.equal(keyDestination("Home", 4, 7), 0);
  assert.equal(keyDestination("End", 0, 7), 6);
  assert.equal(keyDestination("ArrowRight", 6, 7), 7);
  assert.equal(keyDestination("Tab", 0, 7), null);
});

test("coverflow: somente centro e duas vizinhas visiveis, centro sem recorte", () => {
  for (let center = 0; center < 7; center++) {
    const poses = Array.from({ length: 7 }, (_, index) => coverflowPose(relativeIndex(index, center, 7), 1000));
    assert.equal(poses.filter((pose) => pose.opacity > 0).length, 3);
    assert.equal(poses[center].opacity, 1);
    assert.match(poses[center].transform, /rotateY\(0deg\) scale\(1\)/);
  }
  assert.equal(COVERFLOW_TIMING.duration, 700);
  assert.equal(slideFrames(1, 0, 1, 2, 1000, -1).mask.at(-1).clipPath, "inset(0% 0% 0% 0%)");
});

test("desktop: decodifica a proxima imagem antes de trocar a captura", async () => {
  const gate = deferred();
  const flow = flowFixture(7, { decode: () => gate.promise });
  flow.session.advance(1);
  assert.equal(flow.state().active, 0);
  assert.equal(flow.session.isBusy(), true);
  assert.equal(flow.animations.length, 0);
  gate.resolve();
  await tick();
  assert.equal(flow.state().active, 1);
  await flow.settle();
  assert.equal(flow.state().busy, false);
  flow.session.dispose();
});

test("desktop: cliques rapidos acumulam destino e coalescem a fila", async () => {
  const flow = flowFixture();
  flow.session.advance(1);
  flow.session.advance(1);
  flow.session.advance(1);
  assert.equal(flow.session.base(), 3);
  await tick();
  await flow.settle();
  assert.equal(flow.state().active, 3);
  assert.equal(flow.state().busy, false);
  flow.session.dispose();
});

test("desktop: duas capturas navegam nos dois sentidos com previas decorativas", async () => {
  const flow = flowFixture(2);
  flow.session.advance(-1);
  await tick();
  assert.equal(flow.state().active, 1);
  assert.equal(flow.state().direction, -1);
  assert.equal(flow.animations.length, 8);
  await flow.settle();
  flow.session.advance(1);
  await tick();
  await flow.settle();
  assert.equal(flow.state().active, 0);
  flow.session.dispose();
});

test("desktop: movimento reduzido navega sem criar animacoes", async () => {
  const flow = flowFixture(7, { reduced: true });
  flow.session.navigate(6);
  await tick();
  assert.equal(flow.state().active, 6);
  assert.equal(flow.state().busy, false);
  assert.equal(flow.animations.length, 0);
  flow.session.dispose();
});

test("desktop: reduzir movimento durante a transicao conclui a animacao", async () => {
  const flow = flowFixture();
  flow.session.advance(1);
  await tick();
  flow.reduce(true);
  await tick();
  assert.equal(flow.state().busy, false);
  flow.session.advance(1);
  await tick();
  assert.equal(flow.state().active, 2);
  assert.equal(flow.animations.length, 14);
  flow.session.dispose();
});

test("desktop: resize conclui transicao e preserva a imagem selecionada", async () => {
  const flow = flowFixture();
  flow.session.advance(1);
  await tick();
  flow.track.clientWidth = 1200;
  flow.session.resize();
  await tick();
  assert.equal(flow.state().active, 1);
  assert.equal(flow.state().width, 1200);
  assert.equal(flow.state().busy, false);
  flow.track.clientWidth = 0;
  flow.session.resize();
  assert.equal(flow.state().enabled, false);
  flow.track.clientWidth = 1000;
  flow.session.resize();
  assert.equal(flow.state().enabled, true);
  assert.equal(flow.state().active, 1);
  flow.session.dispose();
});

test("desktop: desmontagem cancela animacoes e ignora decode antigo", async () => {
  const gate = deferred();
  const flow = flowFixture(7, { decode: () => gate.promise });
  flow.session.advance(1);
  flow.session.dispose();
  const count = flow.history.length;
  gate.resolve();
  await tick();
  assert.equal(flow.history.length, count);
  assert.equal(flow.animations.length, 0);
  const animated = flowFixture();
  animated.session.advance(1);
  await tick();
  animated.session.dispose();
  const published = animated.history.length;
  await tick();
  assert.ok(animated.animations.every((animation) => animation.cancelled));
  assert.equal(animated.history.length, published);
});

test("gestos: rolagem vertical e pequenos movimentos nao trocam a captura", () => {
  assert.equal(isHorizontalGesture(8, 2), false);
  assert.equal(isHorizontalGesture(50, 80), false);
  assert.equal(isHorizontalGesture(-60, 10), true);
});

test("links: modificadores e eventos cancelados preservam navegacao nativa", () => {
  const plain = { button: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, defaultPrevented: false };
  assert.equal(isPlainClick(plain), true);
  for (const key of ["altKey", "ctrlKey", "metaKey", "shiftKey", "defaultPrevented"]) assert.equal(isPlainClick({ ...plain, [key]: true }), false);
  assert.equal(isPlainClick({ ...plain, button: 1 }), false);
});

test("lightbox: ajuste preserva proporcao e nao amplia a imagem pequena", () => {
  const mobile = fitImage(1080, 1350, 390, 500);
  assert.ok(mobile.width <= 358 && mobile.height <= 468);
  assert.equal(mobile.width / mobile.height, 1080 / 1350);
  const small = fitImage(200, 100, 1400, 900);
  assert.equal(small.width, 200);
  assert.equal(small.height, 100);
});

test("lightbox: zoom de 1x a 8x e area rolavel para a imagem inteira", () => {
  assert.equal(clampZoom(0), 1);
  assert.equal(clampZoom(30), 8);
  const base = fitImage(1600, 900, 1000, 600);
  const layout = zoomedLayout(base, 8);
  assert.ok(layout.screenWidth >= layout.width + 32);
  assert.ok(layout.screenHeight >= layout.height + 32);
  assert.equal(zoomedLayout(base, 1).width, base.width);
});

class TrackedTarget extends EventTarget {
  listeners = new Map();
  addEventListener(type, listener, options) { super.addEventListener(type, listener, options); if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(listener); }
  removeEventListener(type, listener, options) { super.removeEventListener(type, listener, options); this.listeners.get(type)?.delete(listener); }
  listenerCount() { return [...this.listeners.values()].reduce((sum, values) => sum + values.size, 0); }
}
class Media extends TrackedTarget {
  constructor(matches) { super(); this.matches = matches; }
  change(value) { this.matches = value; this.dispatchEvent(new Event("change")); }
}
class Video extends TrackedTarget {
  _src = ""; paused = true; muted = false; defaultMuted = false; error = null; playCalls = 0; blocked = false;
  get src() { return this._src; }
  set src(value) { this._src = value; this.error = null; this.paused = true; }
  getAttribute(name) { return name === "src" ? this._src || null : null; }
  play() { this.playCalls++; if (this.blocked) return Promise.reject(new Error("autoplay blocked")); this.paused = false; this.dispatchEvent(new Event("playing")); return Promise.resolve(); }
  pause() { if (!this.paused) { this.paused = true; this.dispatchEvent(new Event("pause")); } }
}
function videoFixture({ mobile = false, reduced = false, blocked = false } = {}) {
  const element = new Video(); element.blocked = blocked;
  const page = new TrackedTarget(); page.hidden = false;
  const mobileMedia = new Media(mobile), reducedMedia = new Media(reduced);
  let state = { ...INITIAL_VIDEO_STATE };
  const history = [];
  const session = connectHeroVideo({ element, page, mobile: mobileMedia, reduced: reducedMedia, video: { mobile_path: "video/mobile.mp4", desktop_path: "video/desktop.mp4" }, publish: (next) => { state = next; history.push(next); } });
  return { element, page, mobile: mobileMedia, reduced: reducedMedia, session, history, state: () => state };
}

test("video: seleciona fonte desktop/mobile, sem som", () => {
  const v = videoFixture();
  assert.equal(v.element.src, "/video/desktop.mp4");
  assert.equal(v.element.muted, true);
  assert.equal(v.element.defaultMuted, true);
  v.mobile.change(true);
  assert.equal(v.element.src, "/video/mobile.mp4");
  assert.equal(v.state().ready, true);
  v.session.dispose();
});

test("video: movimento reduzido evita download inicial e permite play explicito", () => {
  const v = videoFixture({ reduced: true, mobile: true });
  assert.equal(v.element.getAttribute("src"), null);
  assert.equal(v.element.playCalls, 0);
  v.session.toggle();
  assert.equal(v.element.src, "/video/mobile.mp4");
  assert.equal(v.element.paused, false);
  v.session.dispose();
});

test("video: pausa do visitante persiste ao mudar breakpoint e aba", () => {
  const v = videoFixture();
  v.session.toggle();
  v.mobile.change(true);
  v.page.hidden = true; v.page.dispatchEvent(new Event("visibilitychange"));
  v.page.hidden = false; v.page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(v.element.paused, true);
  assert.equal(v.element.src, "/video/mobile.mp4");
  v.session.toggle();
  assert.equal(v.element.paused, false);
  v.session.dispose();
});

test("video: aba oculta pausa e aba visivel retoma quando autorizado", () => {
  const v = videoFixture();
  v.page.hidden = true; v.page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(v.element.paused, true);
  v.page.hidden = false; v.page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(v.element.paused, false);
  v.session.dispose();
});

test("video: autoplay bloqueado preserva capa e controle para nova tentativa", async () => {
  const v = videoFixture({ blocked: true });
  await tick();
  assert.equal(v.state().ready, false);
  assert.equal(v.state().paused, true);
  assert.equal(v.state().available, true);
  v.element.blocked = false;
  v.session.toggle();
  assert.equal(v.state().ready, true);
  v.session.dispose();
});

test("video: erro mantem capa e cleanup remove todos os ouvintes", async () => {
  const v = videoFixture();
  v.element.error = new Error("failed"); v.element.dispatchEvent(new Event("error"));
  assert.equal(v.state().ready, false);
  assert.equal(v.state().available, false);
  v.session.dispose();
  assert.equal(v.element.listenerCount() + v.page.listenerCount() + v.mobile.listenerCount() + v.reduced.listenerCount(), 0);
  const count = v.history.length;
  v.mobile.change(true); v.element.dispatchEvent(new Event("playing"));
  await tick();
  assert.equal(v.history.length, count);
});

test("video: nova sessao atualiza a fonte reaproveitada sem ignorar movimento reduzido", () => {
  const element = new Video();
  element.src = "/video/antigo.mp4";
  const page = new TrackedTarget(); page.hidden = false;
  const session = connectHeroVideo({ element, page, mobile: new Media(true), reduced: new Media(true), video: { mobile_path: "video/mobile.mp4", desktop_path: "video/desktop.mp4" }, publish() {} });
  assert.equal(element.src, "/video/mobile.mp4");
  assert.equal(element.playCalls, 0);
  session.dispose();
});

test("video: rejeicao de play apos dispose nao publica estado antigo", async () => {
  const v = videoFixture({ blocked: true });
  v.session.dispose();
  const count = v.history.length;
  await tick();
  assert.equal(v.history.length, count);
});
