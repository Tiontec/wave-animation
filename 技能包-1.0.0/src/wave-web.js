/* 澄影 · 网页版波浪（WebGL2 复刻）
 * 两张页面（纹理 A = 旧页，纹理 B = 新页）+ 从底部光源扩散的圆形波前。
 * 边缘有折射（朝圆心拉）、RGB 色散、近似渐进模糊、淡蓝高光。
 * 时间线：前进约 3.62 秒，返回约 2.5 秒（= 3.62 / 1.45），与安卓 WaveMath 一致。
 * 用法见 docs/02-接入指南.md。
 */
(function (global) {
  'use strict';

  var DUR_FWD = 3.62;                 // 前进时长（秒）
  var RETURN_SPEED = 1.45;            // 返回速度倍率
  var DUR_REV = DUR_FWD / RETURN_SPEED; // 返回时长（满程，约 2.5 秒）

  // 三次贝塞尔缓动（与安卓 PathInterpolator(0.22, 1, 0.36, 1) 相同）
  function cubicBezier(x1, y1, x2, y2) {
    function bx(t) { return 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t; }
    function by(t) { return 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t; }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 40; i++) {
        var v = bx(t);
        if (Math.abs(v - x) < 1e-6) break;
        if (v < x) lo = t; else hi = t;
        t = (lo + hi) / 2;
      }
      return by(t);
    };
  }
  var ease = cubicBezier(0.22, 1, 0.36, 1);

  var VS = [
    '#version 300 es',
    'in vec2 aPos;',
    'void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uA;',       // 旧页（纹理 0）
    'uniform sampler2D uB;',       // 新页（纹理 1）
    'uniform vec2 uRes;',          // 画布像素尺寸
    'uniform vec2 uCenter;',       // 光源（gl_FragCoord 坐标，原点在左下）
    'uniform float uR;',           // 波前半径（像素）
    'uniform float uSwell;',       // 波前起伏（像素）
    'uniform float uTime;',        // 秒（起伏相位）
    'uniform float uLens;',        // 透镜带宽（像素）
    'uniform float uAmp;',         // 折射位移（像素）
    'uniform float uAber;',        // 色散（像素）
    'uniform float uEnergy;',      // 0..1 能量
    'uniform float uCover;',       // 过渡宽度（像素）
    'out vec4 outColor;',
    'vec2 uvOf(vec2 p){ return vec2(p.x / uRes.x, 1.0 - p.y / uRes.y); }',
    'vec3 chroma(sampler2D tex, vec2 q, vec2 ab){',
    '  vec3 c;',
    '  c.r = texture(tex, uvOf(q + ab)).r;',
    '  c.g = texture(tex, uvOf(q)).g;',
    '  c.b = texture(tex, uvOf(q - ab)).b;',
    '  return c;',
    '}',
    'vec3 blur4(sampler2D tex, vec2 q, float bl){',
    '  vec3 s = texture(tex, uvOf(q + vec2(bl, 0.0))).rgb + texture(tex, uvOf(q - vec2(bl, 0.0))).rgb',
    '         + texture(tex, uvOf(q + vec2(0.0, bl))).rgb + texture(tex, uvOf(q - vec2(0.0, bl))).rgb;',
    '  return s * 0.25;',
    '}',
    'void main(){',
    '  vec2 p = gl_FragCoord.xy;',
    '  vec2 d = p - uCenter;',
    '  float dist = length(d);',
    '  vec2 n = d / max(dist, 1.0);',
    '  float ang = atan(d.y, d.x);',
    '  float wob = uSwell * uEnergy * (0.6 * sin(3.0 * ang + uTime * 1.3) + 0.4 * sin(5.0 * ang - uTime * 1.7));',
    '  float front = dist - uR - wob;',                    // < 0：已被波浪扫过 → 显示新页 B
    '  float lift = exp(-(front * front) / (uLens * uLens));',
    '  float inside = 1.0 - smoothstep(-uCover, uCover, front);',
    '  vec2 q = p - n * uAmp * uEnergy * lift;',           // 折射：边缘朝圆心方向拉
    '  vec2 ab = n * uAber * uEnergy * lift;',              // 色散
    '  float bl = 1.5 * uEnergy * lift;',                   // 透镜带内的近似模糊
    '  vec3 a = chroma(uA, q, ab);',
    '  vec3 b = chroma(uB, q, ab);',
    '  float m = clamp(bl * 0.5, 0.0, 1.0);',
    '  a = mix(a, blur4(uA, q, bl), m);',
    '  b = mix(b, blur4(uB, q, bl), m);',
    '  vec3 col = mix(a, b, inside);',
    '  float rim = exp(-(front * front) / 90.0) * uEnergy;',
    '  col += rim * vec3(0.45, 0.72, 1.0) * 0.45;',         // 边缘淡蓝高光
    '  outColor = vec4(min(col, vec3(1.0)), 1.0);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }

  function makeTexture(gl, src) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /**
   * @param {HTMLCanvasElement} canvas  显示用画布（像素尺寸决定渲染分辨率）
   * @param {HTMLCanvasElement} pageA   旧页（和 canvas 同尺寸）
   * @param {HTMLCanvasElement} pageB   新页（和 canvas 同尺寸）
   */
  function WaveWeb(canvas, pageA, pageB) {
    var gl = canvas.getContext('webgl2', { premultipliedAlpha: false, antialias: false });
    if (!gl) throw new Error('当前浏览器不支持 WebGL2');
    this.canvas = canvas;
    this.gl = gl;
    this.s = 0;            // 0 = 显示旧页 A，1 = 显示新页 B
    this.anim = null;      // { from, to, dur, t0 }
    this.onDone = null;    // 回调 onDone(目标 s)

    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    var names = ['uA', 'uB', 'uRes', 'uCenter', 'uR', 'uSwell', 'uTime', 'uLens', 'uAmp', 'uAber', 'uEnergy', 'uCover'];
    this.u = {};
    for (var i = 0; i < names.length; i++) this.u[names[i]] = gl.getUniformLocation(prog, names[i]);

    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    var vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.texA = makeTexture(gl, pageA);
    this.texB = makeTexture(gl, pageB);

    var self = this;
    function loop(now) {
      self._tick(now);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  WaveWeb.prototype._tick = function (now) {
    var a = this.anim;
    if (a) {
      var k = Math.min(1, (now - a.t0) / 1000 / a.dur);
      this.s = a.from + (a.to - a.from) * ease(k);
      if (k >= 1) {
        this.anim = null;
        this.s = a.to;
        if (this.onDone) this.onDone(a.to);
      }
    }
    this._draw(now);
  };

  WaveWeb.prototype._draw = function (now) {
    var gl = this.gl, c = this.canvas, W = c.width, H = c.height;
    var k = W / 360;                              // 逻辑 360 宽，换算成像素
    var diag = Math.hypot(W, H);
    var s = this.s;
    var e = 4 * s * (1 - s);                      // 能量：两端为 0，中间最大
    var R = -0.15 * W + s * (diag * 1.15 + 0.15 * W);   // 波前半径：从 -0.15W（全是旧页）到超出屏幕（全是新页）

    gl.viewport(0, 0, W, H);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    gl.uniform1i(this.u.uA, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texB);
    gl.uniform1i(this.u.uB, 1);
    gl.uniform2f(this.u.uRes, W, H);
    gl.uniform2f(this.u.uCenter, W / 2, 72 * k);  // 光源：屏幕底部中间
    gl.uniform1f(this.u.uR, R);
    gl.uniform1f(this.u.uSwell, 22 * k);
    gl.uniform1f(this.u.uTime, (now || 0) / 1000);
    gl.uniform1f(this.u.uLens, 75 * k);
    gl.uniform1f(this.u.uAmp, 34 * k);
    gl.uniform1f(this.u.uAber, 2.8 * k);
    gl.uniform1f(this.u.uEnergy, e);
    gl.uniform1f(this.u.uCover, 60 * k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /** 切换：没在动画时，按当前页面去另一页；动画中途再调用，从当前位置反向 */
  WaveWeb.prototype.toggle = function () {
    var from = this.s, to;
    if (this.anim) to = this.anim.to === 1 ? 0 : 1;
    else to = this.s > 0.5 ? 0 : 1;
    if (to === from) return null;
    var dur = (to === 1 ? DUR_FWD : DUR_REV) * Math.abs(to - from);
    this.anim = { from: from, to: to, dur: dur, t0: performance.now() };
    return to;
  };

  /** 直接跳到某一页（0 = 旧页，1 = 新页），不做动画 */
  WaveWeb.prototype.jump = function (v) {
    this.anim = null;
    this.s = v;
  };

  /** 当前状态：{ s, moving, target } */
  WaveWeb.prototype.state = function () {
    return {
      s: this.s,
      moving: !!this.anim,
      target: this.anim ? this.anim.to : (this.s > 0.5 ? 1 : 0)
    };
  };

  global.WaveWeb = WaveWeb;
})(typeof window !== 'undefined' ? window : this);
