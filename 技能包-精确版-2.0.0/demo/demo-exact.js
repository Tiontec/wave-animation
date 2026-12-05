/* 演示：与安卓演示 APK 相同的页面、相同的点击规则（点底部即切换），动画由 WaveExact 逐行移植而来 */
(function () {
  'use strict';
  var canvas = document.getElementById('c');
  var hint = document.getElementById('hint');
  var btn = document.getElementById('go');
  var W = 412 * 2, H = 916 * 2;                 // 824 × 1832（pixRatio 2）
  canvas.width = W; canvas.height = H;
  var work = document.createElement('canvas'), tavern = document.createElement('canvas');
  work.width = tavern.width = W; work.height = tavern.height = H;
  ApkPages.paintWork(work);
  ApkPages.paintTavern(tavern);
  var ww;
  try {
    ww = new WaveExact(canvas, work, tavern);
  } catch (e) {
    hint.textContent = '无法启动：' + e.message;
    return;
  }
  canvas.addEventListener('click', function (ev) {
    var r = canvas.getBoundingClientRect();
    ww.tapAt((ev.clientY - r.top) / r.height);
  });
  btn.addEventListener('click', function () { ww.toggleMode(); });
  function label() {
    if (ww.isWaving()) hint.textContent = ww.waveSign > 0 ? '前进中（底部点击可反向）' : '返回中';
    else hint.textContent = ww.endedRevealed() ? '当前：酒馆（点底部「切换」返回）' : '当前：工作区（点底部「切换」）';
    requestAnimationFrame(label);
  }
  requestAnimationFrame(label);
})();
