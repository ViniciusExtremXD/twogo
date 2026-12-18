/**
 * A cena: metal líquido em WebGL2 puro, sem bibliotecas.
 *
 * Um fragment shader traça por pixel uma "gota" principal (cápsula, que estica
 * com a velocidade da rolagem), a segunda esfera e quatro gotas menores, todas
 * fundidas por smooth-min. O cromado reflete um estúdio procedural (softbox no
 * teto e duas faixas laterais), que vira de noite para dia no mergulho.
 *
 * O shader não sabe nada de roteiro: quem move as peças é o main.js.
 */

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// ---------- GLSL que esta cena divide com a leve (scene-lite.js) ----------

// a forma: peças fundidas por smooth-min
export const SHAPE = `
uniform vec4 uA0, uA1;  // cápsula principal: ponta a (xyz, raio) e ponta b
uniform vec4 uB;        // segunda esfera
uniform vec4 uD[4];     // gotas
uniform int uN;         // quantas gotas estão fora do metal
uniform vec2 uK;        // fusão: A com B, gotas
uniform float uWob;     // ondulação na fusão
uniform float uT;
float smin(float a, float b, float k) {
  if (k < 1e-4) return min(a, b);
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float cap(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
float map(vec3 p) {
  float d = cap(p, uA0.xyz, uA1.xyz, uA0.w);
  if (uK.x > 0.0) d = smin(d, length(p - uB.xyz) - uB.w, uK.x);
  for (int i = 0; i < uN; i++) d = smin(d, length(p - uD[i].xyz) - uD[i].w, uK.y);
  if (uWob > 0.001) d += uWob * 0.03 * sin(7.0 * p.x + uT * 2.6) * sin(6.0 * p.y - uT * 2.1) * sin(6.5 * p.z + uT * 1.7);
  return d;
}
`;

// a luz: estúdio procedural visto pelo reflexo
export const STUDIO = `
uniform float uGloss;   // reflexo: 0 cromo escuro, 1 cromo claro
uniform vec2 uEnv;      // gira o estúdio com o mouse
// luz retangular do estúdio, vista pela direção do reflexo
float box(vec3 d, vec3 t, vec2 s, float soft) {
  float f = dot(d, t);
  if (f <= 0.0) return 0.0;
  vec3 u = normalize(cross(vec3(0.0, 1.0, 0.01), t)), v = cross(t, u);
  vec2 q = abs(vec2(dot(d, u), dot(d, v)) / f) - s;
  return (1.0 - smoothstep(-soft, soft, q.x)) * (1.0 - smoothstep(-soft, soft, q.y));
}
vec3 studio(vec3 d) {
  float cy = cos(uEnv.x), sy = sin(uEnv.x), cx = cos(uEnv.y), sx = sin(uEnv.y);
  d.xz = mat2(cy, -sy, sy, cy) * d.xz;
  d.yz = mat2(cx, -sx, sx, cx) * d.yz;
  float top = box(d, normalize(vec3(-0.30, 0.90, 0.32)), vec2(0.95, 0.42), 0.10);
  float right = box(d, normalize(vec3(0.95, 0.06, 0.30)), vec2(0.16, 1.15), 0.05);
  float left = box(d, normalize(vec3(-0.88, -0.10, 0.10)), vec2(0.07, 1.00), 0.04);
  float low = box(d, normalize(vec3(0.25, -0.75, 0.60)), vec2(0.60, 0.10), 0.08);
  float up = smoothstep(-1.0, 1.0, d.y);

  // noite: degradê largo no teto e um brilho de horizonte, para o metal não virar vidro preto
  vec3 night = vec3(0.008) + vec3(0.15, 0.152, 0.16) * pow(up, 2.6);
  night += vec3(0.34, 0.33, 0.32) * exp(-pow((d.y + 0.10) * 7.0, 2.0)) * smoothstep(0.9, -0.7, d.z);
  night += vec3(0.10, 0.085, 0.07) * smoothstep(-0.25, -0.95, d.y);
  night += top * vec3(1.55, 1.50, 1.42) + right * vec3(1.35, 1.08, 0.86) + left * vec3(0.75, 0.78, 0.82) + low * 0.16;
  // estúdio claro: fundo infinito branco com bandeiras pretas para desenhar o cromado
  vec3 day = mix(vec3(0.30, 0.29, 0.28), vec3(1.25, 1.24, 1.21), smoothstep(-0.75, 0.35, d.y));
  day = mix(day, vec3(0.07, 0.07, 0.075), smoothstep(0.30, 0.88, d.z) * smoothstep(0.75, 0.15, abs(d.y + 0.05)) * 0.94); // a sala escura atrás da câmera
  day = mix(day, vec3(0.02), smoothstep(0.16, 0.0, abs(d.y + 0.16)) * smoothstep(-0.95, 0.1, d.z)); // linha do chão
  day = mix(day, vec3(0.16, 0.16, 0.165), smoothstep(-0.80, -0.975, d.z) * 0.8); // contorno
  day = mix(day, vec3(1.5, 1.46, 1.38), right);
  day = mix(day, vec3(1.3), left);
  day += top * 0.9;
  return mix(night, day, uGloss);
}
vec3 tone(vec3 c) {
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); // ACES aproximado
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;

// grão sem seno, barato no celular
export const GRAIN = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx + fract(uT) * 61.0) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;

// o fundo: papel claro ou preto de estúdio, com um respiro de luz atrás da peça e a sombra no chão
export const BACK = `
uniform vec4 uBound;    // esfera que envolve tudo
uniform float uDay;     // fundo: 0 noite, 1 dia
uniform float uShadow;
vec3 back(vec2 uv, vec3 ro, vec3 rd) {
  vec2 g = uv - uBound.xy / max(uCz, 0.01);
  float glow = exp(-dot(g, g) * 5.0);
  vec3 bg = mix(vec3(0.043, 0.043, 0.047) + glow * 0.045, vec3(0.945, 0.937, 0.918) + glow * 0.03, uDay);
  if (rd.y < -0.001 && uShadow > 0.001) {
    vec3 c = (uA0.xyz + uA1.xyz) * 0.5;
    float fy = c.y - uA0.w - 0.34, s = uA0.w * 1.15 + length(uA1.xyz - uA0.xyz) * 0.5;
    vec3 q = ro + rd * (fy / rd.y) - c;
    bg *= 1.0 - uShadow * 0.34 * exp(-dot(q.xz, q.xz) / (s * s));
  }
  return bg;
}
`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uCenter;   // onde a origem da cena cai na tela (px, origem embaixo)
uniform float uFocal;   // distância focal em px
uniform float uCz;      // distância da câmera
uniform float uBounce;  // 1: reflexo de uma peça na outra
out vec4 o;
${SHAPE}${STUDIO}${GRAIN}${BACK}
vec3 nrm(vec3 p) {
  vec2 e = vec2(1.0, -1.0) * 0.0012;
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

vec3 shade(vec3 p, vec3 rd) {
  vec3 n = nrm(p), r = reflect(rd, n);
  vec3 c;
  bool hit = false;
  if (uBounce > 0.5) {
    float t = 0.03;
    for (int i = 0; i < 22; i++) {
      float d = map(p + n * 0.004 + r * t);
      if (d < 0.004) { hit = true; break; }
      t += d;
      if (t > 4.0) break;
    }
    if (hit) { vec3 q = p + r * t; c = studio(reflect(r, nrm(q))) * 0.82; }
  }
  if (!hit) c = studio(r);
  float f = pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
  c *= mix(0.88, 1.0, f);
  return tone(c);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uCenter) / uFocal;
  vec3 ro = vec3(0.0, 0.0, uCz), rd = normalize(vec3(uv, -1.0));

  vec3 bg = back(uv, ro, rd);
  vec3 col = bg;

  vec3 oc = ro - uBound.xyz;
  float b = dot(oc, rd), h = b * b - dot(oc, oc) + uBound.w * uBound.w;
  if (h > 0.0) {
    float sq = sqrt(h), t = max(-b - sq, 0.0), tEnd = -b + sq;
    float px = 1.2 / uFocal, best = 1e9, tBest = t;
    bool hit = false;
    for (int i = 0; i < 72; i++) {
      float d = map(ro + rd * t);
      float k = d / max(t, 1e-3);
      if (k < best) { best = k; tBest = t; }
      if (d < 0.0006 * t) { hit = true; break; }
      t += d * 0.92;
      if (t > tEnd) break;
    }
    float a = hit ? 1.0 : 1.0 - smoothstep(0.0, px, best); // borda suave de 1 px
    if (a > 0.0) col = mix(bg, shade(ro + rd * (hit ? t : tBest), rd), a);
  }
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.018; // grão leve, evita faixas no degradê
  o = vec4(col, 1.0);
}`;

// nem todo navegador avisa que está desenhando pelo processador: confere pelo nome da placa
export function gpuOk(gl, force) {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return force || !/swiftshader|llvmpipe|software|basic render/i.test(gpu);
}

// force: aceita até desenho sem placa de vídeo (lento), quando a pessoa pede o filme
export function createScene(canvas, force) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !force });
  if (!gl || !gpuOk(gl, force)) return null;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("Cena 3D:", gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  const U = {};
  for (const n of ["uCenter", "uFocal", "uCz", "uA0", "uA1", "uB", "uD", "uN", "uK", "uBound", "uDay", "uGloss", "uWob", "uT", "uEnv", "uShadow", "uBounce"]) {
    U[n] = gl.getUniformLocation(prog, n);
  }

  let scale = 1;
  return {
    canvas,
    resize(w, h, s) {
      scale = s;
      canvas.width = Math.max(1, Math.round(w * s));
      canvas.height = Math.max(1, Math.round(h * s));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(f) {
      gl.uniform2f(U.uCenter, f.cx * scale, (f.h - f.cy) * scale);
      gl.uniform1f(U.uFocal, f.focal * scale);
      gl.uniform1f(U.uCz, f.cz);
      gl.uniform4fv(U.uA0, f.a0);
      gl.uniform4fv(U.uA1, f.a1);
      gl.uniform4fv(U.uB, f.b);
      gl.uniform4fv(U.uD, f.d);
      gl.uniform1i(U.uN, f.n);
      gl.uniform2f(U.uK, f.k, f.kd);
      gl.uniform4fv(U.uBound, f.bound);
      gl.uniform1f(U.uDay, f.day);
      gl.uniform1f(U.uGloss, f.gloss);
      gl.uniform1f(U.uWob, f.wob);
      gl.uniform1f(U.uT, f.t % 600);
      gl.uniform2f(U.uEnv, f.envX, f.envY);
      gl.uniform1f(U.uShadow, f.shadow);
      gl.uniform1f(U.uBounce, f.bounce ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    onLost(cb) { canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cb(); }); },
  };
}
