import { OVERLAY } from './palette.js';
import { KIND_DOT } from './atlas.js';
import { hexToRgb } from '../geometry/math.js';

/**
 * WebGL2 renderer: every phrase is one instanced quad sampling the shared
 * sprite atlas. Canvas 2D measured ~2 µs per drawImage (≈17 ms for 8 k
 * phrases on a mid-range laptop), so the text goes through the GPU here.
 *
 * Per organ, back to front:  body mesh (occluder) → phrases → additive glow.
 * Then particles, then bloom: scene FBO → ½ → ¼ → ⅛ dual-filter downsample →
 * composite to screen. Premultiplied alpha throughout.
 */

const STRIDE = 11; // x, y, cx, cy, w, h, alpha, u0, v0, uw, vh

const SPRITE_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPosDir;
layout(location=2) in vec3 aSizeA;
layout(location=3) in vec4 aUV;
uniform vec2 uRes;
out vec2 vUV;
out float vA;
void main() {
  vec2 c = aCorner * aSizeA.xy;
  vec2 p = aPosDir.xy + vec2(c.x * aPosDir.z - c.y * aPosDir.w, c.x * aPosDir.w + c.y * aPosDir.z);
  vec2 n = p / uRes * 2.0 - 1.0;
  gl_Position = vec4(n.x, -n.y, 0.0, 1.0);
  vUV = aUV.xy + (aCorner + 0.5) * aUV.zw;
  vA = aSizeA.z;
}`;

const SPRITE_FS = `#version 300 es
precision mediump float;
uniform sampler2D uTex;
in vec2 vUV;
in float vA;
out vec4 o;
void main() { o = texture(uTex, vUV, -0.65) * vA; }`;

const FILL_VS = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec3 aCol;
uniform vec2 uRes;
out vec3 vCol;
void main() {
  vCol = aCol;
  vec2 n = aPos / uRes * 2.0 - 1.0;
  gl_Position = vec4(n.x, -n.y, 0.0, 1.0);
}`;

const FILL_FS = `#version 300 es
precision mediump float;
uniform float uA;
in vec3 vCol;
out vec4 o;
void main() { o = vec4(vCol * uA, uA); }`;

const RADIAL_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
uniform vec2 uRes;
uniform vec3 uCircle;
out vec2 vP;
void main() {
  vP = aCorner * 2.0;
  vec2 p = uCircle.xy + aCorner * 2.0 * uCircle.z;
  vec2 n = p / uRes * 2.0 - 1.0;
  gl_Position = vec4(n.x, -n.y, 0.0, 1.0);
}`;

const RADIAL_FS = `#version 300 es
precision mediump float;
uniform vec4 uC0;
uniform vec4 uC1;
in vec2 vP;
out vec4 o;
void main() {
  float d = length(vP);
  vec4 c = d < 0.45 ? mix(uC0, uC1, d / 0.45) : mix(uC1, vec4(0.0), (d - 0.45) / 0.55);
  o = d < 1.0 ? c : vec4(0.0);
}`;

const QUAD_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
out vec2 vUV;
void main() { vUV = aCorner + 0.5; gl_Position = vec4(aCorner * 2.0, 0.0, 1.0); }`;

// dual-filter (Kawase) downsample
const DOWN_FS = `#version 300 es
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uTexel;
in vec2 vUV;
out vec4 o;
void main() {
  vec2 h = uTexel;
  vec4 s = texture(uTex, vUV) * 4.0;
  s += texture(uTex, vUV + vec2(-h.x, -h.y));
  s += texture(uTex, vUV + vec2( h.x, -h.y));
  s += texture(uTex, vUV + vec2(-h.x,  h.y));
  s += texture(uTex, vUV + vec2( h.x,  h.y));
  o = s / 8.0;
}`;

// bloom (shifted to lean toward the moon) + water reflection below the horizon
const COMPOSITE_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uB0;
uniform sampler2D uB1;
uniform sampler2D uB2;
uniform vec2 uT2;
uniform vec2 uK;
uniform vec2 uShift;
uniform vec2 uRes;
uniform vec4 uRefl;   // horizon y (px, top-down), squash k, alpha, time
uniform vec3 uWave;   // amplitude px, row frequency, dpr
uniform vec3 uTint;
uniform vec4 uRip[4]; // x, y, ring radius (px), strength
in vec2 vUV;
out vec4 o;
void main() {
  vec2 su = vUV - uShift;
  vec4 b2 = texture(uB2, su + vec2(-uT2.x, 0.0)) + texture(uB2, su + vec2(uT2.x, 0.0))
          + texture(uB2, su + vec2(0.0, -uT2.y)) + texture(uB2, su + vec2(0.0, uT2.y));
  vec4 c = texture(uScene, vUV) + texture(uB1, su) * uK.x + b2 * 0.25 * uK.y;
  vec2 px = vec2(vUV.x, 1.0 - vUV.y) * uRes;
  if (uRefl.z > 0.0 && px.y > uRefl.x) {
    float dy = px.y - uRefl.x;
    float depth = clamp(dy / max(1.0, uRes.y - uRefl.x), 0.0, 1.0);
    float rowF = uWave.y;
    // per-row sine displacement, stronger further from the horizon
    vec2 disp = vec2(
      sin(dy * rowF - uRefl.w * 1.5) * 0.65 + sin(dy * rowF * 2.37 + uRefl.w * 0.9 + px.x * 0.0035) * 0.35,
      0.0) * uWave.x * (0.35 + depth * 1.8);
    for (int i = 0; i < 4; i++) {
      vec4 r = uRip[i];
      if (r.w <= 0.0) continue;
      vec2 d = px - r.xy;
      d.y *= 3.6;
      float dist = length(d) + 0.001;
      float band = exp(-abs(dist - r.z) / (46.0 * uWave.z));
      float w = sin((dist - r.z) * 0.085 / uWave.z) * band * r.w;
      disp += d / dist * w * uWave.x * 3.0;
    }
    float sy = uRefl.x - (dy + disp.y) / uRefl.y;
    vec2 ruv = vec2((px.x + disp.x) / uRes.x, 1.0 - sy / uRes.y);
    vec4 rf = vec4(0.0);
    // blurring thin text averages its light away; the gain restores ~the lily's apparent brightness
    if (ruv.y > 0.0 && ruv.y < 1.0) rf = mix(texture(uB0, ruv), texture(uB1, ruv), 0.35) * 2.4;
    rf.rgb *= uTint;
    rf *= uRefl.z * (1.0 - 0.55 * smoothstep(0.35, 1.0, depth));
    c += rf * (1.0 - c.a);
  }
  o = min(c, vec4(1.0));
}`;

function compile(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

function rgba(css, a = 1) {
  // css is 'rgb(r,g,b)' or '#hex' or 'rgba(r,g,b,a)'
  let r, g, b, al = 1;
  if (css[0] === '#') [r, g, b] = hexToRgb(css);
  else {
    const m = css.match(/[\d.]+/g).map(Number);
    [r, g, b] = m;
    if (m.length > 3) al = m[3];
  }
  al *= a;
  return [(r / 255) * al, (g / 255) * al, (b / 255) * al, al];
}

export class GLRenderer {
  static create(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: false, powerPreference: 'high-performance',
    });
    if (!gl) return null;
    try {
      return new GLRenderer(canvas, gl);
    } catch (e) {
      console.warn('[lily] WebGL2 init failed, falling back to Canvas 2D', e);
      return null;
    }
  }

  constructor(canvas, gl) {
    this.canvas = canvas;
    this.gl = gl;
    this.kind = 'webgl2';
    this.drawn = 0;
    this.bloomMs = 0;
    this.init();
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init();
      if (this.atlas) this.setAtlas(this.atlas);
      if (this.w) this.resize(this.w, this.h);
    });
  }

  init() {
    const gl = this.gl;
    this.sprite = compile(gl, SPRITE_VS, SPRITE_FS);
    this.fill = compile(gl, FILL_VS, FILL_FS);
    this.radial = compile(gl, RADIAL_VS, RADIAL_FS);
    this.down = compile(gl, QUAD_VS, DOWN_FS);
    this.comp = compile(gl, QUAD_VS, COMPOSITE_FS);

    // unit quad (triangle strip)
    this.quadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);

    this.instVbo = gl.createBuffer();
    this.instCap = 0;
    this.inst = new Float32Array(0);

    this.spriteVao = gl.createVertexArray();
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instVbo);
    for (const loc of [1, 2, 3]) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindVertexArray(null);

    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.fillVbo = gl.createBuffer();
    this.fillVao = gl.createVertexArray();
    gl.bindVertexArray(this.fillVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fillVbo);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.bindVertexArray(null);
    this.fillData = new Float32Array(0);
    this.fillIbo = gl.createBuffer();
    this.fillIndexInfo = null;

    this.tex = gl.createTexture();
    this.fbos = [];
  }

  makeTarget(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, w, h };
  }

  resize(w, h) {
    const gl = this.gl;
    this.w = w;
    this.h = h;
    this.canvas.width = w;
    this.canvas.height = h;
    for (const t of this.fbos) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fb);
    }
    this.fbos = [this.makeTarget(w, h)];
    let bw = w, bh = h;
    for (let i = 0; i < 3; i++) {
      bw = Math.max(1, Math.ceil(bw / 2));
      bh = Math.max(1, Math.ceil(bh / 2));
      this.fbos.push(this.makeTarget(bw, bh));
    }
  }

  setAtlas(atlas) {
    const gl = this.gl;
    this.atlas = atlas;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // normalised rects
    const R = atlas.rects;
    const iw = 1 / atlas.canvas.width, ih = 1 / atlas.canvas.height;
    this.uv = new Float32Array(R.length);
    for (let i = 0; i < R.length; i += 6) {
      this.uv[i] = R[i] * iw;
      this.uv[i + 1] = R[i + 1] * ih;
      this.uv[i + 2] = R[i + 2] * iw;
      this.uv[i + 3] = R[i + 3] * ih;
      this.uv[i + 4] = R[i + 4];
      this.uv[i + 5] = R[i + 5];
    }
  }

  ensureInst(n) {
    if (n <= this.instCap) return;
    this.instCap = Math.ceil(n * 1.25);
    this.inst = new Float32Array(this.instCap * STRIDE);
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW);
  }

  /** Index buffers for every organ grid, concatenated; one shared VBO of positions. */
  ensureFill(organs) {
    if (this.fillIndexInfo && this.fillIndexInfo.n === organs.length) return;
    const idx = [];
    const info = { n: organs.length, map: new Map() };
    let vbase = 0;
    for (const o of organs) {
      const start = idx.length;
      for (let i = 0; i < o.S - 1; i++)
        for (let j = 0; j < o.V - 1; j++) {
          const a = i * o.V + j, b = a + 1, c = a + o.V, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      info.map.set(o, { start, count: idx.length - start, vbase });
      vbase += o.S * o.V;
    }
    info.verts = vbase;
    const gl = this.gl;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.fillIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    this.fillData = new Float32Array(vbase * 5);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fillVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.fillData.byteLength, gl.DYNAMIC_DRAW);
    this.fillIndexInfo = info;
  }

  draw(f) {
    if (this.lost) return;
    const gl = this.gl;
    const { I, theme, W, H } = f;
    const A = this.atlas, UV = this.uv, nL = A.nL, lodPx = A.lodPx;
    const quality = f.quality, fade = f.fade, easter = f.easter;
    const organs = f.organs;
    const pc = f.particles ? f.particles.list : [];
    // worst case: every instance glows + particles
    this.ensureInst(I.n * 2 + pc.length + 8);
    this.ensureFill(organs);
    const D = this.inst;
    let w = 0; // write cursor (instances)
    let drawn = 0;

    const put = (x, y, c, s, ww, hh, a, ri) => {
      const o = w * STRIDE;
      D[o] = x; D[o + 1] = y; D[o + 2] = c; D[o + 3] = s;
      D[o + 4] = ww; D[o + 5] = hh; D[o + 6] = a;
      D[o + 7] = UV[ri]; D[o + 8] = UV[ri + 1]; D[o + 9] = UV[ri + 2]; D[o + 10] = UV[ri + 3];
      w++;
    };

    // ── build instance data per organ ───────────────────────────────────────
    const ranges = [];
    const glowIdx = this.glowIdx && this.glowIdx.length >= I.n ? this.glowIdx : (this.glowIdx = new Int32Array(I.n));
    for (const o of organs) {
      const r = { o, start: w, count: 0, gStart: 0, gCount: 0 };
      ranges.push(r);
      if (o.end <= o.start || o.alpha < 0.004) continue;
      let ng = 0;
      for (let k = o.start, e = o.end; k < e; k++) {
        if (I.rank[k] > quality) continue;
        let a = I.alpha[k] * fade;
        if (a < 0.012) continue;
        const sz = I.sizePx[k];
        const x = I.x[k], y = I.y[k];
        const m = sz * 9;
        if (x < -m || y < -m || x > W + m || y > H + m) continue;
        let l = 0;
        while (l < nL - 1 && lodPx[l] < sz * 0.85) l++;
        const ri = ((I.color[k] * 3 + I.kind[k]) * nL + l) * 6;
        put(x, y, I.cx[k], I.cy[k], sz * UV[ri + 4], sz * UV[ri + 5], a > 1 ? 1 : a, ri);
        if (I.glow[k] > 0.03 || easter > 0.01) glowIdx[ng++] = k;
      }
      r.count = w - r.start;
      drawn += r.count;
      r.gStart = w;
      for (let q = 0; q < ng; q++) {
        const k = glowIdx[q];
        const g = I.glow[k];
        const sz = I.sizePx[k] * (1 + g * 0.08);
        let l = 0;
        while (l < nL - 1 && lodPx[l] < sz * 0.85) l++;
        let col = OVERLAY.pink, ga = g * 0.85;
        if (easter > g) {
          col = OVERLAY.roseGold;
          ga = easter * 0.7;
        }
        const ri = ((col * 3 + I.kind[k]) * nL + l) * 6;
        const a = Math.min(1, ga * fade * Math.min(1, I.alpha[k] * 1.6 + 0.2));
        put(I.x[k], I.y[k], I.cx[k], I.cy[k], sz * UV[ri + 4], sz * UV[ri + 5], a, ri);
      }
      r.gCount = w - r.gStart;
    }
    this.drawn = drawn;

    // particles: normal pass then glow pass
    const pr = { nStart: w, nCount: 0, gStart: 0, gCount: 0 };
    if (pc.length) {
      const { zoom, offX, offY, dpr } = f.view;
      for (let pass = 0; pass < 2; pass++) {
        if (pass === 1) {
          pr.nCount = w - pr.nStart;
          pr.gStart = w;
        }
        for (const p of pc) {
          const glowy = p.kind === KIND_DOT || p.glowy;
          if ((pass === 1) !== !!glowy) continue;
          const a = p.alpha * fade;
          if (a < 0.01) continue;
          const sz = p.size * zoom * dpr;
          let l = 0;
          while (l < nL - 1 && lodPx[l] < sz * 0.85) l++;
          const ri = ((p.color * 3 + p.kind) * nL + l) * 6;
          put((p.x * zoom + offX) * dpr, (p.y * zoom + offY) * dpr, Math.cos(p.rot), Math.sin(p.rot), sz * UV[ri + 4], sz * UV[ri + 5], a > 1 ? 1 : a, ri);
        }
      }
      pr.gCount = w - pr.gStart;
    } else pr.nCount = 0;

    gl.bindBuffer(gl.ARRAY_BUFFER, this.instVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, w * STRIDE);

    // organ body meshes
    const FI = this.fillIndexInfo;
    const FD = this.fillData;
    for (const o of organs) {
      const vb = FI.map.get(o).vbase * 5;
      const px = o.px, py = o.py, bc = o.bodyRgb;
      for (let k = 0, n = px.length; k < n; k++) {
        const q = vb + k * 5;
        FD[q] = px[k];
        FD[q + 1] = py[k];
        FD[q + 2] = bc[k * 3];
        FD[q + 3] = bc[k * 3 + 1];
        FD[q + 4] = bc[k * 3 + 2];
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fillVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, FD);

    // ── render ──────────────────────────────────────────────────────────────
    const bloom = theme.bloom > 0 && quality > 0.72 && !f.noBloom;
    const post = bloom || !!f.reflection;
    const target = this.fbos[0];
    gl.bindFramebuffer(gl.FRAMEBUFFER, post ? target.fb : null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    const additive = theme.glowOp === 'lighter';
    const normal = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const glowBlend = () => (additive ? gl.blendFunc(gl.ONE, gl.ONE) : normal());

    let layer = -1;
    for (const r of ranges) {
      const o = r.o;
      if (o.layer !== layer) {
        layer = o.layer;
        if (layer === 3 && f.throat) this.drawThroat(f.throat, theme, W, H);
      }
      if (o.end <= o.start || o.alpha < 0.004) continue;
      const fa = o.fillAlpha * o.alpha * o.assembled * fade;
      if (fa > 0.01) {
        normal();
        gl.useProgram(this.fill.p);
        gl.uniform2f(this.fill.u.uRes, W, H);
        gl.uniform1f(this.fill.u.uA, fa);
        gl.bindVertexArray(this.fillVao);
        const fi = FI.map.get(o);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.fillVbo);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, fi.vbase * 20);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, fi.vbase * 20 + 8);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.fillIbo);
        gl.drawElements(gl.TRIANGLES, fi.count, gl.UNSIGNED_SHORT, fi.start * 2);
      }
      if (r.count) {
        normal();
        this.drawSprites(r.start, r.count, W, H);
      }
      if (r.gCount) {
        glowBlend();
        this.drawSprites(r.gStart, r.gCount, W, H);
      }
    }
    if (pr.nCount) {
      normal();
      this.drawSprites(pr.nStart, pr.nCount, W, H);
    }
    if (pr.gCount) {
      glowBlend();
      this.drawSprites(pr.gStart, pr.gCount, W, H);
    }

    const tb = performance.now();
    if (post) this.post(bloom ? theme.bloom * fade : 0, W, H, f);
    this.bloomMs = performance.now() - tb;
    gl.bindVertexArray(null);
  }

  drawSprites(start, count, W, H) {
    const gl = this.gl;
    gl.useProgram(this.sprite.p);
    gl.uniform2f(this.sprite.u.uRes, W, H);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(this.sprite.u.uTex, 0);
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instVbo);
    const B = STRIDE * 4, off = start * B;
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, B, off);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, B, off + 16);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, B, off + 28);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  drawThroat(t, theme, W, H) {
    if (t.alpha < 0.01) return;
    const gl = this.gl;
    gl.useProgram(this.radial.p);
    gl.uniform2f(this.radial.u.uRes, W, H);
    gl.uniform3f(this.radial.u.uCircle, t.x, t.y, t.r);
    gl.uniform4fv(this.radial.u.uC0, rgba(theme.throat[0], t.alpha));
    gl.uniform4fv(this.radial.u.uC1, rgba(theme.throat[1], t.alpha));
    if (theme.dark) gl.blendFunc(gl.ONE, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  post(strength, W, H, f) {
    const gl = this.gl;
    const [scene, b1, b2, b3] = this.fbos;
    gl.disable(gl.BLEND);
    gl.useProgram(this.down.p);
    gl.bindVertexArray(this.quadVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.down.u.uTex, 0);
    let src = scene;
    for (const dst of [b1, b2, b3]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform2f(this.down.u.uTexel, 1 / src.w, 1 / src.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      src = dst;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.comp.p);
    const u = this.comp.u;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, scene.tex);
    gl.uniform1i(u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b2.tex);
    gl.uniform1i(u.uB1, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, b3.tex);
    gl.uniform1i(u.uB2, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, b1.tex);
    gl.uniform1i(u.uB0, 3);
    gl.uniform2f(u.uT2, 1 / b3.w, 1 / b3.h);
    gl.uniform2f(u.uK, strength * 0.45, strength);
    const sh = f.bloomShift || [0, 0];
    gl.uniform2f(u.uShift, sh[0] / W, -sh[1] / H);
    gl.uniform2f(u.uRes, W, H);
    const R = f.reflection;
    if (R) {
      gl.uniform4f(u.uRefl, R.hz, R.k, R.alpha, R.t);
      gl.uniform3f(u.uWave, R.amp, R.freq, R.dpr);
      gl.uniform3fv(u.uTint, R.tint);
      gl.uniform4fv(u['uRip[0]'], R.ripples);
    } else gl.uniform4f(u.uRefl, 0, 1, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
  }
}

