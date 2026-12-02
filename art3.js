/* =============================================================================
 * v3/src/art3.js — детализированные модели ИЗБУШКА v3.2.
 * Перенесено из v2/src/art.js: ёлки с тремя ярусами и снеговыми шапками,
 * декор (валуны/сугробы/лужи/хворост), слоёные игроки (рюкзак с брёвнами,
 * борода/капюшон, шарф, топор/факел, дыхание), четырёхлапые волки, духи,
 * вороны, лоси, черви, дышащее пламя, снег/виньетка.
 * Улучшено/новое (в v2 не было): изба на курьих ножках с бревенчатыми
 * стенами, дымящей трубой и походкой ног; мебель 6 станций; POI-иконки
 * встреч/торговцев/деревушек/радиолора; tier-окраска и ауры зверей;
 * сезонная метель и затемнение «Длинной ночи».
 * Только фигуры Canvas, без внешних ассетов и без зависимостей от v2.
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});
  var Art3 = {};

  // Примитивы, совместимые с mock-canvas оракула (без rotate/ellipse/gradient).
  function rr(ctx, x, y, w, h, r) {
    var rad = Math.max(0.5, Math.min(r, w / 2, h / 2));
    ctx.fillRect(x + rad, y, w - 2 * rad, h);
    ctx.fillRect(x, y + rad, w, h - 2 * rad);
    var cs = [[x + rad, y + rad], [x + w - rad, y + rad],
              [x + rad, y + h - rad], [x + w - rad, y + h - rad]];
    for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(cs[i][0], cs[i][1], rad, 0, 6.2832); ctx.fill(); }
  }
  function ellipse(ctx, x, y, rx, ry) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.max(0.001, rx), Math.max(0.001, ry));
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
  function poly(ctx, pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fill();
  }
  function label(ctx, s, x, y, color, size) {
    ctx.fillStyle = color || '#dfe9f2';
    ctx.font = (size || 9) + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(s), x, y);
  }

  // ---- ПЕРЕНЕСЕНО ИЗ v2: ёлка и декор --------------------------------------
  Art3.pine = function (ctx, x, y, sc, t, night, seed) {
    var dark = night ? 0.72 : 1;
    var sway = Math.sin(t * 1.1 + (seed || 0) * 2.3) * sc * 0.07;
    ctx.fillStyle = night ? 'rgba(0,0,0,.20)' : 'rgba(20,40,60,.16)';
    ellipse(ctx, x + sc * 0.25 + sway * 0.3, y + sc * 0.5, sc * 0.85, sc * 0.3);
    ctx.fillStyle = 'rgba(52,38,26,' + dark + ')';
    ctx.fillRect(x - sc * 0.09, y + sc * 0.35, sc * 0.18, sc * 0.5);
    for (var k = 0; k < 3; k++) {
      var oy = y - sc * (1.15 - k * 0.48), ww = sc * (0.58 + k * 0.16), kx = sway * (k + 1) / 3;
      ctx.fillStyle = (k % 2 === 0 ? 'rgba(16,42,40,' : 'rgba(22,54,50,') + dark + ')';
      poly(ctx, [[x + kx * 1.5, oy - sc * 0.75], [x + ww + kx, oy + sc * 0.28], [x - ww + kx, oy + sc * 0.28]]);
      ctx.fillStyle = night ? 'rgba(178,212,232,.42)' : 'rgba(222,240,250,.6)';
      poly(ctx, [[x + kx * 1.5, oy - sc * 0.75],
                 [x + ww * 0.42 + kx, oy - sc * 0.18 - Math.abs(kx) * 0.2],
                 [x - ww * 0.42 + kx, oy - sc * 0.18]]);
    }
  };
  Art3.decor = function (ctx, x, y, sc, type, t, night, seed) {
    var s = seed || 0;
    if (type === 'stone') {
      ctx.fillStyle = night ? 'rgba(18,30,42,.95)' : 'rgba(66,84,100,.9)';
      ellipse(ctx, x, y, sc * 0.5, sc * 0.32);
      ctx.fillStyle = night ? 'rgba(150,190,215,.22)' : 'rgba(225,240,250,.5)';
      ellipse(ctx, x - sc * 0.12, y - sc * 0.12, sc * 0.28, sc * 0.12);
    } else if (type === 'drift') {
      ctx.fillStyle = night ? 'rgba(120,165,195,.10)' : 'rgba(226,240,250,.16)';
      ellipse(ctx, x, y, sc * 1.1, sc * 0.34);
    } else if (type === 'puddle') {
      ctx.fillStyle = night ? 'rgba(90,150,190,.18)' : 'rgba(150,195,220,.25)';
      ellipse(ctx, x, y, sc * 0.7, sc * 0.28);
      ctx.strokeStyle = 'rgba(235,250,255,' + (0.15 + 0.25 * Math.max(0, Math.sin(t * 1.8 + s * 3))) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - sc * 0.4, y - sc * 0.05); ctx.lineTo(x + sc * 0.2, y + sc * 0.08); ctx.stroke();
    } else {
      ctx.strokeStyle = night ? 'rgba(60,52,40,.8)' : 'rgba(92,70,48,.75)';
      ctx.lineWidth = Math.max(1, sc * 0.09);
      ctx.beginPath(); ctx.moveTo(x - sc * 0.4, y); ctx.lineTo(x + sc * 0.4, y - sc * 0.18);
      ctx.moveTo(x + sc * 0.05, y - sc * 0.06); ctx.lineTo(x + sc * 0.18, y - sc * 0.35); ctx.stroke();
    }
  };

  // ---- ПЕРЕНЕСЕНО ИЗ v2 + адаптация: слоёный игрок --------------------------
  Art3.player = function (ctx, x, y, r, kind, pose, t) {
    var isJack = kind === 0 || kind === 'lumberjack';
    ctx.save();
    ctx.translate(x, y + (pose.sway || 0) * 0.3);
    // тень
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    ellipse(ctx, 0, r * 0.62, r * 0.82, r * 0.28);
    // рюкзак с брёвнами (Дровосек) / мешок (Искра)
    ctx.fillStyle = '#4a3524';
    rr(ctx, -r * 0.78, -r * 0.34, r * 0.48, r * 1.05, r * 0.14);
    var logs = isJack ? 3 : 0;
    for (var L = 0; L < logs; L++) {
      ctx.fillStyle = L % 2 ? '#8a6038' : '#a77645';
      rr(ctx, -r * 0.74, -r * 0.24 + L * r * 0.15, r * 0.40, r * 0.11, r * 0.05);
    }
    // ноги с походкой
    var sw1 = (pose.legL || 0) * r * 0.22, sw2 = (pose.legR || 0) * r * 0.22;
    ctx.fillStyle = isJack ? '#3b2b20' : '#5a3a2c';
    rr(ctx, -r * 0.38 + sw1, r * 0.22, r * 0.28, r * 0.62, r * 0.10);
    rr(ctx, r * 0.10 + sw2, r * 0.22, r * 0.28, r * 0.62, r * 0.10);
    ctx.fillStyle = '#241b14';
    rr(ctx, -r * 0.42 + sw1, r * 0.72, r * 0.34, r * 0.18, r * 0.06);
    rr(ctx, r * 0.06 + sw2, r * 0.72, r * 0.34, r * 0.18, r * 0.06);
    // тело: два тона вместо градиента
    ctx.fillStyle = isJack ? '#8a6642' : '#d2703f';
    rr(ctx, -r * 0.56, -r * 0.48, r * 1.12, r * 1.02, r * 0.26);
    ctx.fillStyle = isJack ? '#4e3724' : '#8d3f24';
    rr(ctx, -r * 0.56, r * 0.10, r * 1.12, r * 0.44, r * 0.20);
    // меховая опушка, пояс, пряжка
    ctx.fillStyle = isJack ? '#d8c4a0' : '#f0d2a8';
    rr(ctx, -r * 0.56, -r * 0.48, r * 1.12, r * 0.20, r * 0.10);
    ctx.fillStyle = '#33251a'; ctx.fillRect(-r * 0.56, r * 0.20, r * 1.12, r * 0.13);
    ctx.fillStyle = '#d8b46a'; ctx.fillRect(-r * 0.09, r * 0.20, r * 0.18, r * 0.13);
    // голова
    ctx.fillStyle = '#f0d4ac';
    ellipse(ctx, 0, -r * 0.68, r * 0.38, r * 0.38);
    if (isJack) {
      ctx.fillStyle = '#c9bba4';
      poly(ctx, [[-r * 0.34, -r * 0.60], [r * 0.34, -r * 0.60], [r * 0.22, -r * 0.28],
                 [0, -r * 0.38], [-r * 0.22, -r * 0.28]]);
      ctx.fillStyle = '#42301f'; rr(ctx, -r * 0.44, -r * 1.02, r * 0.88, r * 0.30, r * 0.12);
      ctx.fillStyle = '#2e2117'; rr(ctx, -r * 0.52, -r * 0.80, r * 1.04, r * 0.12, r * 0.05);
    } else {
      ctx.fillStyle = '#e08a3c'; ellipse(ctx, 0, -r * 0.82, r * 0.44, r * 0.36);
      ctx.fillStyle = '#f0d2a8'; ellipse(ctx, 0, -r * 0.66, r * 0.32, r * 0.30);
      var sw = Math.sin(t * 2) * r * 0.08;
      ctx.fillStyle = '#e8b04a';
      poly(ctx, [[-r * 0.30, -r * 0.46], [r * 0.30, -r * 0.46], [r * 0.34 + sw, -r * 0.18], [r * 0.06 + sw, -r * 0.30]]);
    }
    // глаза с миганием
    ctx.fillStyle = '#2b2118';
    var eh = r * 0.07 * (1 - (pose.blink || 0) * 0.85);
    if ((pose.blink || 0) > 0.75) {
      ctx.fillRect(-r * 0.20, -r * 0.70, r * 0.14, r * 0.035);
      ctx.fillRect(r * 0.06, -r * 0.70, r * 0.14, r * 0.035);
    } else {
      ellipse(ctx, -r * 0.13, -r * 0.68, r * 0.055, eh);
      ellipse(ctx, r * 0.13, -r * 0.68, r * 0.055, eh);
    }
    // румянец от холода
    if ((pose.warmth || 100) < 35) {
      ctx.fillStyle = 'rgba(230,120,110,.45)';
      ellipse(ctx, -r * 0.24, -r * 0.58, r * 0.09, r * 0.05);
      ellipse(ctx, r * 0.24, -r * 0.58, r * 0.09, r * 0.05);
    }
    // рука + топор / факел
    ctx.save();
    ctx.translate(r * 0.42, -r * 0.18);
    ctx.strokeStyle = isJack ? '#d8b890' : '#f0cba0';
    ctx.lineWidth = Math.max(2, r * 0.17); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 0.10, r * 0.52); ctx.stroke();
    if (isJack) {
      ctx.strokeStyle = '#a8824e'; ctx.lineWidth = Math.max(2, r * 0.12);
      ctx.beginPath(); ctx.moveTo(r * 0.10, r * 0.52); ctx.lineTo(r * 0.22, -r * 0.72); ctx.stroke();
      ctx.fillStyle = '#c2ced6';
      poly(ctx, [[r * 0.22, -r * 0.72], [r * 0.62, -r * 0.86], [r * 0.58, -r * 0.48], [r * 0.18, -r * 0.50]]);
    } else {
      ctx.strokeStyle = '#6b4527'; ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.beginPath(); ctx.moveTo(r * 0.10, r * 0.52); ctx.lineTo(r * 0.18, -r * 0.62); ctx.stroke();
      ctx.fillStyle = 'rgba(255,170,60,.30)'; ellipse(ctx, r * 0.18, -r * 0.72, r * 0.42, r * 0.48);
      ctx.fillStyle = '#ffd27a';
      poly(ctx, [[r * 0.18, -r * 1.12], [r * 0.40, -r * 0.62], [r * 0.18, -r * 0.50], [-r * 0.04, -r * 0.62]]);
    }
    ctx.restore();
    // пар от дыхания
    if ((pose.warmth || 100) < 60 && Math.sin(t * 2.1 + (isJack ? 0 : 1)) > 0.86) {
      ctx.fillStyle = 'rgba(220,240,255,.32)';
      ellipse(ctx, -r * 0.48, -r * 0.96, r * 0.18, r * 0.14);
      ellipse(ctx, -r * 0.72, -r * 1.12, r * 0.12, r * 0.10);
    }
    // ---- Состояния из v2/src/anim.js: замах, блок, перекат, сбор, лёжа, воскрешение
    var state = pose.state || 'idle';
    if (state === 'attack') {
      ctx.strokeStyle = 'rgba(255,230,170,.75)'; ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.beginPath(); ctx.arc(r * 0.42, -r * 0.18, r * 1.15, -1.9, -0.35); ctx.stroke();
      if ((pose.swing || 0) > 0.35) {
        ctx.fillStyle = 'rgba(255,245,205,.8)';
        ellipse(ctx, r * 0.55, -r * 0.95, r * 0.3, r * 0.3);
      }
    } else if (state === 'block') {
      ctx.strokeStyle = 'rgba(255,215,140,.85)'; ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.beginPath(); ctx.arc(0, -r * 0.25, r * 1.05, -1.15, 1.15); ctx.stroke();
      ctx.fillStyle = 'rgba(255,215,140,.12)';
      ctx.beginPath(); ctx.arc(0, -r * 0.25, r * 1.05, -1.15, 1.15); ctx.fill();
    } else if (state === 'dodge') {
      for (var dg = 1; dg <= 3; dg++) {
        ctx.fillStyle = 'rgba(190,225,255,' + (0.16 / dg) + ')';
        ellipse(ctx, -r * dg * 0.5, 0, r * 0.52, r * 0.78);
      }
    } else if (state === 'harvest' || state === 'sync') {
      ctx.strokeStyle = state === 'sync' ? 'rgba(255,225,150,.6)' : 'rgba(200,225,255,.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 1.15, 0, 6.2832); ctx.stroke();
    } else if (state === 'revive') {
      ctx.strokeStyle = 'rgba(160,240,170,.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 1.3, 0, 6.2832); ctx.stroke();
    } else if (state === 'ability') {
      ctx.strokeStyle = 'rgba(255,220,140,.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, 6.2832); ctx.stroke();
    }
    if (state === 'down') ctx.globalAlpha = 0.55;
    if ((pose.hurt || 0) > 0) {
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      rr(ctx, -r * 0.58, -r * 1.05, r * 1.16, r * 1.7, r * 0.26);
    }
    ctx.restore();
    // полоски HP/тепла и имя
    var bw = r * 2.3, by = y - r * 1.95;
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x - bw / 2 - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = '#e2725b'; ctx.fillRect(x - bw / 2, by, bw * ((pose.hp || 100) / 100), 3);
    ctx.fillStyle = '#8fd6ff'; ctx.fillRect(x - bw / 2, by + 3.5, bw * ((pose.warmth || 100) / 100), 1.6);
    if (pose.name) label(ctx, pose.name, x, y - r * 2.35, isJack ? '#9fd8ff' : '#ffb3c7', 9);
  };

  // ---- ПЕРЕНЕСЕНО ИЗ v2 + УЛУЧШЕНО: звери с tier-окраской и аурами -----------
  Art3.beast = function (ctx, x, y, r, name, tier, aggressive, t) {
    var kind = name === 'Дух' ? 'spirit' : name === 'Лось' ? 'moose' :
               name === 'Ворона' ? 'raven' : name === 'Червь' ? 'worm' : 'wolf';
    var tint = ['#5a6570', '#6b7b8a', '#7a6a8a', '#8a5a5a'][Math.min(3, tier || 0)];
    ctx.save();
    ctx.translate(x, y);
    // тень
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ellipse(ctx, r * 0.15, r * 0.58, r * 0.82, r * 0.26);
    if (kind === 'wolf' || kind === 'moose') {
      var legPh = Math.sin(t * 4 + x * 0.1);
      ctx.fillStyle = '#3c464f';
      rr(ctx, -r * 0.46, r * 0.20 + legPh * r * 0.12, r * 0.22, r * 0.62, r * 0.08);
      rr(ctx, r * 0.24, r * 0.20 - legPh * r * 0.12, r * 0.22, r * 0.62, r * 0.08);
      rr(ctx, -r * 0.46, r * 0.20 - legPh * r * 0.12, r * 0.22, r * 0.62, r * 0.08);
      rr(ctx, r * 0.24, r * 0.20 + legPh * r * 0.12, r * 0.22, r * 0.62, r * 0.08);
      ctx.fillStyle = tint;
      ellipse(ctx, 0, 0, r * 0.62, r * 1.02);
      ctx.fillStyle = '#7d8892';
      ellipse(ctx, 0, -r * 0.55, r * 0.48, r * 0.40);
      ctx.strokeStyle = tint; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, r * 0.85);
      ctx.lineTo(r * 0.75, r * 0.78 + Math.sin(t * 3) * r * 0.2); ctx.stroke();
      ctx.fillStyle = '#3c464f';
      poly(ctx, [[-r * 0.42, -r * 1.12], [-r * 0.58, -r * 1.55], [-r * 0.12, -r * 1.28]]);
      poly(ctx, [[r * 0.42, -r * 1.12], [r * 0.58, -r * 1.55], [r * 0.12, -r * 1.28]]);
      ctx.fillStyle = tint; ellipse(ctx, 0, -r * 0.92, r * 0.50, r * 0.43);
      ctx.fillStyle = '#98a3ac'; ellipse(ctx, 0, -r * 0.88, r * 0.24, r * 0.20);
      ctx.fillStyle = '#1a1410'; ellipse(ctx, 0, -r * 1.02, r * 0.08, r * 0.07);
      ctx.fillStyle = 'rgba(220,240,252,.28)'; ellipse(ctx, 0, -r * 0.45, r * 0.40, r * 0.16);
      if (kind === 'moose') {
        ctx.strokeStyle = '#d8c4a0'; ctx.lineWidth = Math.max(2, r * 0.12); ctx.lineCap = 'round';
        for (var mo = -1; mo <= 1; mo += 2) {
          ctx.beginPath(); ctx.moveTo(mo * r * 0.35, -r * 1.25);
          ctx.lineTo(mo * r * 0.85, -r * 1.7); ctx.lineTo(mo * r * 1.15, -r * 1.35); ctx.stroke();
        }
      }
    } else if (kind === 'spirit') {
      var hy = Math.sin(t * 2) * r * 0.12;
      ctx.fillStyle = 'rgba(150,225,255,.22)'; ellipse(ctx, 0, hy, r * 1.1, r * 1.35);
      ctx.fillStyle = 'rgba(178,235,255,.75)';
      poly(ctx, [[0, -r * 1.5 + hy], [r * 0.75, -r * 0.2 + hy], [r * 0.42, r * 0.9 + hy],
                 [0, r * 0.45 + hy], [-r * 0.42, r * 0.9 + hy], [-r * 0.75, -r * 0.2 + hy]]);
      ctx.fillStyle = '#eaffff'; ellipse(ctx, 0, -r * 0.45 + hy, r * 0.20, r * 0.24);
      for (var sI = 0; sI < 5; sI++) {
        var aI = t * 1.4 + sI * 1.26;
        ctx.fillStyle = 'rgba(220,248,255,.5)';
        ellipse(ctx, Math.cos(aI) * r * 1.1, Math.sin(aI) * r * 1.1 + hy, r * 0.08, r * 0.08);
      }
    } else if (kind === 'raven') {
      var flap = Math.sin(t * 6) * r * 0.4;
      ctx.fillStyle = '#141b24';
      poly(ctx, [[0, 0], [-r * 1.7, -r * 0.5 - flap], [-r * 0.45, r * 0.18]]);
      poly(ctx, [[0, 0], [r * 1.7, -r * 0.5 - flap], [r * 0.45, r * 0.18]]);
      ellipse(ctx, 0, 0, r * 0.36, r * 0.58);
      ctx.fillStyle = '#d8a548';
      poly(ctx, [[-r * 0.12, -r * 0.55], [r * 0.12, -r * 0.55], [0, -r * 0.9]]);
    } else {
      ctx.fillStyle = '#8fa2ae';
      for (var wi = 3; wi >= 0; wi--)
        ellipse(ctx, 0, -r * 0.8 + wi * r * 0.42, r * (0.5 - wi * 0.05), r * 0.3);
    }
    ctx.restore();
    // Улучшения v3: аура агрессии, корона элиты, имя, полоска HP
    if (aggressive) {
      ctx.strokeStyle = 'rgba(255,120,100,.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, 6.2832); ctx.stroke();
    }
    if ((tier || 0) >= 2) {
      ctx.strokeStyle = 'rgba(255,190,110,.9)'; ctx.lineWidth = 2;
      poly(ctx, [[x - r * 0.4, y - r * 1.35], [x - r * 0.2, y - r * 1.75], [x, y - r * 1.4],
                 [x + r * 0.2, y - r * 1.75], [x + r * 0.4, y - r * 1.35]]);
    }
    if (name) label(ctx, name, x, y - r * 2.1, '#cfe0ee', 8);
    var bw = r * 2.2;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - bw / 2 - 1, y - r * 1.85, bw + 2, 4);
    ctx.fillStyle = '#d9a05b'; ctx.fillRect(x - bw / 2, y - r * 1.85 + 0.5, bw, 3);
  };

  // ---- НОВОЕ (в v2 не было): ИЗБА НА КУРЬИХ НОЖКАХ ---------------------------
  Art3.hut = function (ctx, x, y, r, pose, heat, t) {
    var heatK = Math.max(0, Math.min(1, (heat || 0) / 100));
    // тёплое пятно и кольцо света
    ctx.fillStyle = 'rgba(255,160,70,.10)'; ellipse(ctx, x, y + r * 0.9, r * 1.9, r * 0.6);
    ctx.strokeStyle = 'rgba(255,190,110,.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, 6.2832); ctx.stroke();
    // Курьи ножки: две лапы с походкой, колено, три пальца, перья
    for (var i = 0; i < 2; i++) {
      var side = i === 0 ? -1 : 1;
      var lift = (i === 0 ? (pose.legL || 0) : (pose.legR || 0)) * r * 0.18;
      var lx = x + side * r * 0.62, ly = y + r * 0.75 + lift;
      ctx.strokeStyle = '#c99a4e'; ctx.lineWidth = Math.max(2, r * 0.14); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(lx, y + r * 0.35); ctx.lineTo(lx + side * r * 0.1, ly); ctx.stroke();
      ctx.fillStyle = '#a8793c'; ellipse(ctx, lx + side * r * 0.1, y + r * 0.32, r * 0.16, r * 0.16);
      ctx.strokeStyle = '#d9b46a'; ctx.lineWidth = Math.max(1.5, r * 0.09);
      for (var toe = -1; toe <= 1; toe++) {
        ctx.beginPath(); ctx.moveTo(lx + side * r * 0.1, ly);
        ctx.lineTo(lx + side * r * 0.1 + toe * r * 0.28, ly + r * 0.22); ctx.stroke();
      }
      // перья на голени
      ctx.fillStyle = '#e0c48a';
      for (var f = 0; f < 3; f++)
        ellipse(ctx, lx - side * r * 0.08 - f * r * 0.06, y + r * 0.45 + f * r * 0.1, r * 0.10, r * 0.06);
    }
    // Сруб: горизонтальные брёвна с тёмными швами и угловыми врубками
    var bx = x - r * 1.15, by = y - r * 0.85, bw = r * 2.3, bh = r * 1.25;
    ctx.fillStyle = '#4a3524'; rr(ctx, bx, by, bw, bh, r * 0.12);
    for (var row = 0; row < 5; row++) {
      var ry = by + row * (bh / 5);
      ctx.fillStyle = row % 2 ? '#7a5636' : '#8a6038';
      ctx.fillRect(bx + r * 0.06, ry + 1, bw - r * 0.12, bh / 5 - 2);
      ctx.fillStyle = 'rgba(40,26,16,.55)'; ctx.fillRect(bx + r * 0.06, ry + bh / 5 - 2, bw - r * 0.12, 2);
    }
    ctx.fillStyle = '#3a2818';
    ctx.fillRect(bx - r * 0.08, by, r * 0.16, bh);
    ctx.fillRect(bx + bw - r * 0.08, by, r * 0.16, bh);
    // Крыша с снеговой шапкой, резным коньком и сосульками
    ctx.fillStyle = '#5a3a20';
    poly(ctx, [[x - r * 1.35, by], [x, by - r * 0.95], [x + r * 1.35, by],
               [x + r * 1.15, by + r * 0.12], [x - r * 1.15, by + r * 0.12]]);
    ctx.fillStyle = 'rgba(226,240,250,.85)';
    poly(ctx, [[x - r * 1.35, by], [x, by - r * 0.95], [x + r * 1.35, by],
               [x + r * 0.9, by - r * 0.20], [x, by - r * 0.78], [x - r * 0.9, by - r * 0.20]]);
    ctx.fillStyle = '#d9a05b';
    ctx.fillRect(x - r * 0.06, by - r * 1.08, r * 0.12, r * 0.25);
    for (var ic = 0; ic < 4; ic++) {
      ctx.fillStyle = 'rgba(200,235,250,.7)';
      ctx.fillRect(x - r * 1.1 + ic * r * 0.7, by + r * 0.10, r * 0.05, r * 0.18 + (ic % 2) * r * 0.08);
    }
    // Окно с тёплым светом и крестовой рамой
    var wx = x + r * 0.35, wy = y - r * 0.35;
    ctx.fillStyle = 'rgba(255,190,90,' + (0.35 + heatK * 0.55) + ')';
    ctx.fillRect(wx - r * 0.28, wy - r * 0.24, r * 0.56, r * 0.48);
    ctx.strokeStyle = '#3a2818'; ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.strokeRect(wx - r * 0.28, wy - r * 0.24, r * 0.56, r * 0.48);
    ctx.beginPath(); ctx.moveTo(wx, wy - r * 0.24); ctx.lineTo(wx, wy + r * 0.24);
    ctx.moveTo(wx - r * 0.28, wy); ctx.lineTo(wx + r * 0.28, wy); ctx.stroke();
    // Дверь с ручкой
    ctx.fillStyle = '#3a2818'; rr(ctx, x - r * 0.85, y - r * 0.05, r * 0.42, r * 0.8, r * 0.06);
    ctx.fillStyle = '#d8b46a'; ellipse(ctx, x - r * 0.52, y + r * 0.32, r * 0.05, r * 0.05);
    // Труба и дым (детерминированный)
    ctx.fillStyle = '#5a3a20'; ctx.fillRect(x - r * 0.72, by - r * 0.85, r * 0.26, r * 0.5);
    ctx.fillStyle = 'rgba(210,225,235,.30)';
    for (var sm = 0; sm < 4; sm++) {
      var sy = by - r * 1.0 - sm * r * 0.28;
      var sx = x - r * 0.6 + Math.sin(t * 1.3 + sm) * r * (0.2 + sm * 0.12);
      ellipse(ctx, sx, sy, r * (0.18 + sm * 0.06), r * 0.12);
    }
    // Удар лягания
    if ((pose.stomp || 0) > 0) {
      ctx.strokeStyle = 'rgba(255,215,140,.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y + r * 0.6, r * (1.2 + (pose.stomp || 0)), 0, 6.2832); ctx.stroke();
    }
    label(ctx, 'ИЗБА', x, by - r * 1.25, '#ffd9a0', 9);
  };

  // ---- ПЕРЕНЕСЕНО ИЗ v2 + УЛУЧШЕНО: пламя печи ------------------------------
  Art3.flame = function (ctx, x, y, r, heat, t) {
    var k = Math.max(0.15, Math.min(1, (heat || 0) / 100));
    ctx.fillStyle = 'rgba(255,150,50,.14)'; ellipse(ctx, x, y, r * 1.4, r * 1.4);
    for (var i = 0; i < 3; i++) {
      var ph = t * 5.2 + i * 2.1;
      var h = r * (0.7 + 0.3 * Math.sin(ph)) * (0.4 + 0.8 * k);
      ctx.fillStyle = i === 0 ? 'rgba(255,110,40,.85)' : i === 1 ? 'rgba(255,170,60,.9)' : '#ffe08a';
      poly(ctx, [[x + (i - 1) * r * 0.25, y + r * 0.35],
                 [x + (i - 1) * r * 0.25 - r * 0.28, y - h * 0.4],
                 [x + (i - 1) * r * 0.25, y - h],
                 [x + (i - 1) * r * 0.25 + r * 0.28, y - h * 0.4]]);
    }
    // Угли и дым
    for (var e = 0; e < 5; e++) {
      var ey = y - r * 0.5 - ((t * 18 + e * 7) % (r * 1.6));
      ctx.fillStyle = 'rgba(255,190,100,' + (0.5 - e * 0.08) + ')';
      ellipse(ctx, x + Math.sin(t * 3 + e) * r * 0.5, ey, r * 0.07, r * 0.07);
    }
  };

  // ---- НОВОЕ: POI-иконки -----------------------------------------------------
  Art3.poi = function (ctx, x, y, kind, labelText, t) {
    ctx.strokeStyle = 'rgba(255,220,150,.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, 11 + Math.sin(t * 2) * 1.5, 0, 6.2832); ctx.stroke();
    if (kind === 'village') {
      ctx.fillStyle = '#7fd4ef'; ctx.fillRect(x - 6, y - 3, 12, 9);
      ctx.fillStyle = '#c8f4ff';
      poly(ctx, [[x - 8, y - 3], [x, y - 10], [x + 8, y - 3]]);
      ctx.fillStyle = '#27414f'; ctx.fillRect(x - 2, y + 1, 4, 5);
    } else if (kind === 'event') {
      ctx.fillStyle = '#c9a7ff';
      poly(ctx, [[x, y - 9], [x + 7, y], [x, y + 9], [x - 7, y]]);
      ctx.fillStyle = '#2a1c3a'; ellipse(ctx, x, y, 2.5, 2.5);
    } else if (kind === 'trader') {
      ctx.fillStyle = '#d9a05b'; ctx.fillRect(x - 8, y - 4, 16, 7);
      ctx.fillStyle = '#3a2818';
      ellipse(ctx, x - 5, y + 5, 3, 3); ellipse(ctx, x + 5, y + 5, 3, 3);
      ctx.fillStyle = '#7fd4ef'; ctx.fillRect(x - 7, y - 9, 14, 4);
    } else if (kind === 'radio') {
      ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, y - 6); ctx.stroke();
      ctx.fillStyle = '#9fe8ff'; ellipse(ctx, x, y - 7, 3, 3);
      ctx.strokeStyle = 'rgba(159,232,255,.6)';
      ctx.beginPath(); ctx.arc(x, y - 7, 7, -0.8, 0.8); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y - 7, 10, -0.8, 0.8); ctx.stroke();
    } else if (kind === 'coal') {
      ctx.fillStyle = '#8a6038';
      for (var l = 0; l < 3; l++) ctx.fillRect(x - 8, y - 6 + l * 4, 16, 3);
      ctx.fillStyle = '#ffb347'; ellipse(ctx, x, y - 8, 3, 3);
    } else {
      ctx.fillStyle = '#ffe9a8'; poly(ctx, [[x, y - 8], [x + 3, y - 2], [x + 8, y],
        [x + 3, y + 2], [x, y + 8], [x - 3, y + 2], [x - 8, y], [x - 3, y - 2]]);
    }
    if (labelText) label(ctx, labelText, x, y + 17, '#cfe0ee', 8);
  };

  // ---- НОВОЕ: мебель активных станций ----------------------------------------
  Art3.station = function (ctx, x, y, w, h, id, cd, t, heat) {
    ctx.save();
    ctx.fillStyle = cd > 0 ? '#2a2118' : '#4a3524';
    rr(ctx, x, y, w, h, 4);
    ctx.strokeStyle = cd > 0 ? '#5a4630' : '#d9a05b'; ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    var cx = x + w / 2, cy = y + h / 2;
    if (id === 'stove') { Art3.flame(ctx, cx, cy + 2, Math.min(w, h) * 0.45, heat || 60, t); }
    else if (id === 'bench') {
      ctx.fillStyle = '#8a6038'; ctx.fillRect(x + 4, cy - 3, w - 8, 6);
      ctx.fillStyle = '#3a2818'; ctx.fillRect(x + 6, cy + 3, 3, h / 2 - 5);
      ctx.fillRect(x + w - 9, cy + 3, 3, h / 2 - 5);
      ctx.fillStyle = '#c2ced6'; ctx.fillRect(x + w / 2 - 5, cy - 8, 10, 4);
    } else if (id === 'shutter') {
      ctx.fillStyle = '#9fd8ff';
      poly(ctx, [[cx, y + 3], [x + w - 3, cy], [cx, y + h - 3], [x + 3, cy]]);
    } else if (id === 'lantern') {
      ctx.strokeStyle = '#d9a05b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, y + 2); ctx.lineTo(cx, cy - 5); ctx.stroke();
      ctx.fillStyle = '#ffe08a'; ellipse(ctx, cx, cy + 2, 5, 6);
    } else if (id === 'chest') {
      ctx.fillStyle = '#7a5636'; ctx.fillRect(x + 4, cy - 4, w - 8, h / 2);
      ctx.fillStyle = '#d8b46a'; ctx.fillRect(cx - 2, cy - 4, 4, 6);
    } else {
      ctx.fillStyle = '#c05060'; rr(ctx, x + 4, cy - 2, w - 8, 8, 3);
      ctx.fillStyle = '#f0d2a8'; ellipse(ctx, x + 9, cy - 3, 4, 4);
    }
    if (cd > 0) {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x, y, w, h);
      label(ctx, Math.ceil(cd) + 'с', cx, cy, '#8ba3b8', 9);
    }
    ctx.restore();
  };

  // ---- ПЕРЕНЕСЕНО ИЗ v2 + сезонность: погода и виньетка ---------------------
  Art3.weather = function (ctx, W, H, t, seasonName, dark) {
    var n = seasonName === 'Метель' ? 70 : (dark ? 45 : 22);
    ctx.strokeStyle = dark ? 'rgba(210,230,245,.28)' : 'rgba(210,230,245,.16)';
    ctx.lineWidth = 1;
    for (var i = 0; i < n; i++) {
      var fx = (i * 73 + t * (seasonName === 'Метель' ? 95 : 37)) % W;
      var fy = (i * 41 + t * (seasonName === 'Метель' ? 130 : 53)) % H;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 4, fy + 5); ctx.stroke();
    }
    if (seasonName === 'Метель') {
      ctx.strokeStyle = 'rgba(200,225,245,.12)';
      for (var g = 0; g < 6; g++) {
        var gy = (g * 97 + t * 40) % H;
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy - 12); ctx.stroke();
      }
    }
  };
  Art3.vignette = function (ctx, W, H, dark) {
    var a = dark ? 0.5 : 0.3;
    ctx.fillStyle = 'rgba(4,9,16,' + a + ')';
    ctx.fillRect(0, 0, W, 18); ctx.fillRect(0, H - 18, W, 18);
    ctx.fillRect(0, 0, 18, H); ctx.fillRect(W - 18, 0, 18, H);
    ctx.fillStyle = 'rgba(4,9,16,' + (a * 0.4) + ')';
    ctx.fillRect(0, 18, W, 10); ctx.fillRect(0, H - 28, W, 10);
  };

  LCF3.Art3 = Art3;
  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
