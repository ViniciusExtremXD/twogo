/**
 * O roteiro: a rolagem (0 a 1) conduz câmera, luz, metal e textos.
 *
 *  0.00–0.15  abertura   duas esferas giram uma em volta da outra (two)
 *  0.15–0.34  encontro   as duas se fundem em uma
 *  0.37–0.57  mergulho   a câmera entra no metal, a noite vira dia e ela volta
 *  0.53–0.75  serviços   quatro gotas saem do metal e cada serviço devolve uma
 *  0.768      médicos    o filme segura enquanto a fileira de fotos passa; a esfera rola embaixo dela
 *  0.77–0.90  final      a esfera voa e pousa como o ponto de "twogo."
 *
 * A velocidade da rolagem estica o metal (go); parado, ele volta a ser esfera.
 */
import { createScene } from "./scene.js";
import { createLite } from "./scene-lite.js";

const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const stacked = matchMedia("(max-width: 860px) and (orientation: portrait)"); // metal em cima, texto embaixo
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (t) => 4 * t * (1 - t);

const R0 = 0.6;    // raio de cada esfera na abertura
const RM = 0.7;    // raio da esfera fundida
const SERVICE_AT = [0.61, 0.642, 0.674, 0.706];

// a fileira dos médicos entra como uma pausa no filme: p fica parado em HOLD e u vai de 0 a 1
const HOLD = 0.768, PEOPLE = 0.24, LENGTH = 1 + PEOPLE;
const split = (raw) => {
  const x = raw * LENGTH;
  return x < HOLD ? [x, 0] : x < HOLD + PEOPLE ? [HOLD, (x - HOLD) / PEOPLE] : [x - PEOPLE, 1];
};
const pageOf = (go) => (go === "medicos" ? HOLD + PEOPLE / 2 : Number(go) <= HOLD ? Number(go) : Number(go) + PEOPLE) / LENGTH;

function start(force) {
  // celular e tablet usam a cena leve; o computador começa na completa e troca se não acompanhar
  const light = innerWidth <= 860 || matchMedia("(pointer: coarse)").matches;
  let scene = (light ? createLite : createScene)(document.querySelector(".scene"), force);
  if (!scene) return false; // sem WebGL2 ou sem placa de vídeo: fica a versão empilhada

  root.classList.add("is-live");
  const chapters = $$(".chapter").map((el) => ({
    el,
    in: el.dataset.in.split(" ").map(Number),
    out: el.dataset.out.split(" ").map(Number),
    clock: el.dataset.clock === "u",
    shift: !el.matches(".chapter--end, .chapter--people"),
  }));
  const services = $$(".services li");
  const steps = $$(".steps button");
  const dot = document.querySelector(".dot");
  const people = document.querySelector(".people"), track = document.querySelector(".track");
  const bar = document.querySelector(".bar i");

  const S = { w: 1, h: 1, range: 1, wide: true, raw: 0, p: 0, u: 0, travel: 0, floor: 0, v: 0, t: 0, scale: 1, mx: 0, my: 0, tmx: 0, tmy: 0, dot: null, visible: true };
  const d = new Float32Array(16);

  // ---------- medidas ----------
  function measure() {
    S.w = innerWidth;
    S.h = scene.canvas.clientHeight || innerHeight;
    S.wide = !stacked.matches;
    S.range = Math.max(1, document.body.scrollHeight - S.h);
    const r = dot.getBoundingClientRect();
    S.dot = { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
    const a = people.firstElementChild, z = people.lastElementChild, pad = parseFloat(getComputedStyle(people).paddingLeft);
    S.travel = Math.max(0, z.offsetLeft + z.offsetWidth - a.offsetLeft - (S.w - 2 * pad));
    S.floor = track.getBoundingClientRect().top;
  }
  // no celular a barra do navegador some e volta: só refaz a tela quando o tamanho muda de verdade
  let sized = "";
  function resize() {
    measure();
    const now = `${S.w}x${S.h}`;
    if (now !== sized) { sized = now; scene.resize(S.w, S.h, S.scale); }
  }
  S.scale = Math.min(devicePixelRatio || 1, scene.lite ? 2 : 1.5);
  resize();
  addEventListener("resize", resize);
  document.fonts?.ready.then(measure);
  // as fotos já entram carregadas no filme, sem atrasar a abertura
  const photos = () => people.querySelectorAll("img").forEach((i) => { i.loading = "eager"; });
  if (document.readyState === "complete") photos(); else addEventListener("load", photos, { once: true });

  const progress = () => clamp(scrollY / S.range);
  S.raw = progress();
  [S.p, S.u] = split(S.raw);

  // ---------- navegação ----------
  $$("[data-go]").forEach((el) => el.addEventListener("click", (e) => {
    e.preventDefault();
    scrollTo({ top: pageOf(el.dataset.go) * S.range, behavior: "smooth" });
  }));
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    S.tmx = e.clientX / S.w - 0.5;
    S.tmy = e.clientY / S.h - 0.5;
  }, { passive: true });

  // ---------- textos ----------
  function texts(p, u) {
    for (const c of chapters) {
      const x = c.clock ? u : p;
      const a = ramp(x, c.in[0], c.in[1]) || (c.in[0] < 0 ? 1 : 0);
      const z = ramp(x, c.out[0], c.out[1]);
      const o = a * (1 - z);
      c.el.style.visibility = o > 0.01 ? "visible" : "hidden";
      c.el.style.opacity = o.toFixed(3);
      c.el.inert = o < 0.5;
      if (c.shift) c.el.style.transform = `translate3d(0, ${((1 - a) * 46 - z * 46).toFixed(1)}px, 0)`;
    }
    services.forEach((li, i) => li.style.setProperty("--on", ramp(p, SERVICE_AT[i] - 0.012, SERVICE_AT[i] + 0.014).toFixed(3)));
    people.style.setProperty("--x", `${(-S.travel * clamp((u - 0.16) / 0.64)).toFixed(1)}px`);
    bar.style.setProperty("--p", S.raw.toFixed(4));
    const step = p < 0.17 ? 0 : p < 0.47 ? 1 : u < 0.05 ? 2 : u < 1 ? 3 : 4;
    steps.forEach((b, i) => b.setAttribute("aria-current", i === step));
    root.classList.toggle("is-day", p > 0.472);
    root.classList.toggle("is-moving", p > 0.012);
  }

  // ---------- cena ----------
  function compose(p, u, t) {
    const { w, h, wide } = S;
    const focal = h / (2 * Math.tan(Math.PI / 10)); // campo de visão de 36°
    const fit = (extent, px) => (extent * focal) / px;
    const size = wide ? Math.min(0.265 * w, 0.40 * h) : Math.min(0.43 * w, 0.228 * h);

    const merge = ramp(p, 0.15, 0.34);
    const dive = ramp(p, 0.37, 0.455), rise = ramp(p, 0.49, 0.575);
    const inside = dive * (1 - rise);
    const fly = ramp(p, 0.77, 0.895);

    // câmera
    const czOpen = fit(1.36, size) * mix(1.04, 0.9, ramp(p, 0, 0.34));
    const czServ = fit(1.5, size * (wide ? 0.92 : 1));
    let cz = mix(czOpen, czServ, rise);
    cz = mix(cz, 1.12, inside);
    // médicos: a esfera encolhe e rola embaixo da fileira, da esquerda para a direita
    const roll = ramp(u, 0, 0.12), ball = Math.min(0.062 * h, 0.085 * w);
    cz = mix(cz, fit(RM + 0.088, ball), roll);

    // onde a cena fica na tela
    const open = wide ? [0.70 * w, 0.5 * h] : [0.5 * w, 0.325 * h];
    const serv = wide ? [0.275 * w, 0.5 * h] : [0.5 * w, 0.27 * h];
    let cx = mix(open[0], serv[0], rise), cy = mix(open[1], serv[1], rise);
    cx = mix(cx, mix(0.1 * w, 0.9 * w, clamp((u - 0.06) / 0.9)), roll);
    cy = mix(cy, S.floor - ball * 1.43, roll);
    cx = mix(cx, w / 2, Math.max(inside, fly));
    cy = mix(cy, h / 2, Math.max(inside, fly));

    // as duas esferas (two)
    const ang = 0.42 + 0.5 * Math.sin(t * 0.45) + p * 8; // balança, sem uma esconder a outra
    const sep = (0.74 + 0.07 * Math.sin(t * 0.9)) * (1 - merge);
    const orb = [Math.cos(ang) * sep, Math.sin(ang) * sep * 0.34, Math.sin(ang) * sep * 0.94];
    const k = mix(0.2, 0.22, merge) + 0.36 * bump(merge);
    const bob = Math.sin(t * 0.8) * 0.035 * (1 - fly);

    // gotas: saem do metal depois do mergulho e voltam uma a uma
    const out = ramp(p, 0.545, 0.605);
    let eaten = 0, n = 0;
    for (let i = 0; i < 4; i++) {
      const a = ramp(p, SERVICE_AT[i] - 0.005, SERVICE_AT[i] + 0.03);
      eaten += a;
      const f = i * Math.PI / 2 + t * 0.3 + p * 9, rad = 1.22 * out * (1 - a);
      d[i * 4] = Math.cos(f) * rad;
      d[i * 4 + 1] = Math.sin(f) * rad * 0.62 + Math.sin(t * 0.7 + i * 2.1) * 0.06 * out * (1 - a);
      d[i * 4 + 2] = Math.sin(f) * rad * 0.55;
      d[i * 4 + 3] = mix(0.2, 0.06, a);
    }

    // esfera principal, até virar o ponto final
    const target = [(S.dot.x - cx) / focal * cz, (cy - S.dot.y) / focal * cz, 0];
    const rDot = (S.dot.r / focal) * cz;
    let r = mix(mix(R0, RM, merge), RM + 0.022 * eaten, rise);
    r = mix(r, rDot, fly);
    const m = [0, 1, 2].map((i) => mix(orb[i], target[i], fly));
    m[1] += bob + Math.sin(fly * Math.PI) * 0.5;

    // esticada pela velocidade (go), com volume mais ou menos constante
    const lean = Math.min(Math.abs(S.v) * 1.15, 0.5) * mix(0.35, 1, merge) * (1 - inside);
    const half = lean * r / RM;
    r /= Math.sqrt(1 + 0.75 * (half / r));
    const dir = fly > 0 ? [0.86, -0.5, 0] : [0.97, 0.2, 0.12];

    const b = merge >= 1 ? [m[0], m[1], m[2], r] : [-orb[0], -orb[1] + bob, -orb[2], R0];
    // só vão para a placa as gotas que encostam na superfície ou já saíram dela
    const kd = 0.2 * (1 - fly) * (p > 0.53 ? 1 : 0);
    for (let i = 0; i < 4; i++) {
      const g = d.slice(i * 4, i * 4 + 4);
      if (!kd || Math.hypot(g[0], g[1], g[2]) + g[3] + kd < r) continue;
      for (let j = 0; j < 3; j++) g[j] += m[j];
      d.set(g, n++ * 4);
    }

    // volume que envolve tudo, para o shader pular o fundo
    let bound = half + r;
    bound = Math.max(bound, Math.hypot(b[0] - m[0], b[1] - m[1], b[2] - m[2]) + b[3]);
    if (out > 0) bound = Math.max(bound, 1.22 * out * 1.05 + 0.26);
    bound += 0.12 * Math.max(k, 0.2);

    return {
      w, h, cx, cy, focal, cz, t,
      a0: [m[0] - dir[0] * half, m[1] - dir[1] * half, m[2] - dir[2] * half, r],
      a1: [m[0] + dir[0] * half, m[1] + dir[1] * half, m[2] + dir[2] * half, r],
      b, d, n, k: merge >= 1 ? 0 : k, kd,
      bound: [m[0], m[1], m[2], bound],
      day: ramp(p, 0.455, 0.49),
      gloss: ramp(p, 0.455, 0.49) * (1 - ramp(p, 0.495, 0.56)), // clarão no mergulho; fora dele, cromo escuro
      wob: bump(merge) * 1.1 + inside * 0.35,
      envX: S.mx * 0.9 + p * 1.6 - rise * 0.9 + u * 5, envY: S.my * 0.5,
      shadow: rise * (1 - fly),
      bounce: S.w > 860,
    };
  }

  // ---------- quadro ----------
  let last = 0, slow = 0, raf = 0;
  function frame(now) {
    raf = 0;
    if (document.hidden) return;
    const ms = last ? now - last : 16, dt = Math.min(0.05, ms / 1000);
    last = now;
    S.t += dt;

    // qualidade adaptativa: baixa a resolução se o aparelho não acompanhar
    if (ms > 27) slow += ms > 120 ? 6 : 1; else slow = Math.max(0, slow - 0.5);
    if (slow > 18 && S.scale > 0.5) {
      slow = 0;
      S.scale *= 0.82;
      if (!scene.lite && S.scale < 0.85) swap(); // o computador não acompanha: passa para a cena leve
      scene.resize(S.w, S.h, S.scale);
    }

    const prev = S.raw, to = progress();
    S.raw += (to - S.raw) * (1 - Math.exp(-dt * (light ? 9 : 5.5))); // no dedo, resposta mais direta
    if (Math.abs(to - S.raw) < 0.00005) S.raw = to;
    [S.p, S.u] = split(S.raw);
    S.v += ((S.raw - prev) * LENGTH / dt - S.v) * (1 - Math.exp(-dt * 9));
    S.mx += (S.tmx - S.mx) * (1 - Math.exp(-dt * 3));
    S.my += (S.tmy - S.my) * (1 - Math.exp(-dt * 3));

    texts(S.p, S.u);
    scene.draw(compose(S.p, S.u, S.t));
    root.classList.add("is-ready");
    raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  document.addEventListener("visibilitychange", wake);
  const lost = () => { cancelAnimationFrame(raf); raf = -1; root.classList.remove("is-live", "is-ready", "is-day"); };
  scene.onLost(lost);
  function swap() {
    const old = scene.canvas, next = old.cloneNode();
    const lite = createLite(next, true);
    if (!lite) return;
    old.replaceWith(next);
    scene = lite;
    S.scale = Math.min(devicePixelRatio || 1, 1.5);
    lite.onLost(lost);
  }
  wake();
  return true;
}

// Quem desliga animações ou não tem placa de vídeo vê a versão parada, com um botão para ligar o filme.
const KEY = "twogo-movimento";
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const asked = saved() === "1" || /[?&]movimento=1/.test(location.search);
if (!((asked || !reduced.matches) && start(asked)) && window.WebGL2RenderingContext) {
  const b = document.querySelector(".motion");
  b.hidden = false;
  b.addEventListener("click", () => {
    try { localStorage.setItem(KEY, "1"); } catch { /* navegação privada */ }
    b.hidden = true;
    scrollTo(0, 0);
    start(true);
  });
}
