/**
 * A mesma cena do scene.js, para celular, tablet e computador modesto.
 *
 * Lá cada pixel da tela procura o metal, passo a passo (bonito e caro). Aqui cada
 * peça é uma malha de esfera: os vértices andam até a superfície fundida e a placa
 * só pinta os pixels do metal. A luz do estúdio é desenhada uma vez, no começo, em
 * duas texturas (noite e dia). Só não há o reflexo de uma peça na outra.
 */
import { SHAPE, STUDIO, GRAIN, BACK, gpuOk } from "./scene.js";

const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aDir;
uniform int uPart;      // 0 peça principal, 1 segunda esfera, 2 a 5 gotas
uniform vec2 uView;     // tela em px
uniform vec2 uCenter;   // centro da cena em px, origem embaixo
uniform float uFocal, uCz;
${SHAPE}
out vec3 vP;
void main() {
  vec4 s = uPart == 0 ? (dot(aDir, uA1.xyz - uA0.xyz) > 0.0 ? uA1 : uA0) : uPart == 1 ? uB : uD[uPart - 2];
  float t = s.w;
  if (uK.x > 0.0 || uN > 0 || uWob > 0.001) {
    for (int i = 0; i < 7; i++) t -= clamp(map(s.xyz + aDir * t), -0.3, 0.3);
    t = clamp(t, s.w * 0.6, s.w + 0.5);
  }
  vP = s.xyz + aDir * t;
  float w = uCz - vP.z;
  gl_Position = vec4((uFocal * vP.xy + (uCenter - uView * 0.5) * w) / (uView * 0.5), w * 1.0004 - 0.2, w);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int; // uN também é lido no vértice, e as precisões precisam bater
in vec3 vP;
uniform float uCz, uGloss;
uniform vec4 uTurn;     // giro do estúdio: cos e sen dos dois eixos
uniform sampler2D uNight, uLight;
out vec4 o;
${SHAPE}${GRAIN}
// direção -> textura (octaedro aberto num quadrado)
vec2 oct(vec3 d) {
  d /= abs(d.x) + abs(d.y) + abs(d.z);
  vec2 q = d.z >= 0.0 ? d.xy : (1.0 - abs(d.yx)) * vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
  return q * 0.5 + 0.5;
}

// direção da superfície, acompanhando a mesma fusão do map()
void join(vec3 p, vec4 s, float k, inout float d, inout vec3 n) {
  vec3 q = p - s.xyz;
  float l = length(q), e = l - s.w, h = 0.5 * max(k - abs(d - e), 0.0) / max(k, 1e-4);
  n = mix(n, q / l, d < e ? h : 1.0 - h);
  d = min(d, e) - h * h * k;
}
vec3 normal(vec3 p) {
  vec3 pa = p - uA0.xyz, ba = uA1.xyz - uA0.xyz;
  vec3 q = pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  float l = length(q), d = l - uA0.w;
  vec3 n = q / l;
  if (uK.x > 0.0) join(p, uB, uK.x, d, n);
  for (int i = 0; i < uN; i++) join(p, uD[i], uK.y, d, n);
  if (uWob > 0.001) {
    vec3 f = vec3(7.0, 6.0, 6.5), a = f * p + vec3(2.6, -2.1, 1.7) * uT, s = sin(a), c = cos(a);
    n += uWob * 0.03 * f * vec3(c.x * s.y * s.z, s.x * c.y * s.z, s.x * s.y * c.z);
  }
  return normalize(n);
}
void main() {
  vec3 rd = normalize(vP - vec3(0.0, 0.0, uCz)), n = normal(vP);
  vec3 d = reflect(rd, n);
  d.xz = vec2(uTurn.x * d.x + uTurn.y * d.z, uTurn.x * d.z - uTurn.y * d.x);
  d.yz = vec2(uTurn.z * d.y + uTurn.w * d.z, uTurn.z * d.z - uTurn.w * d.y);
  vec2 q = oct(d);
  vec3 c = texture(uNight, q).rgb;
  if (uGloss > 0.0) c = mix(c, texture(uLight, q).rgb, uGloss);
  o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) * 0.018, 1.0);
}`;

// o estúdio inteiro numa textura, já com o tom final
const BAKE = `#version 300 es
precision highp float;
uniform float uSize;
out vec4 o;
${STUDIO}
void main() {
  vec2 q = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec3 d = vec3(q, 1.0 - abs(q.x) - abs(q.y));
  if (d.z < 0.0) d.xy = (1.0 - abs(d.yx)) * vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
  o = vec4(tone(studio(normalize(d)) * 0.9), 1.0);
}`;

const BG_VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0); }`;
const BG_FRAG = `#version 300 es
precision highp float;
uniform vec2 uCenter;
uniform float uFocal, uCz, uDpr;
out vec4 o;
${SHAPE}${GRAIN}${BACK}
void main() {
  vec2 uv = (gl_FragCoord.xy / uDpr - uCenter) / uFocal;
  o = vec4(back(uv, vec3(0.0, 0.0, uCz), normalize(vec3(uv, -1.0))) + (hash(gl_FragCoord.xy) - 0.5) * 0.018, 1.0);
}`;

function ballMesh(nu, nv) {
  const v = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const t = (j / nv) * Math.PI, p = (i / nu) * 2 * Math.PI;
    v.push(Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return { v, idx };
}

export function createLite(canvas, force) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !force });
  if (!gl || !gpuOk(gl, force)) return null;

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error("Cena leve:", gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    const loc = {}, ok = gl.getProgramParameter(p, gl.LINK_STATUS);
    if (!ok) console.error("Cena leve:", gl.getProgramInfoLog(p));
    return { p, ok, u: (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n))) };
  };
  const metal = program(VERT, FRAG), bg = program(BG_VERT, BG_FRAG), bake = program(BG_VERT, BAKE);
  if (!metal.ok || !bg.ok || !bake.ok) return null;

  const mesh = ({ v, idx }) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    return { vao, n: idx.length };
  };
  const big = mesh(ballMesh(60, 40)), small = mesh(ballMesh(28, 18)), empty = gl.createVertexArray();

  // desenha a luz do estúdio uma vez só
  const SIZE = 512, fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.bindVertexArray(empty);
  gl.viewport(0, 0, SIZE, SIZE);
  gl.useProgram(bake.p);
  gl.uniform1f(bake.u("uSize"), SIZE);
  gl.uniform2f(bake.u("uEnv"), 0, 0);
  for (const i of [0, 1]) { // 0 noite, 1 dia
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, SIZE, SIZE);
    for (const [k, v] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
    gl.uniform1f(bake.u("uGloss"), i);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  gl.useProgram(metal.p);
  gl.uniform1i(metal.u("uNight"), 0);
  gl.uniform1i(metal.u("uLight"), 1);

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  let dpr = 1;

  const common = (P, f) => {
    gl.useProgram(P.p);
    gl.uniform2f(P.u("uView"), f.w, f.h);
    gl.uniform2f(P.u("uCenter"), f.cx, f.h - f.cy);
    gl.uniform1f(P.u("uFocal"), f.focal);
    gl.uniform1f(P.u("uCz"), f.cz);
    gl.uniform4fv(P.u("uA0"), f.a0);
    gl.uniform4fv(P.u("uA1"), f.a1);
    gl.uniform1f(P.u("uT"), f.t % 600);
  };
  const put = (m, part) => {
    gl.bindVertexArray(m.vao);
    gl.uniform1i(metal.u("uPart"), part);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  };

  return {
    canvas, lite: true,
    resize(w, h, s) {
      dpr = s;
      canvas.width = Math.max(1, Math.round(w * s));
      canvas.height = Math.max(1, Math.round(h * s));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(f) {
      gl.clear(gl.DEPTH_BUFFER_BIT);

      common(metal, f);
      gl.uniform4fv(metal.u("uB"), f.b);
      gl.uniform4fv(metal.u("uD"), f.d);
      gl.uniform1i(metal.u("uN"), f.n);
      gl.uniform2f(metal.u("uK"), f.k, f.kd);
      gl.uniform1f(metal.u("uWob"), f.wob);
      gl.uniform1f(metal.u("uGloss"), f.gloss);
      gl.uniform4f(metal.u("uTurn"), Math.cos(f.envX), Math.sin(f.envX), Math.cos(f.envY), Math.sin(f.envY));
      put(big, 0);
      if (f.k > 0) put(big, 1);
      for (let i = 0; i < f.n; i++) put(small, 2 + i);

      // o fundo entra por último: só pinta onde não há metal
      common(bg, f);
      gl.uniform1f(bg.u("uDpr"), dpr);
      gl.uniform4fv(bg.u("uBound"), f.bound);
      gl.uniform1f(bg.u("uDay"), f.day);
      gl.uniform1f(bg.u("uShadow"), f.shadow);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    onLost(cb) { canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cb(); }); },
  };
}
