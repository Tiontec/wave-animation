/* 澄影 · 网页版波浪（精确移植）
 * 逐行移植自演示 APK 的 WaveMath.java 与 WaveRenderer.java：
 * 时间线、波前、粒子、凸起边缘、OKLab 调色板、两遍模糊、透镜 / 色带 / 点 的绘制顺序与 uniform。
 * 着色器使用原文件（见 wave-exact-shaders.js）。
 */
(function (global) {
  'use strict';

  var M = {
    ANTICIPATION: 0.5, TRAVEL: 2.28, LAUNCH_GAP: 0, LINGER: -0.35, RIM_FADE: 3.03, RETURN_SPEED: 1.45,
    PULL: 24, INHALE: 56, GATHER_GLOW: 0.33, GATHER_DOTS: 1, AMPLITUDE: 34, LENS_WIDTH: 150, ABERRATION: 0.35,
    SWELL: 22, BLUR: 18, BLUR_AHEAD: 90, BLUR_BEHIND: 240, LEAD: 130, TAIL: 300, STRENGTH: 0.92,
    RIM_WIDTH: 14, RIM_UNEVENNESS: 1, RIM_STRENGTH: 0.82, RIM_SOFTNESS: 343, CORNER_RADIUS: 62, RIM_PULSE: 0.6,
    HAIRLINE_WIDTH: 1.5, HAIRLINE_OPACITY: 0.9, HAIRLINE_WHITE: 0.95, HAIRLINE_LINGER: 0.47, HAIRLINE_FADE: 3,
    PARTICLE_COUNT: 64, PARTICLE_SIZE: 1.8, PARTICLE_LIFE: 2.19, NEAR_BLUR: 7, COVER_ZONE: 60, ARC_SQUASH: 1.4,
    RELEASE: 0.22, GATHERED_GLOW_CAP: 0.5, OVERSHOOT: 100, SETTLE_START: 0.2, SETTLE_END: 0.55, RIM_COUNT: 7
  };

  function duration() {
    return M.ANTICIPATION + Math.max(
      Math.max(M.TRAVEL * 0.6, M.LINGER + M.RIM_FADE),
      Math.max(M.LINGER + M.HAIRLINE_LINGER + M.HAIRLINE_FADE, M.PARTICLE_LIFE));
  }
  function forwardDuration() { return duration(); }
  function reverseDuration() { return duration() / M.RETURN_SPEED; }
  function smooth(a, b, x) {
    var t = (x - a) / (b - a);
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function hash(i, a, b) {
    var x = Math.sin(i * a + b) * 43758.5453;
    return x - Math.floor(x);
  }
  function bezier(x1, y1, x2, y2) {
    function bs(s, a, b) { var r = 1 - s; return 3 * r * r * s * a + 3 * r * s * s * b + s * s * s; }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var low = 0, high = 1;
      for (var i = 0; i < 24; i++) {
        var s = (low + high) / 2;
        if (bs(s, x1, x2) < x) low = s; else high = s;
      }
      return bs((low + high) / 2, y1, y2);
    };
  }
  var EASING = bezier(0.22, 1, 0.36, 1);
  var RIM_EASING = bezier(0.42, 0, 0.58, 1);

  // ---------- 波前（WaveMath.WaveFront.of） ----------
  function waveFront(progress, src, sizeW, sizeH) {
    var dur = duration();
    var t = clamp01(progress) * dur;
    var sinceLaunch = t - M.ANTICIPATION;
    var gathered = smooth(0, Math.max(M.ANTICIPATION, 0.001), t);
    var x = clamp01(sinceLaunch / M.TRAVEL);
    var moved = EASING(x);
    var fullSquash = M.ARC_SQUASH;
    var sx = src[0], sy = src[1], sw = src[2], sh = src[3];
    var startRadius = Math.min(sw, sh) / 2;
    var length = sw;
    var startSpine = Math.max(0, length / 2 - startRadius);
    var cx = sx + sw / 2, cy = sy + sh / 2;
    var opening = smooth(0, 0.45, moved);
    var reach = 0;
    var corners = [[0, 0], [sizeW, 0], [0, sizeH], [sizeW, sizeH]];
    for (var i = 0; i < corners.length; i++) {
      var dx = corners[i][0] - cx, dy = corners[i][1] - cy;
      reach = Math.max(reach, Math.hypot(dx * fullSquash, dy));
    }
    var crossed = reach + (M.SWELL + M.COVER_ZONE) * fullSquash;
    var settling = 1 - smooth(M.SETTLE_START, M.SETTLE_END, x);
    var launchRadius = startRadius + Math.max(M.LAUNCH_GAP, 0);
    var radius = sinceLaunch < 0
      ? launchRadius + M.INHALE * (1 - gathered)
      : launchRadius + (crossed + M.OVERSHOOT - launchRadius) * moved;
    var gatheredGlow = Math.min(M.GATHERED_GLOW_CAP * Math.max(M.GATHER_GLOW, 0), 1.0);
    var clearStart = startRadius - M.RIM_SOFTNESS;
    var clearEnd = reach + (M.RIM_SOFTNESS + M.SWELL) * fullSquash;
    var falling = Math.min(t / Math.max(M.ANTICIPATION, 0.001), 1.0);
    return {
      ox: cx, oy: cy, tilt: 0.0,
      spine: startSpine * (1 - opening),
      radius: radius, moved: moved,
      squash: 1 + (fullSquash - 1) * smooth(0, 0.5, moved),
      time: t,
      energy: smooth(0, 0.05, x) * settling,
      swell: M.SWELL * smooth(0, 0.3, moved),
      gravity: M.PULL * gathered * (1 - smooth(0, M.RELEASE, sinceLaunch)),
      glow: sinceLaunch < 0
        ? gatheredGlow * gathered
        : (gatheredGlow + (1 - gatheredGlow) * smooth(0, 0.07, x)) * settling,
      clearRadius: clearStart + (clearEnd - clearStart) * RIM_EASING((sinceLaunch - M.LINGER) / Math.max(M.RIM_FADE, 0.01)),
      hairClearRadius: clearStart + (clearEnd - clearStart) * RIM_EASING((sinceLaunch - M.LINGER - M.HAIRLINE_LINGER) / Math.max(M.HAIRLINE_FADE, 0.01)),
      rim: M.RIM_STRENGTH * smooth(0, 0.1, x) * (1 - smooth(0.9, 1, t / dur)),
      fallen: falling * falling,
      sparkle: smooth(0, Math.max(M.ANTICIPATION, 0.001) * 0.35, t),
      flying: Math.max(sinceLaunch, 0),
      launched: sinceLaunch > 0,
      hasCleared: radius > crossed,
      srcW: sw, srcH: sh, hold: 0
    };
  }

  // ---------- 凸起边缘（WaveMath.rimLumps） ----------
  function rimLumps(out, time, sizeW, sizeH, cornerRadius, pulse) {
    var ex = Math.max(sizeW / 2 - cornerRadius, 0);
    var ey = Math.max(sizeH / 2 - cornerRadius, 0);
    var perimeter = 4 * (ex + ey + 0.5 * Math.PI * cornerRadius);
    for (var i = 0; i < M.RIM_COUNT; i++) {
      var fi = i;
      var a = hash(fi, 12.9898, 1.3);
      var b = hash(fi, 78.233, 4.1);
      var c = hash(fi, 39.425, 2.7);
      var breath = (0.25 + 0.3 * pulse) * Math.sin(time * (1.1 + 1.2 * a) * (1 + pulse) + fi * 2.4);
      out[i * 3] = perimeter * (fi + 0.35 * a) / M.RIM_COUNT + time * (-22 + 44 * b) * (1 + 2 * pulse);
      out[i * 3 + 1] = perimeter / M.RIM_COUNT * (0.2 + 0.25 * c);
      out[i * 3 + 2] = (0.2 + 2.6 * b) * (1 + breath);
    }
  }

  // ---------- 粒子（WaveMath.Particle） ----------
  function scatter(i, step) { return (i * step) % 1; }
  function hopAlong(time, hop, hopOffset) {
    var hops = time / hop + hopOffset;
    return hops - Math.floor(hops);
  }
  function makeParticle(idx) {
    var i = idx + 1;
    var small = scatter(i, 0.5497004779);
    return {
      index: i,
      column: (scatter(i, 0.7548776662) * 2 - 1) * 0.92,
      pace: 0.35 + 0.72 * Math.sqrt(scatter(i, 0.8191725134)),
      drift: 15 + 50 * scatter(i, 0.6710436067),
      sway: 3 + 11 * scatter(i, 0.4142135624),
      swayRate: 2.5 + 3.5 * scatter(i, 0.7320508076),
      twinkleRate: 8 + 12 * scatter(i, 0.2360679775),
      phase: scatter(i, 0.6180339887) * 2 * Math.PI,
      life: M.PARTICLE_LIFE * (0.4 + 0.6 * scatter(i, 0.6457513111)),
      size: M.PARTICLE_SIZE * (0.55 + 0.45 * small * small),
      brightness: 0.3 + 0.7 * scatter(i, 0.6055512755),
      hop: 0.16 + 0.14 * scatter(i, 0.1231056256),
      hopOffset: scatter(i, 0.4721359550),
      spread: 1.0
    };
  }
  function particleOpacity(p, f) {
    var twinkle = 0.5 + 0.5 * Math.sin(f.time * p.twinkleRate + p.phase);
    var glint = p.brightness * (0.7 + 0.3 * twinkle);
    if (!f.launched) {
      var along = hopAlong(f.time, p.hop, p.hopOffset);
      var hopping = smooth(0, 0.25, along) * (1 - smooth(0.55, 1, along));
      var ending = 1 - smooth(M.ANTICIPATION * 0.75, M.ANTICIPATION, f.time);
      return f.sparkle * hopping * ending * glint * M.GATHER_DOTS;
    }
    var burning = 1 - smooth(p.life * 0.55, p.life, f.flying);
    return burning * glint;
  }
  function particlePoint(p, f, src) {
    if (!f.launched) {
      var along = hopAlong(f.time, p.hop, p.hopOffset);
      var count = Math.floor(f.time / p.hop + p.hopOffset);
      var half = src[2] / 2, face = src[3] / 2;
      var h1 = hash(p.index, count, 1), h2 = hash(p.index, count, 2);
      var x = (h1 * 2 - 1) * (half + 24);
      var nearest = 24 + 30;
      var away = nearest + Math.max(150 - nearest, 0) * h2;
      var corner = Math.min(src[2], src[3]) / 2;
      var startX = src[0] + src[2] / 2 + x;
      var startY = src[1] + face + away;
      var targetX = src[0] + src[2] / 2 + Math.max(-half + corner, Math.min(x, half - corner));
      var targetY = src[1] + face;
      var dx = targetX - startX, dy = targetY - startY;
      var len = Math.max(Math.hypot(dx, dy), 1);
      var travelled = 30 * along * along;
      return [startX + dx / len * travelled, startY + dy / len * travelled];
    }
    var start = Math.min(f.srcW, f.srcH) / 2;
    var widening = 1 + 0.22 * f.moved * p.pace * p.spread;
    var swaying = p.sway * Math.sin(p.swayRate * f.flying + p.phase) * Math.min(f.flying / 0.25, 1);
    var xx = p.column * f.srcW / 2 * widening + swaying;
    var height = (start + (f.radius - start) * p.pace * p.spread) * (1 - 0.3 * p.column * p.column)
      + p.drift * f.flying * p.spread;
    var cs = Math.cos(f.tilt), sn = Math.sin(f.tilt);
    return [f.ox + cs * xx + sn * height, f.oy + sn * xx - cs * height];
  }

  // ---------- 调色板（OKLab，buildPalette） ----------
  function lin(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function oklab(rgb) {
    var lr = lin(rgb[0]), lg = lin(rgb[1]), lb = lin(rgb[2]);
    var l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    var m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    var s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function rgbToHsl(color) {
    var r = ((color >> 16) & 0xFF) / 255, g = ((color >> 8) & 0xFF) / 255, b = (color & 0xFF) / 255;
    var mx = Math.max(r, Math.max(g, b)), mn = Math.min(r, Math.min(g, b));
    var l = (mx + mn) / 2, s = 0, h = 0;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [r + m, g + m, b + m];
  }
  function tone(hue, shift, s, li) {
    var h = (hue + shift) % 360;
    if (h < 0) h += 360;
    return hslToRgb(h, clamp01(s), clamp01(li));
  }
  function buildPalette() {
    var primary = 0xFF6750A4;
    var hsl = rgbToHsl(primary);
    var sat = Math.max(0.28, Math.min(0.5, hsl[1] * 0.62));
    var l = 0.7;
    var cols = [
      tone(hsl[0], -30, sat * 0.9, l + 0.06), tone(hsl[0], 14, sat, l - 0.04),
      tone(hsl[0], -8, sat * 1.1, l - 0.08), tone(hsl[0], 32, sat * 0.85, l + 0.05),
      tone(hsl[0], -18, sat, l), tone(hsl[0], 6, sat * 0.9, l + 0.08),
      tone(hsl[0], 24, sat * 1.05, l - 0.03)
    ];
    var ahead = tone(hsl[0], -22, sat * 0.8, l + 0.12);
    var behind = tone(hsl[0], 20, sat * 1.05, l - 0.12);
    var packed = new Float32Array(41);
    var base = 0;
    for (var k = 0; k < 8; k++) {
      var c = oklab(cols[k % cols.length]);
      packed[base++] = c[0]; packed[base++] = c[1]; packed[base++] = c[2]; packed[base++] = 0;
    }
    var a = oklab(ahead), b = oklab(behind);
    packed[base++] = a[0]; packed[base++] = a[1]; packed[base++] = a[2]; packed[base++] = 0;
    packed[base++] = b[0]; packed[base++] = b[1]; packed[base++] = b[2]; packed[base++] = 0;
    packed[base] = cols.length;
    return packed;
  }

  // ---------- 渲染器（WaveRenderer，演示版参数） ----------
  var S = 2;               // 像素倍率（演示版 S = 2）
  var LW = 412;            // 逻辑宽（演示版 LW = 412）
  var ES_HEADER = [
    '#version 300 es', 'precision highp float;',
    'uniform float uViewHpx;', 'uniform float uPixRatio;',
    'vec2 FlutterFragCoord() {', '  return vec2(gl_FragCoord.x, uViewHpx - gl_FragCoord.y) / uPixRatio;', '}', ''
  ].join('\n');
  var VS_WAVE = '#version 300 es\nin vec2 aPos;\nvoid main(){ gl_Position = vec4(aPos,0.0,1.0); }\n';
  var VS_PLAIN = '#version 300 es\nin vec2 aPos;\nout vec2 vUV;\nvoid main(){ vUV = vec2(aPos.x*0.5+0.5, 0.5 - aPos.y*0.5); gl_Position = vec4(aPos,0.0,1.0); }\n';
  var FS_PLAIN = '#version 300 es\nprecision highp float;\nin vec2 vUV;\nuniform sampler2D uTex;\nuniform float uAlpha;\nout vec4 o;\nvoid main(){ vec4 c = texture(uTex, vUV); o = vec4(c.rgb, c.a * uAlpha); }\n';
  var FS_BLUR = [
    '#version 300 es', 'precision highp float;', 'in vec2 vUV;', 'uniform sampler2D uTex;',
    'uniform vec2 uStep;', 'uniform float uW0;', 'uniform float uW1;', 'uniform float uW2;', 'uniform float uW3;', 'out vec4 o;',
    'void main(){',
    '  vec4 s0 = texture(uTex, vUV);',
    '  vec3 a = s0.rgb * uW0;', '  float al = s0.a * uW0;',
    '  vec4 s1 = texture(uTex, vUV + uStep); a += s1.rgb * uW1; al += s1.a * uW1;',
    '  vec4 s2 = texture(uTex, vUV - uStep); a += s2.rgb * uW1; al += s2.a * uW1;',
    '  vec4 s3 = texture(uTex, vUV + uStep*2.0); a += s3.rgb * uW2; al += s3.a * uW2;',
    '  vec4 s4 = texture(uTex, vUV - uStep*2.0); a += s4.rgb * uW2; al += s4.a * uW2;',
    '  vec4 s5 = texture(uTex, vUV + uStep*3.0); a += s5.rgb * uW3; al += s5.a * uW3;',
    '  vec4 s6 = texture(uTex, vUV - uStep*3.0); a += s6.rgb * uW3; al += s6.a * uW3;',
    '  o = vec4(a, al);', '}', ''].join('\n');
  var VS_DOTS = [
    '#version 300 es', 'in vec2 aPos;', 'in float aSize;', 'in float aAlpha;', 'out float vA;',
    'uniform vec2 uRes;', 'uniform float uPR;',
    'void main(){',
    '  float x = aPos.x * uPR;', '  float y = aPos.y * uPR;',
    '  gl_Position = vec4(x / uRes.x * 2.0 - 1.0, 1.0 - y / uRes.y * 2.0, 0.0, 1.0);',
    '  gl_PointSize = max(aSize * uPR, 1.0);', '  vA = aAlpha;', '}', ''].join('\n');
  var FS_DOTS = [
    '#version 300 es', 'precision highp float;', 'in float vA;', 'out vec4 o;',
    'void main(){ float d = length(gl_PointCoord - vec2(0.5)); o = vec4(1.0,1.0,1.0, vA * (1.0 - smoothstep(0.32, 0.5, d))); }', ''].join('\n');

  function buildFrag(name, field) {
    var src = WAVE_SHADERS[name];
    var out = ES_HEADER;
    src.split('\n').forEach(function (line) {
      var t = line.trim();
      if (t.indexOf('#version') === 0) return;
      if (t.indexOf('#include <flutter/') === 0) return;
      if (t.indexOf('#include') === 0) { out += field + '\n'; return; }
      out += line + '\n';
    });
    return out;
  }

  function compile(gl, type, src, label) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(label + ' 着色器编译失败：' + gl.getShaderInfoLog(sh));
    }
    return sh;
  }
  function link(gl, vsSrc, fsSrc, label) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vsSrc, label));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fsSrc, label));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(label + ' 链接失败：' + gl.getProgramInfoLog(p));
    return p;
  }

  /**
   * 创建渲染器。
   * @param canvas  显示画布（像素尺寸 = 逻辑宽 412 × pixRatio；演示用 824 × 1832，即 pixRatio = 2、LH = 916）
   * @param pageWork  工作区页面的 canvas（尺寸 = canvas 尺寸）
   * @param pageTavern 酒馆页面的 canvas（尺寸 = canvas 尺寸）
   */
  function WaveExact(canvas, pageWork, pageTavern) {
    var gl = canvas.getContext('webgl2', { premultipliedAlpha: false, antialias: false, alpha: false });
    if (!gl) throw new Error('当前浏览器不支持 WebGL2');
    this.gl = gl;
    this.canvas = canvas;
    this.surfW = canvas.width;
    this.surfH = canvas.height;
    this.pixRatio = this.surfW / LW;
    this.LH = this.surfH / this.pixRatio;
    this.srcRect = [20, this.LH - 92, LW - 40, 58];
    this.bw = Math.floor(LW);
    this.bh = Math.max(1, Math.floor(this.LH));
    this.BLUR_R = M.BLUR;   // 演示 APK 使用 WaveMath.BLUR 作为透镜模糊量
    this.mode = 0;
    this.waveActive = false;
    this.waveSign = 1;
    this.waveStartP = 0;
    this.waveStartMs = 0;
    this.particles = [];
    for (var k = 0; k < M.PARTICLE_COUNT; k++) this.particles.push(makeParticle(k));
    this.lumps = new Float32Array(M.RIM_COUNT * 3);
    this.palette = buildPalette();

    var field = WAVE_SHADERS.field;
    this.progPlain = link(gl, VS_PLAIN, FS_PLAIN, 'plain');
    this.progBlur = link(gl, VS_PLAIN, FS_BLUR, 'blur');
    this.progDots = link(gl, VS_DOTS, FS_DOTS, 'dots');
    this.progLens = link(gl, VS_WAVE, buildFrag('lens', field), 'lens');
    this.progBand = link(gl, VS_WAVE, buildFrag('band', field), 'band');

    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.dotBuf = gl.createBuffer();

    this.texSharp = [this._pageTex(pageWork), this._pageTex(pageTavern)];
    this.texNear = []; this.fboNear = []; this.texFar = []; this.fboFar = [];
    for (var i = 0; i < 2; i++) {
      this.texNear[i] = this._newTex(this.bw, this.bh);
      this.fboNear[i] = this._newFbo(this.texNear[i]);
      this.texFar[i] = this._newTex(this.bw, this.bh);
      this.fboFar[i] = this._newFbo(this.texFar[i]);
    }
    this.texTemp = this._newTex(this.bw, this.bh);
    this.fboTemp = this._newFbo(this.texTemp);
    this._blurPage(0);
    this._blurPage(1);

    var self = this;
    requestAnimationFrame(function loop(now) { self._frame(now); requestAnimationFrame(loop); });
  }

  WaveExact.prototype._pageTex = function (cv) {
    var gl = this.gl;
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    this._texParams();
    return t;
  };
  WaveExact.prototype._newTex = function (w, h) {
    var gl = this.gl;
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this._texParams();
    return t;
  };
  WaveExact.prototype._texParams = function () {
    var gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  WaveExact.prototype._newFbo = function (tex) {
    var gl = this.gl;
    var f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return f;
  };
  WaveExact.prototype._drawQuad = function (prog) {
    var gl = this.gl;
    var al = gl.getAttribLocation(prog, 'aPos');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(al);
    gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 8, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(al);
  };
  WaveExact.prototype._loc = function (p, n) { return this.gl.getUniformLocation(p, n); };

  // 两遍模糊（blurPage / blurPass）：近层 σ=7、远层 σ=18
  WaveExact.prototype._blurPass = function (srcTex, dstFbo, w, h, dx, dy, sigma) {
    var gl = this.gl;
    var step = Math.max(1, sigma * 0.6);
    var wts = [0, 0, 0, 0], sum = 0;
    for (var i = 0; i < 4; i++) {
      wts[i] = Math.exp(-0.5 * Math.pow(i * step / sigma, 2));
      sum += (i === 0 ? wts[i] : wts[i] * 2);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.progBlur);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(this._loc(this.progBlur, 'uTex'), 0);
    gl.uniform2f(this._loc(this.progBlur, 'uStep'), dx * step / w, dy * step / h);
    gl.uniform1f(this._loc(this.progBlur, 'uW0'), wts[0] / sum);
    gl.uniform1f(this._loc(this.progBlur, 'uW1'), wts[1] / sum);
    gl.uniform1f(this._loc(this.progBlur, 'uW2'), wts[2] / sum);
    gl.uniform1f(this._loc(this.progBlur, 'uW3'), wts[3] / sum);
    this._drawQuad(this.progBlur);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  WaveExact.prototype._blurPage = function (page) {
    this._blurPass(this.texSharp[page], this.fboTemp, this.bw, this.bh, 1, 0, 7);
    this._blurPass(this.texTemp, this.fboNear[page], this.bw, this.bh, 0, 1, 7);
    this._blurPass(this.texSharp[page], this.fboTemp, this.bw, this.bh, 1, 0, M.BLUR);
    this._blurPass(this.texTemp, this.fboFar[page], this.bw, this.bh, 0, 1, M.BLUR);
  };

  WaveExact.prototype._drawPlain = function (tex, alpha) {
    var gl = this.gl;
    gl.useProgram(this.progPlain);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this._loc(this.progPlain, 'uTex'), 0);
    gl.uniform1f(this._loc(this.progPlain, 'uAlpha'), alpha);
    this._drawQuad(this.progPlain);
  };
  WaveExact.prototype._common = function (p) {
    var gl = this.gl;
    gl.uniform1f(this._loc(p, 'uViewHpx'), this.surfH);
    gl.uniform1f(this._loc(p, 'uPixRatio'), this.pixRatio);
    gl.uniform2f(this._loc(p, 'uSize'), LW, this.LH);
  };
  WaveExact.prototype._frontUniforms = function (p, f) {
    var gl = this.gl;
    gl.uniform4f(this._loc(p, 'uFront'), f.ox, f.oy, f.spine, f.radius);
    gl.uniform4f(this._loc(p, 'uShape'), f.squash, f.time, f.swell, f.tilt);
  };
  WaveExact.prototype._drawLens = function (sharp, near, far, f, side) {
    var gl = this.gl, p = this.progLens;
    gl.useProgram(p);
    this._common(p);
    this._frontUniforms(p, f);
    gl.uniform4f(this._loc(p, 'uMotion'), f.energy, f.gravity, 0, f.hold);
    gl.uniform4f(this._loc(p, 'uLens'), M.AMPLITUDE, M.LENS_WIDTH, M.ABERRATION, side);
    gl.uniform4f(this._loc(p, 'uBlur'), M.BLUR, M.BLUR_AHEAD, M.BLUR_BEHIND, f.launched ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sharp);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, near);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, far);
    gl.uniform1i(this._loc(p, 'uSharp'), 0);
    gl.uniform1i(this._loc(p, 'uNear'), 1);
    gl.uniform1i(this._loc(p, 'uFar'), 2);
    this._drawQuad(p);
    gl.activeTexture(gl.TEXTURE0);
  };
  WaveExact.prototype._drawBand = function (f) {
    var gl = this.gl, p = this.progBand;
    gl.useProgram(p);
    this._common(p);
    this._frontUniforms(p, f);
    gl.uniform4f(this._loc(p, 'uGlow'), f.glow, f.rim, f.clearRadius, f.hairClearRadius);
    gl.uniform4f(this._loc(p, 'uKind'), 0, f.hold, M.LEAD, M.TAIL);
    gl.uniform4f(this._loc(p, 'uRimA'), M.STRENGTH, M.RIM_WIDTH, M.RIM_SOFTNESS, M.CORNER_RADIUS);
    gl.uniform4f(this._loc(p, 'uRimB'), M.RIM_UNEVENNESS, M.RIM_PULSE, M.HAIRLINE_WIDTH, M.HAIRLINE_OPACITY);
    gl.uniform4f(this._loc(p, 'uRimC'), M.HAIRLINE_WHITE, 7, 0, 0);
    var base = 0;
    for (var k = 0; k < 10; k++) {
      var name = k < 8 ? ('uP' + k) : (k === 8 ? 'uAhead' : 'uBehind');
      gl.uniform4f(this._loc(p, name), this.palette[base], this.palette[base + 1], this.palette[base + 2], this.palette[base + 3]);
      base += 4;
    }
    rimLumps(this.lumps, f.time, LW, this.LH, M.CORNER_RADIUS, M.RIM_PULSE);
    for (var j = 0; j < M.RIM_COUNT; j++) {
      gl.uniform4f(this._loc(p, 'uL' + j), this.lumps[j * 3], this.lumps[j * 3 + 1], this.lumps[j * 3 + 2], 0);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this._drawQuad(p);
    gl.disable(gl.BLEND);
  };
  WaveExact.prototype._drawDots = function (f) {
    var gl = this.gl;
    var pts = [];
    for (var i = 0; i < this.particles.length; i++) {
      var pt = this.particles[i];
      var op = particleOpacity(pt, f);
      if (op <= 0.003) continue;
      var xy = particlePoint(pt, f, this.srcRect);
      pts.push(xy[0], xy[1], pt.size, op);
    }
    var n = pts.length / 4;
    if (n === 0) return;
    var p = this.progDots;
    gl.useProgram(p);
    gl.uniform2f(this._loc(p, 'uRes'), this.surfW, this.surfH);
    gl.uniform1f(this._loc(p, 'uPR'), this.pixRatio);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dotBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STREAM_DRAW);
    var ap = gl.getAttribLocation(p, 'aPos'), as = gl.getAttribLocation(p, 'aSize'), aa = gl.getAttribLocation(p, 'aAlpha');
    gl.enableVertexAttribArray(ap); gl.enableVertexAttribArray(as); gl.enableVertexAttribArray(aa);
    gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 16, 0);
    gl.vertexAttribPointer(as, 1, gl.FLOAT, false, 16, 8);
    gl.vertexAttribPointer(aa, 1, gl.FLOAT, false, 16, 12);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(ap); gl.disableVertexAttribArray(as); gl.disableVertexAttribArray(aa);
  };

  WaveExact.prototype._frame = function (nowMs) {
    var gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.surfW, this.surfH);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    var p = 0;
    var active = this.waveActive;
    if (active) {
      var el = (nowMs - this.waveStartMs) / 1000;
      var dur = this.waveSign > 0 ? forwardDuration() : reverseDuration();
      p = this.waveStartP + this.waveSign * el / dur;
      if (this.waveSign > 0 && p >= 1) { p = 1; this.waveActive = false; this.mode = 1; active = false; }
      else if (this.waveSign < 0 && p <= 0) { p = 0; this.waveActive = false; this.mode = 0; active = false; }
    }
    if (!active) { this._drawPlain(this.texSharp[this.mode], 1); return; }
    var f = waveFront(p, this.srcRect, LW, this.LH);
    var contentTex = this.texSharp[0], revealedTex = this.texSharp[1];
    if (!f.launched) {
      this._drawPlain(contentTex, 1);
    } else {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this._drawLens(revealedTex, this.texNear[1], this.texFar[1], f, -1);
      if (!f.hasCleared) this._drawLens(contentTex, this.texNear[0], this.texFar[0], f, 1);
      gl.disable(gl.BLEND);
    }
    this._drawBand(f);
    this._drawDots(f);
  };

  /** 演示的点击规则：点击底部 120 逻辑像素以内即切换（与 onTap 相同） */
  WaveExact.prototype.tapAt = function (yDeviceRatio) {
    var ly = yDeviceRatio * this.LH;
    if (ly >= this.LH - 120) this.toggleMode();
  };
  WaveExact.prototype.toggleMode = function () {
    var now = performance.now();
    var curP;
    if (!this.waveActive) {
      curP = this.mode === 0 ? 0 : 1;
      this.waveSign = this.mode === 0 ? 1 : -1;
    } else {
      var el = (now - this.waveStartMs) / 1000;
      curP = this.waveStartP + this.waveSign * el / reverseDuration();
      curP = Math.max(0, Math.min(1, curP));
      this.waveSign = -this.waveSign;
    }
    this.waveStartP = curP;
    this.waveStartMs = now;
    this.waveActive = true;
  };
  WaveExact.prototype.isWaving = function () { return this.waveActive; };
  WaveExact.prototype.endedRevealed = function () { return this.mode === 1; };

  global.WaveExact = WaveExact;
  global.WaveExactMath = { M: M, waveFront: waveFront, duration: duration, forwardDuration: forwardDuration, reverseDuration: reverseDuration, buildPalette: buildPalette };
})(typeof window !== 'undefined' ? window : this);
