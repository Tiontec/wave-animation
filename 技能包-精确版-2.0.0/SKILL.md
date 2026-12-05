---
name: lucida-wave-web-exact
description: 澄影网页版波浪（精确移植版）。逐行移植自安卓演示 APK（WaveMath.java、WaveRenderer.java），使用原版 GLSL 着色器（WebGL2），页面内容与演示 APK 的工作区、酒馆完全一致。用于在网页里复刻与演示 APK 一模一样的切换动画。
---

# 澄影 · 网页版波浪（精确版）

## 这是什么
- 与安卓演示 APK 相同的渲染管线：两遍模糊（近层 σ=7、远层 σ=18）→ 透镜（新页、旧页）→ 色带 → 粒子。
- 着色器是原文件（`reference/` 与 `src/wave-exact-shaders.js` 中的内容一致），只替换了安卓专用的 `ES_HEADER`。
- 时间线、波前、粒子、凸起边缘、OKLab 调色板逐行移植。
- 页面内容照搬 `MainActivity.java` 的 `paintWork`、`paintTavern`、`paintModePill`。
- 点击底部即切换（与演示 APK 的 `onTap` 相同）；动画中点击从当前位置反向。

## 文件
- `src/wave-exact.js`：引擎（WaveExact 类 + WaveExactMath）。
- `src/wave-exact-shaders.js`：三个原版着色器的嵌入副本。
- `src/pages-apk.js`：演示 APK 的两个页面与切换胶囊的画法。
- `demo/index.html`、`demo/demo-exact.js`：演示入口。
- `reference/`：原版着色器文件。
- `docs/`：移植对照、验证方法、已知差异。

## 使用
```html
<canvas id="c" width="824" height="1832"></canvas>   <!-- 逻辑 412×916，像素倍率 2 -->
<script src="src/wave-exact-shaders.js"></script>
<script src="src/wave-exact.js"></script>
<script src="src/pages-apk.js"></script>
<script>
  var work = document.createElement('canvas'), tavern = document.createElement('canvas');
  work.width = tavern.width = 824; work.height = tavern.height = 1832;
  ApkPages.paintWork(work); ApkPages.paintTavern(tavern);
  var ww = new WaveExact(document.getElementById('c'), work, tavern);
  // 切换：ww.toggleMode()；点击底部：ww.tapAt(比例)
</script>
```

## 绝对禁止
- 不要改时间线、着色器和 `WaveExact` 里的 uniform 数值（BLUR 18、ABERRATION 0.35、AMPLITUDE 34 等），它们就是演示 APK 的数值。
- 不要把页面换成别的内容后仍称为「与演示一致」。
- 画布尺寸必须是 824×1832（或同比例的像素倍率），否则模糊与折射的像素尺度会不对。
