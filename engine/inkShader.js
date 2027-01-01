/**
 * InkPulse Desk — Procedural WebGL Ink-Wash Diffusion & Ripple Shader Engine
 * Zero dependencies. Renders Xuan-paper (#FBF9F4) ink diffusion with multi-octave
 * domain-warped FBM, focus-progress ink expansion, and interactive drop ripples.
 * Gracefully falls back to high-DPI Canvas2D ink-wash rings if WebGL is unavailable.
 */

export const THEME_SHADER_PALETTES = Object.freeze({
  moyun:    { paper: [0.984, 0.976, 0.957], ink: [0.102, 0.110, 0.102], accent: [0.510, 0.231, 0.165], mist: [0.169, 0.275, 0.235] },
  qinglv:   { paper: [0.984, 0.976, 0.957], ink: [0.102, 0.110, 0.102], accent: [0.184, 0.365, 0.451], mist: [0.306, 0.510, 0.439] },
  dunhuang: { paper: [0.984, 0.976, 0.957], ink: [0.102, 0.110, 0.102], accent: [0.604, 0.271, 0.188], mist: [0.247, 0.431, 0.490] },
  qingci:   { paper: [0.984, 0.976, 0.957], ink: [0.102, 0.110, 0.102], accent: [0.243, 0.416, 0.392], mist: [0.424, 0.525, 0.627] },
});

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform float uProgress;
uniform float uPulse;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform vec3 uAccent;
uniform vec3 uMist;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 c = (uv - 0.5) * vec2(aspect, 1.0);
  float dist = length(c);

  float t = uTime * 0.14;
  vec2 q = vec2(fbm(c * 2.4 + vec2(t, -t * 0.6)), fbm(c * 2.4 + vec2(-t * 0.5, t * 0.8) + 3.1));
  float f = fbm(c * 2.6 + q * 1.45 - vec2(0.0, t * 0.35));

  // Organic Xuan-paper fiber micro-grain
  float fiber = (hash(floor(gl_FragCoord.xy * 0.85)) - 0.5) * 0.022;

  // Breathing ink halo driven by focus progress (keeps center legible for timer)
  float breath = 0.015 * sin(uTime * 1.15);
  float baseRadius = mix(0.24, 0.44, clamp(uProgress, 0.0, 1.0)) + breath;
  float warpedDist = dist + (f - 0.5) * 0.16;

  // Soft outer mineral mist wash
  float mistBand = smoothstep(baseRadius + 0.26, baseRadius - 0.04, warpedDist) * (0.20 + 0.14 * f);
  // Crisp calligraphy ring edge (ink capillary bleeding on rice paper)
  float ring = exp(-pow((warpedDist - baseRadius) * 14.0, 2.0)) * (0.28 + 0.22 * f);
  // Interactive drop ripple on Start / Bell strike
  float rippleDist = abs(dist - (0.08 + (1.0 - uPulse) * 0.52));
  float ripple = exp(-rippleDist * 26.0) * uPulse * 0.38;

  // Distant lower ridge silhouette (restrained 6-10% opacity)
  float ridgeY = 0.16 + 0.055 * sin(uv.x * 4.2 + 0.4) + 0.03 * fbm(vec2(uv.x * 5.0, 1.2));
  float ridge = smoothstep(ridgeY + 0.025, ridgeY - 0.01, uv.y) * 0.095;

  vec3 col = uPaper + fiber;
  col = mix(col, uMist, clamp(mistBand, 0.0, 0.28));
  col = mix(col, uInk, clamp(ring * 0.55 + ridge, 0.0, 0.36));
  col = mix(col, uAccent, clamp(ripple + ring * 0.26, 0.0, 0.42));

  // Keep inner center bright and serene for typography legibility
  float centerClear = smoothstep(0.05, 0.26, dist);
  col = mix(uPaper + fiber * 0.5, col, mix(0.32, 1.0, centerClear));

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export function createInkWashRenderer(canvas) {
  let themeId = 'moyun';
  let progress = 0.18;
  let pulse = 0.0;
  let running = true;
  let rafId = 0;
  let startTs = performance.now();

  const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
  let mode = gl ? 'webgl' : '2d';
  let ctx2d = !gl ? canvas.getContext('2d') : null;
  let program = null;
  let uniforms = {};

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(msg);
    }
    return sh;
  }

  if (gl) {
    try {
      program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT_SRC));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program));
      }
      gl.useProgram(program);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      for (const name of ['uRes', 'uTime', 'uProgress', 'uPulse', 'uPaper', 'uInk', 'uAccent', 'uMist']) {
        uniforms[name] = gl.getUniformLocation(program, name);
      }
    } catch {
      mode = '2d';
      ctx2d = canvas.getContext('2d');
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round((rect.width || 680) * dpr));
    const h = Math.max(240, Math.round((rect.height || 380) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function draw2d(t) {
    if (!ctx2d) return;
    const w = canvas.width;
    const h = canvas.height;
    const pal = THEME_SHADER_PALETTES[themeId] || THEME_SHADER_PALETTES.moyun;
    const rgb = (arr, a = 1) => `rgba(${Math.round(arr[0] * 255)},${Math.round(arr[1] * 255)},${Math.round(arr[2] * 255)},${a})`;

    ctx2d.fillStyle = rgb(pal.paper, 1);
    ctx2d.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseR = Math.min(w, h) * (0.24 + 0.16 * progress + 0.012 * Math.sin(t * 1.1));

    const grad = ctx2d.createRadialGradient(cx, cy, baseR * 0.3, cx, cy, baseR * 1.45);
    grad.addColorStop(0, rgb(pal.paper, 0));
    grad.addColorStop(0.65, rgb(pal.mist, 0.13));
    grad.addColorStop(0.86, rgb(pal.accent, 0.16));
    grad.addColorStop(1, rgb(pal.paper, 0));
    ctx2d.fillStyle = grad;
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, baseR * 1.45, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.strokeStyle = rgb(pal.ink, 0.18);
    ctx2d.lineWidth = Math.max(1.5, w * 0.002);
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, baseR, 0, Math.PI * 2);
    ctx2d.stroke();

    if (pulse > 0.01) {
      ctx2d.strokeStyle = rgb(pal.accent, pulse * 0.45);
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, baseR * (0.4 + (1 - pulse) * 1.1), 0, Math.PI * 2);
      ctx2d.stroke();
    }
  }

  function frame(now) {
    if (!running) return;
    resize();
    const t = (now - startTs) / 1000;
    pulse = Math.max(0, pulse - 0.012);

    if (mode === 'webgl' && gl && program) {
      const pal = THEME_SHADER_PALETTES[themeId] || THEME_SHADER_PALETTES.moyun;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
      gl.uniform1f(uniforms.uTime, t);
      gl.uniform1f(uniforms.uProgress, progress);
      gl.uniform1f(uniforms.uPulse, pulse);
      gl.uniform3fv(uniforms.uPaper, pal.paper);
      gl.uniform3fv(uniforms.uInk, pal.ink);
      gl.uniform3fv(uniforms.uAccent, pal.accent);
      gl.uniform3fv(uniforms.uMist, pal.mist);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      draw2d(t);
    }

    rafId = requestAnimationFrame(frame);
  }

  // Render first frame synchronously so initial paint & headless screenshots are instant
  resize();
  frame(performance.now());

  return {
    getMode: () => mode,
    setTheme(id) {
      if (THEME_SHADER_PALETTES[id]) themeId = id;
    },
    setProgress(p) {
      progress = Math.max(0, Math.min(1, Number(p) || 0));
    },
    triggerDrop() {
      pulse = 1.0;
    },
    destroy() {
      running = false;
      cancelAnimationFrame(rafId);
    },
  };
}
