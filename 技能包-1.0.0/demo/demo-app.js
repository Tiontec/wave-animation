/* 演示页面：工作区（旧页）⇄ 酒馆（新页），和安卓演示 APP 的页面内容一致 */
(function () {
  'use strict';
  var K = 2;                 // 画布内部分辨率 = 逻辑 360 宽 × 2
  var W = 720, H = 1520;

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function font(g, px, weight) {
    g.font = (weight || '400') + ' ' + (px * K) + 'px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';
  }
  function newPage() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    return c;
  }

  function drawWork(c) {
    var g = c.getContext('2d');
    g.fillStyle = '#f2f2f7'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#6d4aff'; g.fillRect(0, 0, W, 96 * K);
    g.fillStyle = '#ffffff'; font(g, 18, '600');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('工作区 · DeepSeek Harness', W / 2, 48 * K);
    var msgs = [
      ['l', '你好！这是波浪切换动效的 demo。'],
      ['r', '点下面的「切换」按钮看看 ✨'],
      ['l', '这里是工作区页面，用来和酒馆对比。'],
      ['r', '快看！波浪边缘会钻出新界面…']
    ];
    var y = 130 * K;
    font(g, 14);
    msgs.forEach(function (m) {
      var txt = m[1];
      var tw = g.measureText(txt).width;
      var pad = 14 * K, bw = tw + pad * 2, bh = 36 * K;
      var x = m[0] === 'l' ? 16 * K : W - 16 * K - bw;
      g.fillStyle = m[0] === 'l' ? '#ffffff' : '#6d4aff';
      rr(g, x, y, bw, bh, 14 * K); g.fill();
      g.fillStyle = m[0] === 'l' ? '#222222' : '#ffffff';
      g.textAlign = 'left';
      g.fillText(txt, x + pad, y + bh / 2);
      y += bh + 14 * K;
    });
    g.fillStyle = '#ffffff';
    rr(g, 16 * K, H - 170 * K, W - 76 * K, 44 * K, 22 * K); g.fill();
    g.fillStyle = '#9a9aa4'; font(g, 14); g.textAlign = 'left';
    g.fillText('给 AI 发消息…', 30 * K, H - 170 * K + 22 * K);
    g.fillStyle = '#6d4aff';
    g.beginPath(); g.arc(W - 38 * K, H - 170 * K + 22 * K, 22 * K, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    rr(g, W / 2 - 110 * K, H - 96 * K, 220 * K, 40 * K, 20 * K); g.fill();
    g.fillStyle = '#6d4aff'; font(g, 14, '600'); g.textAlign = 'center';
    g.fillText('⇄ 切换到「酒馆」', W / 2, H - 96 * K + 20 * K);
  }

  function drawTavern(c) {
    var g = c.getContext('2d');
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1d1410'); grd.addColorStop(1, '#2b1d14');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#e7b766'; font(g, 20, '700');
    g.fillText('🍺 酒馆', W / 2, 56 * K);
    font(g, 12); g.fillStyle = '#a88a5c';
    g.fillText('酒保：SillyTavern', W / 2, 84 * K);
    var cards = [
      ['龙的酒馆密闻', '酒馆里传来一阵一阵的喧哗声…', '#7a3b12'],
      ['雾港夜航', '汽笛穿过海雾，船灯一闪一闪…', '#123e6b'],
      ['雪落山庄', '炉火噼啪作响，门外是漫天风雪…', '#3b2e6b']
    ];
    var y = 120 * K;
    cards.forEach(function (cd) {
      g.fillStyle = cd[2];
      rr(g, 16 * K, y, W - 32 * K, 96 * K, 16 * K); g.fill();
      g.fillStyle = '#ffffff'; font(g, 16, '600'); g.textAlign = 'left';
      g.fillText(cd[0], 32 * K, y + 28 * K);
      g.fillStyle = 'rgba(255,255,255,0.72)'; font(g, 12);
      g.fillText(cd[1], 32 * K, y + 56 * K);
      y += 112 * K;
    });
    g.fillStyle = '#e7b766';
    rr(g, W / 2 - 110 * K, H - 96 * K, 220 * K, 40 * K, 20 * K); g.fill();
    g.fillStyle = '#1d1410'; font(g, 14, '600'); g.textAlign = 'center';
    g.fillText('⇄ 切换到「工作区」', W / 2, H - 96 * K + 20 * K);
  }

  var canvas = document.getElementById('c');
  var btn = document.getElementById('go');
  var hint = document.getElementById('hint');
  var pageA = newPage(), pageB = newPage();
  drawWork(pageA);
  drawTavern(pageB);

  var ww;
  try {
    ww = new WaveWeb(canvas, pageA, pageB);
  } catch (e) {
    hint.textContent = '无法启动：' + e.message;
    btn.disabled = true;
    return;
  }

  function label() {
    var st = ww.state();
    btn.textContent = st.target === 1 ? '⇄ 返回工作区' : '⇄ 切换到酒馆';
    if (st.moving) hint.textContent = st.target === 1 ? '正在前进（约 3.6 秒）' : '正在返回（约 2.5 秒）';
    else hint.textContent = st.s > 0.5 ? '当前：酒馆（点按钮返回）' : '当前：工作区（点按钮切换）';
  }
  btn.addEventListener('click', function () { ww.toggle(); label(); });
  ww.onDone = function () { label(); };
  var raf = function () { label(); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
})();
