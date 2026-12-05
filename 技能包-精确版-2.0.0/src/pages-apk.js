/* 演示 APK 的两个页面（逐项照搬 MainActivity.java 的 paintWork / paintTavern / paintModePill）
 * 逻辑尺寸：宽 412、高 916，像素倍率 S = 2，所以画布为 824 × 1832。
 */
(function (global) {
  'use strict';
  var S = 2, LW = 412, LH = 916;

  function argb(c) {
    var a = ((c >>> 24) & 255) / 255, r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(4) + ')';
  }
  function font(px, weight) {
    return (weight || 400) + ' ' + px + 'px "Noto Sans CJK SC","Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // 底部「≡ 切换」胶囊（paintModePill）：srcRect = (20, LH-92, LW-40, 58)
  function paintModePill(g, dark) {
    var x = 20 * S, y = (LH - 92) * S, pw = (LW - 40) * S, ph = 58 * S;
    g.fillStyle = argb(dark ? 0xB3241A12 : 0xE6FFFFFF);
    rr(g, x, y, pw, ph, ph / 2); g.fill();
    g.lineWidth = 1.5 * S;
    g.strokeStyle = argb(dark ? 0x66FFC878 : 0x336750A4);
    rr(g, x, y, pw, ph, ph / 2); g.stroke();
    g.fillStyle = argb(dark ? 0xFFFFC878 : 0xFF6750A4);
    g.font = font(16 * S, 500);
    var label = '≡ 切换';
    var tw = g.measureText(label).width;
    g.fillText(label, x + (pw - tw) / 2, y + ph / 2 + 6 * S);
  }

  // 工作区（paintWork）
  function paintWork(cv) {
    var w = cv.width, h = cv.height, g = cv.getContext('2d');
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = argb(0xFFF6F4EF); g.fillRect(0, 0, w, h);
    g.fillStyle = argb(0xFF6750A4); g.fillRect(0, 0, w, 56 * S);
    g.fillStyle = argb(0xFFFFFFFF); g.font = font(20 * S, 500);
    g.fillText('工作区 · DeepSeek Harness', 16 * S, 36 * S);
    var texts = [
      '你好！这是波浪切换动画的 demo。',
      '点下面的「模式」按钮切到酒馆看看 ✨',
      '这道扭曲波来自 Libraries.dev，着色器是原文件哦。',
      '快看！色彩边缘会贴着屏幕慢慢淡出。'
    ];
    var bubbleBg = [0xFFE8E2F4, 0xFF6750A4, 0xFFE8E2F4, 0xFF6750A4];
    var bubbleFg = [0xFF1B1B1F, 0xFFFFFFFF, 0xFF1B1B1F, 0xFFFFFFFF];
    var y = 80 * S;
    for (var i = 0; i < texts.length; i++) {
      var mine = (i % 2) === 1;
      g.font = font(15 * S, 400);
      var tw = g.measureText(texts[i]).width + 32 * S;
      var bw2 = Math.min(tw, w - 96 * S);
      var left = mine ? w - 16 * S - bw2 : 16 * S;
      g.fillStyle = argb(bubbleBg[i]);
      rr(g, left, y, bw2, 44 * S, 14 * S); g.fill();
      g.fillStyle = argb(bubbleFg[i]);
      g.fillText(texts[i], left + 16 * S, y + 28 * S);
      y += 58 * S;
    }
    var inputY = (LH - 160) * S;
    g.fillStyle = argb(0xFFFFFFFF);
    rr(g, 16 * S, inputY, (w - 76 * S) - 16 * S, 48 * S, 24 * S); g.fill();
    g.fillStyle = argb(0xFF938F99); g.font = font(15 * S, 400);
    g.fillText('给 AI 发消息…', 32 * S, inputY + 30 * S);
    g.fillStyle = argb(0xFF6750A4);
    g.beginPath(); g.arc(w - 48 * S, inputY + 24 * S, 22 * S, 0, Math.PI * 2); g.fill();
    g.fillStyle = argb(0xFFFFFFFF); g.font = font(20 * S, 700);
    g.fillText('➤', w - 56 * S, inputY + 31 * S);
    paintModePill(g, false);
  }

  // 酒馆（paintTavern）
  function paintTavern(cv) {
    var w = cv.width, h = cv.height, g = cv.getContext('2d');
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    var lg = g.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, argb(0xFF221812)); lg.addColorStop(1, argb(0xFF120D09));
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
    var rg = g.createRadialGradient(w * 0.7, h * 0.25, 0, w * 0.7, h * 0.25, w * 0.9);
    rg.addColorStop(0, argb(0x33FFB35A)); rg.addColorStop(1, argb(0x00000000));
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
    g.fillStyle = argb(0xFFFFC878); g.font = font(34 * S, 500);
    g.fillText('🍻 酒馆', 20 * S, 64 * S);
    g.fillStyle = argb(0xFFB99B72); g.font = font(14 * S, 400);
    g.fillText('跑团 · 角色扮演 · SillyTavern', 20 * S, 88 * S);
    var titles = ['龙的酒馆密闻', '雾港夜航', '雪落山庄'];
    var descs = ['酒保擦着杯子：今晚的客人有点不一样……', '汽笛响了三声，你说：这趟船我去定了。', '炉火噼啪作响，门外的脚印很快被盖住。'];
    var grads = [[0xFF4A2C18, 0xFF8A4B22], [0xFF1C2C3C, 0xFF2E5A7A], [0xFF2A2330, 0xFF5A4A7A]];
    var y = 112 * S;
    for (var i = 0; i < 3; i++) {
      var gg = g.createLinearGradient(0, y, w, y + 92 * S);
      gg.addColorStop(0, argb(grads[i][0])); gg.addColorStop(1, argb(grads[i][1]));
      g.fillStyle = gg;
      rr(g, 16 * S, y, (w - 16 * S) - 16 * S, 92 * S, 16 * S); g.fill();
      g.fillStyle = argb(0xFFF5E6D0); g.font = font(17 * S, 500);
      g.fillText(titles[i], 32 * S, y + 34 * S);
      g.fillStyle = argb(0xFFC9B295); g.font = font(13 * S, 400);
      g.fillText(descs[i], 32 * S, y + 62 * S);
      y += 106 * S;
    }
    g.fillStyle = argb(0xFF8A7358); g.font = font(12 * S, 400);
    g.fillText('从「工作区」切换过来的那一道波，就是本 demo 的主角', 16 * S, (LH - 170) * S);
    paintModePill(g, true);
  }

  global.ApkPages = { paintWork: paintWork, paintTavern: paintTavern, S: S, LW: LW, LH: LH };
})(typeof window !== 'undefined' ? window : this);
