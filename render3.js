/* =============================================================================
 * v3/src/render3.js — Canvas «СРЕЗ ИЗБЫ + ОКНО» для ИЗБУШКА v3.1.
 * Только фигуры Canvas, без внешних ассетов. Split по ЗОНЕ, оверлеи встреч/
 * магазина/бартера/верстака, активные станции, летопись и кодекс, анимации.
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});
  var B = LCF3.B, u = LCF3.u;
  var Anim3 = LCF3.Anim3 || { frame: function () { return { legL: 0, legR: 0, flame: 1, sway: 0, snow: 1, dark: false, sputter: 0, stomp: 0, blink: 0, breath: 1, bob: 0 }; } };
  var Art3 = LCF3.Art3 || null;   // детализированные модели (перенесены из v2 + новые)

  var KIND_ICON = {
    move: '→', resource: '✦', breakdown: '⚠', repair: '✚', craft: '⚒',
    event: '◆', trade: '☼', discovery: '✧', season: '❄', rollback: '↩',
    combat: '✖', station: '⌂', lore: '◈', info: '·',
    survival: '🍞', revive: '✚', quest: '★', tutorial: '?', harvest: '⛏', pause: '⏸'
  };

  function Renderer3(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width || 960;
    this.H = canvas.height || 600;
  }

  Renderer3.prototype._rect = function (x, y, w, h, fill, stroke) {
    var c = this.ctx;
    if (fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.strokeRect(x, y, w, h); }
  };
  Renderer3.prototype._text = function (s, x, y, color, size, align) {
    var c = this.ctx;
    c.fillStyle = color || '#dfe9f2';
    c.font = (size || 12) + 'px "Trebuchet MS", sans-serif';
    c.textAlign = align || 'left';
    c.textBaseline = 'middle';
    c.fillText(String(s), x, y);
  };
  Renderer3.prototype._circle = function (x, y, r, fill, stroke) {
    var c = this.ctx;
    c.beginPath(); c.arc(x, y, Math.max(0.5, r), 0, 6.2832);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  };
  Renderer3.prototype._panel = function (x, y, w, h, title) {
    this._rect(x, y, w, h, 'rgba(6,14,24,.94)', '#6b4527');
    this._rect(x, y, w, 24, '#2a1c12');
    if (title) this._text(title, x + 12, y + 12, '#ffd9a0', 13);
  };

  // ---- Лес в окне (туман войны / фрагменты исследования) --------------------
  Renderer3.prototype._exterior = function (x0, y0, w, h, world, camX, camY, ppm, anim) {
    var c = this.ctx, i, k, ch, s = world.snapshot();
    var toX = function (wx) { return x0 + w / 2 + (wx - camX) * ppm; };
    var toY = function (wy) { return y0 + h / 2 + (wy - camY) * ppm; };

    c.save();
    c.beginPath(); c.rect(x0, y0, w, h); c.clip();
    this._rect(x0, y0, w, h, anim.dark ? '#060c14' : '#0b1622');

    for (i = 0; i < world.revealed.length; i++) {
      var rv = world.revealed[i];
      c.save();
      c.beginPath(); c.arc(toX(rv.x), toY(rv.y), rv.r * ppm, 0, 6.2832); c.clip();
      this._rect(x0, y0, w, h, anim.dark ? '#101b28' : '#132437');
      var c0x = Math.floor((camX - w / 2 / ppm) / B.CHUNK) - 1;
      var c1x = Math.floor((camX + w / 2 / ppm) / B.CHUNK) + 1;
      var c0y = Math.floor((camY - h / 2 / ppm) / B.CHUNK) - 1;
      var c1y = Math.floor((camY + h / 2 / ppm) / B.CHUNK) + 1;
      c.strokeStyle = 'rgba(120,150,180,.10)'; c.lineWidth = 1;
      for (var gx = c0x; gx <= c1x; gx++) { c.beginPath(); c.moveTo(toX(gx * B.CHUNK), y0); c.lineTo(toX(gx * B.CHUNK), y0 + h); c.stroke(); }
      for (var gy = c0y; gy <= c1y; gy++) { c.beginPath(); c.moveTo(x0, toY(gy * B.CHUNK)); c.lineTo(x0 + w, toY(gy * B.CHUNK)); c.stroke(); }
      for (k in world.chunks) {
        if (!Object.prototype.hasOwnProperty.call(world.chunks, k)) continue;
        ch = world.chunks[k];
        var j;
        for (j = 0; j < ch.nodes.length; j++) {
          var nd = ch.nodes[j];
          var dormant = (nd.tier || 0) > world.hut.tier;
          this._circle(toX(nd.x), toY(nd.y), nd.kind === 'coal' ? 4 : 2.6,
                       nd.taken ? '#33404d' : dormant ? '#3d4a55' : (nd.kind === 'coal' ? '#ffb347' : '#8a6038'));
        }
        for (j = 0; j < ch.beasts.length; j++) {
          var bs = ch.beasts[j];
          if (!bs.alive) continue;
          var dim = (bs.tier || 0) > world.hut.tier;
          this._circle(toX(bs.x), toY(bs.y), 3.4, dim ? '#4b5866' : (bs.aggressive ? '#ff7a6a' : '#9fb3c4'));
        }
        for (j = 0; j < ch.fragments.length; j++) {
          var fr = ch.fragments[j];
          if (!fr.taken) this._text('✦', toX(fr.x), toY(fr.y), '#ffe9a8', 12, 'center');
        }
        for (j = 0; j < ch.radio.length; j++) {
          var rd = ch.radio[j];
          if (!rd.taken) this._text('◈', toX(rd.x), toY(rd.y), '#9fe8ff', 11, 'center');
        }
        for (j = 0; j < ch.events.length; j++) {
          var ev = ch.events[j];
          if (!ev.resolved) {
            var def = LCF3.eventById(ev.id);
            this._text(def ? def.icon : '◆', toX(ev.x), toY(ev.y), '#c9a7ff', 13, 'center');
          }
        }
        for (j = 0; j < ch.traders.length; j++)
          this._text('☼', toX(ch.traders[j].x), toY(ch.traders[j].y), '#7fd4ef', 13, 'center');
        if (ch.village) {
          this._rect(toX(ch.village.x) - 5, toY(ch.village.y) - 5, 10, 10, '#7fd4ef', '#c8f4ff');
          this._text('ДЕРЕВУШКА', toX(ch.village.x), toY(ch.village.y) + 13, '#9fe8ff', 9, 'center');
        }
        // Климатический оттенок зоны и ёлки: детерминированно по координатам чанка.
        this._rect(toX(ch.cx * B.CHUNK), toY(ch.cy * B.CHUNK), B.CHUNK * ppm, B.CHUNK * ppm,
                   'rgba(90,150,190,' + (ch.severity * 0.07).toFixed(3) + ')');
        for (var ti = 0; ti < 5; ti++) {
          var tx = ch.cx * B.CHUNK + 3 + ((ti * 7 + Math.abs(ch.cy) * 3) % (B.CHUNK - 6));
          var ty = ch.cy * B.CHUNK + 3 + ((ti * 11 + Math.abs(ch.cx) * 5) % (B.CHUNK - 6));
          var TX = toX(tx), TY = toY(ty);
          c.fillStyle = 'rgba(38,78,58,.65)';
          c.beginPath(); c.moveTo(TX, TY - 10); c.lineTo(TX - 5, TY + 3); c.lineTo(TX + 5, TY + 3); c.closePath(); c.fill();
          c.beginPath(); c.moveTo(TX, TY - 4); c.lineTo(TX - 4, TY + 7); c.lineTo(TX + 4, TY + 7); c.closePath(); c.fill();
          c.fillStyle = 'rgba(220,238,248,.45)'; c.fillRect(TX - 3, TY - 11, 6, 2);
        }
        this._text(ch.zone + ' · ' + (ch.harsh ? 'стужа' : 'тихо'),
                   toX(ch.cx * B.CHUNK + B.CHUNK / 2), toY(ch.cy * B.CHUNK + 3),
                   'rgba(170,200,220,.55)', 9, 'center');
        for (j = 0; j < ch.events.length; j++) {
          var ev2 = ch.events[j];
          if (!ev2.resolved) {
            var d2 = LCF3.eventById(ev2.id);
            this._text(d2 ? d2.name.slice(0, 16) : 'ВСТРЕЧА', toX(ev2.x), toY(ev2.y) + 11,
                       '#c9a7ff', 8, 'center');
          }
        }
        for (j = 0; j < ch.traders.length; j++)
          this._text('ТОРГОВЕЦ', toX(ch.traders[j].x), toY(ch.traders[j].y) + 11, '#7fd4ef', 8, 'center');
      }
      c.restore();
    }

    // Кольца расстояния и компас-роза поверх тумана.
    var hx = toX(world.hut.x), hy = toY(world.hut.y);
    for (var ri = 1; ri <= 3; ri++) this._circle(hx, hy, ri * 6 * ppm, null, 'rgba(255,179,71,.09)');
    var crx = x0 + w - 32, cry = y0 + 46;
    this._circle(crx, cry, 15, null, 'rgba(255,215,140,.55)');
    this._text('С', crx, cry - 21, '#ffd9a0', 9, 'center');
    this._text('◆', crx, cry, '#ffd9a0', 10, 'center');

    // Изба с анимацией ножек и пламени
    this._rect(hx - 9, hy - 7, 18, 14, '#6b4527', '#ffd9a0');
    this._circle(hx, hy - 9, 3 + anim.flame * 2, '#ffb347');
    c.strokeStyle = '#d9a05b'; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(hx - 6, hy + 7); c.lineTo(hx - 8 + anim.legL * 2, hy + 13);
    c.moveTo(hx + 6, hy + 7); c.lineTo(hx + 8 + anim.legR * 2, hy + 13);
    c.stroke();
    this._text('ИЗБА', hx, hy - 19, '#ffd9a0', 10, 'center');

    for (i = 0; i < 2; i++) {
      var p = world.players[i];
      if (p.inside) continue;
      this._circle(toX(p.x), toY(p.y), 4, i === 0 ? '#9fd8ff' : '#ffb3c7');
      this._text(i === 0 ? 'Д' : 'И', toX(p.x), toY(p.y) - 9, '#ffffff', 9, 'center');
    }
    for (i = 0; i < world.pings.length; i++) this._circle(toX(world.pings[i].x), toY(world.pings[i].y), 9, null, '#ffe9a8');
    c.strokeStyle = '#ffb347'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(world.hut.heading) * 22, hy + Math.sin(world.hut.heading) * 22); c.stroke();

    // Снег/метель (перенесено из v2, усилено сезонностью) и детализированные модели.
    if (Art3) {
      c.save(); c.translate(x0, y0);
      Art3.weather(c, w, h, world.time, B.SEASONS[world.season].name, anim.dark);
      c.restore();
      this._detailExterior(x0, y0, w, h, world, toX, toY, ppm, anim);
    }
    this._rect(x0, y0, w, 18, 'rgba(6,14,24,.75)');
    this._text('ОКНО · ' + s.headingName + ' · ' + (s.moving ? 'ИДЁМ' : 'СТОИМ') +
               (anim.dark ? ' · ДЛИННАЯ НОЧЬ' : ''), x0 + 8, y0 + 9, '#9fe8ff', 11);
    c.restore();
  };

  // ---- Срез избы: комната, печь, ножки, активные станции --------------------
  Renderer3.prototype._interior = function (x0, y0, w, h, world, insideIdx, anim) {
    var c = this.ctx, s = world.snapshot();
    c.save();
    c.beginPath(); c.rect(x0, y0, w, h); c.clip();
    this._rect(x0, y0, w, h, '#241a12');
    this._rect(x0 + 10, y0 + 24, w - 20, h - 74, '#3a2a1c', '#6b4527');
    this._rect(x0 + 10, y0 + h - 46, w - 20, 12, '#4a3524');
    // Половик и тёплый круг света
    var rugW = Math.max(40, w * 0.4);
    this._rect(x0 + w / 2 - rugW / 2, y0 + h - 74, rugW, 26, '#5a3f28', '#8a6038');
    var sx = x0 + w / 2, sy = y0 + h / 2 - 10;
    this._circle(sx, sy, Math.max(20, w * 0.18), 'rgba(255,160,70,.10)');

    // Шестьstation-альковов на дальней стене
    var alcW = (w - 40) / 6;
    for (var ai = 0; ai < B.STATIONS.length; ai++) {
      var stA = B.STATIONS[ai], ax = x0 + 20 + ai * alcW;
      var cdA = (s.stationCd[stA.id] || 0);
      this._rect(ax, y0 + 30, alcW - 6, 26, cdA > 0 ? '#2a2118' : '#4a3524', '#8a6038');
      this._text('[' + (ai + 1) + ']', ax + 4, y0 + 38, '#ffd9a0', 9);
      this._text(stA.name, ax + 4, y0 + 50, cdA > 0 ? '#8ba3b8' : '#e8d3ae', 8);
    }
    // Окно с метелью и подвешенные пучки трав
    var wx = x0 + w - 70, wy = y0 + 34;
    this._rect(wx, wy, 52, 40, '#152838', '#9fe8ff');
    for (var fi = 0; fi < 7; fi++)
      this._circle(wx + 6 + ((fi * 13 + Math.floor(world.time * 9)) % 40),
                   wy + 6 + ((fi * 9 + Math.floor(world.time * 7)) % 28), 1.4, 'rgba(220,238,248,.7)');
    for (var hi = 0; hi < 3; hi++) {
      this._circle(x0 + 40 + hi * 26, y0 + 30, 4, '#7a8a4a');
      c.strokeStyle = '#7a8a4a'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x0 + 40 + hi * 26, y0 + 34); c.lineTo(x0 + 40 + hi * 26, y0 + 44); c.stroke();
    }

    // Печь с «дышащим» пламенем
    this._rect(sx - 18, sy - 26, 36, 46, '#5a3a20', '#ffb347');
    var heatK = u.clamp(s.heat / s.heatMax, 0, 1);
    var flameH = (10 + anim.flame * 16) * (0.3 + 0.7 * heatK);
    this._rect(sx - 12, sy + 12 - flameH, 24, flameH, '#ff8a3a');
    this._text('ПЕЧЬ', sx, sy + 32, '#ffd9a0', 10, 'center');

    // Ножки (походка)
    this._rect(sx - 26 + anim.legL * 2, y0 + h - 34, 8, 14, '#8a6038');
    this._rect(sx + 18 + anim.legR * 2, y0 + h - 34, 8, 14, '#8a6038');

    // Игроки внутри
    for (var i = 0; i < insideIdx.length; i++) {
      var idx = insideIdx[i], px = sx + (idx === 0 ? -46 : 46), py = sy + 8 + anim.sway * 0.3;
      this._circle(px, py, 8, idx === 0 ? '#9fd8ff' : '#ffb3c7');
      this._text(idx === 0 ? 'Д' : 'И', px, py, '#10202c', 9, 'center');
      this._text(idx === 0 ? 'ДРОВОСЕК' : 'ИСКРА', px, py + 14, '#e8d3ae', 8, 'center');
    }

    // Мини-шкалы Жара и ножек в комнате
    this._rect(sx - 62, y0 + 22, 54, 5, '#2a1c12');
    this._rect(sx - 62, y0 + 22, 54 * u.clamp(s.heat / s.heatMax, 0, 1), 5, '#ff8a3a');
    this._rect(sx + 8, y0 + 22, 54, 5, '#2a1c12');
    this._rect(sx + 8, y0 + 22, 54 * u.clamp(s.legsHp / s.legsHpMax, 0, 1), 5, '#9fd8ff');

    // Панель активных станций (1…6)
    var stY = y0 + h - 30, stW = (w - 24) / 6;
    for (var k = 0; k < B.STATIONS.length; k++) {
      var st = B.STATIONS[k], cd = (s.stationCd[st.id] || 0);
      var bx = x0 + 12 + k * stW;
      this._rect(bx, stY, stW - 4, 22, cd > 0 ? '#2a2118' : '#4a3524', cd > 0 ? '#5a4630' : '#d9a05b');
      this._text('[' + (k + 1) + '] ' + st.name + (cd > 0 ? ' ' + Math.ceil(cd) + 'с' : ''),
                 bx + 4, stY + 11, cd > 0 ? '#8ba3b8' : '#ffd9a0', 8);
    }
    this._rect(x0, y0, w, 18, 'rgba(6,14,24,.75)');
    this._text('ИЗБА · ЖАР ' + Math.round(s.heat) + ' · НОЖКИ ' + Math.round(s.legsHp) +
               (s.shutterT > 0 ? ' · ЗАСЛОНКА ' + Math.ceil(s.shutterT) + 'с' : ''),
               x0 + 8, y0 + 9, '#ffd9a0', 11);
    if (s.stopped) this._text('ВСТАЛА! ЧИНИТЕ ВДВОЁМ [G]+[K]', x0 + w / 2, y0 + h / 2 + 48,
                              '#ff8a7a', 13, 'center');
    if (Art3) this._detailInterior(x0, y0, w, h, world, insideIdx, anim, s);
    c.restore();
  };

  // ---- Оверлей: встреча / магазин / бартер / верстак ------------------------
  Renderer3.prototype._overlay = function (world) {
    var c = this.ctx, p = world.pending, s = world.snapshot();
    if (!p) return;
    c.save();
    var W = this.W, H = this.H, w = 520, h = 300, x = (W - w) / 2, y = (H - h) / 2;
    this._panel(x, y, w, h, p.name || 'ВЫБОР');
    var lines = [], i;
    if (p.type === 'event') {
      var def = LCF3.eventById(p.id);
      lines.push(def ? def.name : 'Встреча');
      for (i = 0; i < def.options.length; i++)
        lines.push('[' + (i + 1) + '] ' + def.options[i].label);
    } else if (p.type === 'shop') {
      lines.push('Искры: ' + s.sparks);
      for (i = 0; i < B.SHOP.length; i++)
        lines.push('[' + (i + 1) + '] ' + B.SHOP[i].name + ' — ' + B.SHOP[i].price + ' Искр');
    } else if (p.type === 'barter') {
      lines.push('Обмен без Искр');
      for (i = 0; i < B.BARTER.length; i++)
        lines.push('[' + (i + 1) + '] ' + B.BARTER[i].name);
    } else if (p.type === 'craft') {
      lines.push('Материалы: ' + B.MATERIALS.map(function (m) { return m.icon + (s.materials[m.id] || 0); }).join(' '));
      for (i = 0; i < B.RECIPES.length; i++) {
        var r = B.RECIPES[i];
        var locked = r.tier > s.tier;
        var applied = s.upgrades.indexOf(r.id) >= 0;
        var cost = Object.keys(r.cost).map(function (k) { return k + ':' + r.cost[k]; }).join(' ');
        lines.push((locked ? '🔒 ' : applied ? '✓ ' : '[' + (i + 1) + '] ') + r.name +
                   ' (' + cost + ') — ' + r.desc);
      }
    }
    lines.push('');
    lines.push('Цифры 1…' + (p.type === 'barter' ? 4 : 6) + ' — выбрать · Esc — закрыть');
    for (i = 0; i < lines.length; i++)
      this._text(lines[i].slice(0, 58), x + 16, y + 40 + i * 21,
        i === 0 ? '#ffd9a0' : (lines[i].indexOf('🔒') === 0 ? '#6f8296' : '#cfe0ee'), 11);
    c.restore();
  };

  // ---- Летопись, кодекс, радиолор -------------------------------------------
  Renderer3.prototype._chronicle = function (world) {
    var c = this.ctx, s = world.snapshot(), W = this.W, H = this.H;
    c.save();
    var w = 420, h = 320, x = W - w - 12, y = 40;
    this._panel(x, y, w, h, 'ЛЕТОПИСЬ ИЗБЫ · КОДЕКС');
    var lines = [];
    lines.push('Открытия: ' + (s.discoveries.join(' → ') || '—'));
    lines.push('Кодекс: зон ' + s.codex.zones.length + ' · зверей ' + s.codex.beasts.length +
               ' · рецептов ' + s.codex.recipes.length + ' · встреч ' + s.codex.events.length);
    lines.push('Радиочастиц: ' + s.radio + ' · фрагментов: ' + s.stats.fragments +
               ' · покупок: ' + s.stats.buys + ' · обменов: ' + s.stats.barters);
    lines.push('Встреч разрешено: ' + s.stats.eventsResolved + ' · крафтов: ' + s.stats.crafts);
    lines.push('──────────────────────────────');
    var recent = world.filteredLog ? world.filteredLog() : world.log.slice(-12);
    this._text('фильтр [,] → ' + B.LOG_FILTERS[world.logFilter || 0], x + w - 14, y + 12,
               '#9fe8ff', 9, 'right');
    for (var i = 0; i < recent.length; i++)
      lines.push((KIND_ICON[recent[i].kind] || '·') + ' ' + u.fmt(recent[i].t) + ' ' + recent[i].msg);
    for (var j = 0; j < lines.length; j++)
      this._text(lines[j].slice(0, 62), x + 12, y + 36 + j * 18,
        j < 4 ? '#9fe8ff' : '#cfe0ee', 10);
    c.restore();
  };

  // ---- HUD ------------------------------------------------------------------
  Renderer3.prototype._hud = function (world, anim) {
    var c = this.ctx, s = world.snapshot(), W = this.W;
    var lines = [
      'ИЗБУШКА v' + String(B.VERSION).split('-')[0] + ' · ' + s.seasonName + (s.localSeason !== s.seasonName ? ' (' + s.localSeason + ')' : '') + ' · ' + u.fmt(s.time) + (s.paused ? ' · ПАУЗА' : ''),
      'УГОЛЬ ' + u.round1(s.coal) + '/' + s.coalMax + '  ЕДА ' + s.food + '/' + s.foodMax +
        '  КОРМ ' + s.feed + '  ИСКРЫ ' + s.sparks + '  РАДИО ' + s.radio,
      'МАТЕРИАЛЫ ' + B.MATERIALS.map(function (m) { return m.icon + (s.materials[m.id] || 0); }).join(' '),
      'ЖАР ' + u.round1(s.heat) + '  НОЖКИ ' + u.round1(s.legsHp) + '/' + s.legsHpMax +
        '  СВЕТ ' + u.round1(s.lightRadius) + 'м  КЛИМАТ ' + u.round1(s.climate) +
        '  ВЁРСТЫ ' + u.round1(s.distance / 10),
      'КУРС ' + s.headingName + ' · ' + (s.moving ? 'ИДЁМ' : 'СТОИМ') +
        ' · ЭКРАН ' + (s.viewMode === 'split' ? 'РАЗДЕЛЁН' : 'ОБЩИЙ') +
        ' · ОТКРЫТИЕ ' + (B.DISCOVERY[s.tier] ? B.DISCOVERY[s.tier].name : '—'),
      'РЕЦЕПТЫ ' + s.recipes + ' · КОРМА ' + s.upgrades.length + ' · ОТКАТЫ ' + s.rollbackCount +
        ' · ЧАНКИ ' + s.chunks + ' · ЛЯГАНИЕ ' + (s.stompCd > 0 ? Math.ceil(s.stompCd) + 'с' : '✓') +
        ' · КОСТРЫ ' + s.miniFires,
      'БОЙ: убито ' + s.stats.kills + ' · комбо ' + s.stats.combos +
        ' · сборов ' + s.stats.harvests + ' · воскрешений ' + s.stats.revives +
        ' · репутация ' + s.reputation + ' · цепочек ' + s.quests.chains.length,
      (s.env.isNight ? '🌙 НОЧЬ' : '☀ ДЕНЬ') + ' · ' + s.travel.reason +
        ' · привал через ' + u.round1(Math.max(0, s.travel.legLeft)) + ' м' +
        ' · глава ' + (s.chapter.done + 1) + ': ' + s.chapter.name,
      'ЦЕЛЬ ГЛАВЫ: ' + s.chapter.hint + ' [' + s.chapter.progress + '/' + s.chapter.need + ']' +
        ' · походов ' + s.expeditions.length + ' · 🏅 ' + s.achievements.length +
        ' · кормов ' + s.tempKorma.length + ' (+' + s.kormaStock.length + ' в запасе)',
      'ИЗБА «' + s.mood + '»: ' + String(s.voice).slice(0, 46) +
        ' · слот ' + (s.slotSel + 1) + ': ' + s.slots[s.slotSel]
    ];
    for (var i = 0; i < s.players.length; i++) {
      var p = s.players[i];
      var bp = p.backpack || {};
      lines.push((i === 0 ? 'ДРОВОСЕК' : 'ИСКРА') + ': ' + (p.inside ? 'в избе' : 'снаружи') +
                 ' · тепло ' + Math.round(p.warmth) + ' · HP ' + Math.round(p.hp) +
                 ' · сытость ' + Math.round(p.satiety) +
                 ' · рюкзак ⛁' + (bp.coal || 0) + ' 🍞' + (bp.food || 0) +
                 (p.blocking > 0 ? ' · БЛОК' : '') + (p.iFrames > 0 ? ' · ПЕРЕКАТ' : '') +
                 (p.down ? ' · ЛЕЖИТ' : '') + (p.leftBehind ? ' · ОТСТАЛ!' : ''));
    }
    lines.push(s.pending ? 'ОВЕРЛЕЙ: ' + (s.pending.name || s.pending.type) + ' — цифры 1…6, Esc' :
                           'ДЕРЖИТЕ [N]/[\'] у узла · [M] карта · [Tab] рюкзак · [F1] помощь');
    lines.push('ЛЕТОПИСЬ:');
    for (var j = 0; j < 3; j++) if (s.log[s.log.length - 3 + j])
      lines.push('  ' + (KIND_ICON[s.log[s.log.length - 3 + j].kind] || '·') + ' ' + s.log[s.log.length - 3 + j].msg);
    this._rect(8, 8, 470, 20 + lines.length * 15, 'rgba(6,14,24,.82)', '#3a5163');
    for (var k = 0; k < lines.length; k++) this._text(lines[k].slice(0, 68), 16, 20 + k * 15,
      k === 0 ? '#ffd9a0' : '#cfe0ee', 11);

    // Правая панель: слоты обстановки + «особая информация» по ролям
    var rx = W - 250;
    this._rect(rx, 8, 242, 232, 'rgba(6,14,24,.80)', '#3a5163');
    this._text('ОБСТАНОВКА ИЗБЫ [F3] · , слот', rx + 10, 22, '#ffd9a0', 10);
    for (var q = 0; q < 6; q++) {
      var fid = s.slots[q], fname = fid;
      for (var fi = 0; fi < B.FURNITURE.length; fi++)
        if (B.FURNITURE[fi].id === fid) fname = B.FURNITURE[fi].name;
      this._text('[' + (q + 1) + '] ' + fname + (q === s.slotSel ? ' ◀' : ''),
                 rx + 10, 38 + q * 13, q === s.slotSel ? '#ffe9a8' : '#cfe0ee', 10);
    }
    // Правило M1: вместе (общий экран) видны ОБЕ панели; при split — только своя
    var shared = s.viewMode === 'shared';
    var y0 = 122;
    for (var ri = 0; ri < 2; ri++) {
      if (!shared && this._splitOwner && this._splitOwner !== ri) continue;
      var info = world.roleInfo ? world.roleInfo(ri) : null;
      if (!info) continue;
      this._text(info.title, rx + 10, y0, ri === 1 ? '#9fe8ff' : '#ffb3c7', 10);
      for (var li = 0; li < info.lines.length; li++)
        this._text(info.lines[li].slice(0, 34), rx + 10, y0 + 14 + li * 12, '#cfe0ee', 9);
      y0 += 16 + info.lines.length * 12 + 6;
    }
  };

  // ---- Детализированный слой: модели из v2 + новые модели v3 -----------------
  Renderer3.prototype._detailExterior = function (x0, y0, w, h, world, toX, toY, ppm, anim) {
    var c = this.ctx, t = world.time, i, k, j, ch;
    var hx = toX(world.hut.x), hy = toY(world.hut.y);
    // Следы на снегу позади идущей избы
    for (i = 1; i <= 5; i++) {
      var sx = world.hut.x - Math.cos(world.hut.heading) * i * 1.1;
      var sy = world.hut.y - Math.sin(world.hut.heading) * i * 1.1;
      if (!world.isRevealed(sx, sy)) continue;
      c.fillStyle = 'rgba(180,205,225,.20)';
      c.beginPath(); c.arc(toX(sx), toY(sy), ppm * 0.16, 0, 6.2832); c.fill();
    }
    var types = ['stone', 'drift', 'puddle', 'twig'];
    for (k in world.chunks) {
      if (!Object.prototype.hasOwnProperty.call(world.chunks, k)) continue;
      ch = world.chunks[k];
      // Ёлки (перенесены из v2) и декор
      for (i = 0; i < 5; i++) {
        var tx = ch.cx * B.CHUNK + 3 + ((i * 7 + Math.abs(ch.cy) * 3) % (B.CHUNK - 6));
        var ty = ch.cy * B.CHUNK + 3 + ((i * 11 + Math.abs(ch.cx) * 5) % (B.CHUNK - 6));
        var X = toX(tx), Y = toY(ty);
        if (X < x0 - 40 || X > x0 + w + 40 || Y < y0 - 40 || Y > y0 + h + 40) continue;
        if (!world.isRevealed(tx, ty)) continue;
        Art3.pine(c, X, Y, ppm * 1.3, t, anim.dark, i + ch.cx * 0.7);
      }
      for (i = 0; i < 4; i++) {
        var dx = ch.cx * B.CHUNK + 2 + ((i * 9 + Math.abs(ch.cy) * 4) % (B.CHUNK - 4));
        var dy = ch.cy * B.CHUNK + 2 + ((i * 13 + Math.abs(ch.cx) * 6) % (B.CHUNK - 4));
        var DX = toX(dx), DY = toY(dy);
        if (DX < x0 - 30 || DX > x0 + w + 30 || DY < y0 - 30 || DY > y0 + h + 30) continue;
        if (!world.isRevealed(dx, dy)) continue;
        Art3.decor(c, DX, DY, ppm * 0.8, types[i], t, anim.dark, i + ch.cy);
      }
      // Новые POI-иконки v3
      function poiAt(px, py, kind, text) {
        if (!world.isRevealed(px, py)) return;
        var PX = toX(px), PY = toY(py);
        if (PX < x0 - 20 || PX > x0 + w + 20 || PY < y0 - 20 || PY > y0 + h + 20) return;
        Art3.poi(c, PX, PY, kind, text, t);
      }
      if (ch.village) poiAt(ch.village.x, ch.village.y, 'village', 'ДЕРЕВУШКА');
      for (j = 0; j < ch.events.length; j++) {
        var ev = ch.events[j];
        if (!ev.resolved) poiAt(ev.x, ev.y, 'event', LCF3.eventById(ev.id).name.slice(0, 12));
      }
      for (j = 0; j < ch.traders.length; j++)
        poiAt(ch.traders[j].x, ch.traders[j].y, 'trader', 'ТОРГОВЕЦ');
      for (j = 0; j < ch.radio.length; j++)
        if (!ch.radio[j].taken) poiAt(ch.radio[j].x, ch.radio[j].y, 'radio', 'ЛОР');
      for (j = 0; j < ch.fragments.length; j++)
        if (!ch.fragments[j].taken) poiAt(ch.fragments[j].x, ch.fragments[j].y, 'fragment', 'КАРТА');
      for (j = 0; j < ch.nodes.length; j++) {
        var nd = ch.nodes[j];
        if (nd.taken || (nd.tier || 0) > world.hut.tier) continue;
        if (nd.kind === 'coal') poiAt(nd.x, nd.y, 'coal', 'УГОЛЬ');
        else if (nd.material) poiAt(nd.x, nd.y, 'fragment', nd.material);
      }
      // Звери: перенесённые модели + tier-окраска, корона, аура, имя
      for (j = 0; j < ch.beasts.length; j++) {
        var b = ch.beasts[j];
        if (!b.alive || (b.tier || 0) > world.hut.tier || !world.isRevealed(b.x, b.y)) continue;
        var BX = toX(b.x), BY = toY(b.y);
        if (BX < x0 - 30 || BX > x0 + w + 30 || BY < y0 - 30 || BY > y0 + h + 30) continue;
        Art3.beast(c, BX, BY, ppm * 0.60, b.name || B.BEAST_NAMES[b.tier || 0],
                   b.tier || 0, b.aggressive, t);
      }
    }
    // Игроки снаружи — слоёные спрайты из v2
    for (i = 0; i < 2; i++) {
      var p = world.players[i];
      if (p.inside) continue;
      var ps = anim.playerStates ? anim.playerStates[i] : { state: 'idle' };
      Art3.player(c, toX(p.x), toY(p.y), ppm * 0.60, i,
        { legL: anim.legL, legR: anim.legR, blink: anim.blink, sway: anim.sway,
          state: ps.state, swing: ps.swing, hurt: ps.hurt, bob: ps.bob,
          warmth: p.warmth, hp: p.hp, name: i === 0 ? 'ДРОВОСЕК' : 'ИСКРА' }, t);
    }
    // Главная новая модель: изба на курьих ножках
    Art3.hut(c, hx, hy, ppm * 2.1, anim, world.hut.heat, t);
    // Прогулка ПО САМОЙ ИЗБЕ: игроки на крыльце/палубе
    for (i = 0; i < 2; i++) {
      var pd = world.players[i];
      if (!pd.deck) continue;
      var psd = anim.playerStates ? anim.playerStates[i] : { state: 'idle' };
      Art3.player(c, toX(pd.x), toY(pd.y) - 9, ppm * 0.52, i,
        { legL: anim.legL * 0.5, legR: anim.legR * 0.5, blink: anim.blink, sway: 0,
          state: psd.state, warmth: pd.warmth, hp: pd.hp,
          name: i === 0 ? 'ДРОВОСЕК' : 'ИСКРА' }, t);
    }
  };

  Renderer3.prototype._detailInterior = function (x0, y0, w, h, world, insideIdx, anim, s) {
    var c = this.ctx, t = world.time, i;
    var sx = x0 + w / 2, sy = y0 + h / 2 - 10;
    // Пламя печи (перенесено из v2, адаптировано под печь)
    Art3.flame(c, sx, sy, Math.min(30, Math.max(14, w * 0.035)), s.heat, t);
    // Обстановка избы: 6 слотов, в каждом — станция или предмет мебели
    var alcW = (w - 40) / 6;
    for (i = 0; i < 6; i++) {
      var fid = world.hut.slots[i], ax = x0 + 20 + i * alcW, isSt = false, fdef = null;
      for (var fi = 0; fi < B.FURNITURE.length; fi++)
        if (B.FURNITURE[fi].id === fid) fdef = B.FURNITURE[fi];
      for (var si = 0; si < B.STATIONS.length; si++)
        if (B.STATIONS[si].id === fid) isSt = true;
      if (isSt) Art3.station(c, ax, y0 + 30, alcW - 6, 26, fid,
                            world.hut.stationCd[fid] || 0, t, s.heat);
      else {
        this._rect(ax, y0 + 30, alcW - 6, 26, '#4a3524', '#d9a05b');
        this._text('[' + (i + 1) + '] ' + (fdef ? fdef.name : fid), ax + 4, y0 + 43, '#ffe9a8', 9);
        if (fdef) this._text(fdef.desc.slice(0, 16), ax + 4, y0 + 53, '#cfe0ee', 8);
      }
    }
    // Игроки внутри ХОДЯТ по комнате (rx/ry), а не стоят столбиками
    for (i = 0; i < insideIdx.length; i++) {
      var idx = insideIdx[i], p = world.players[idx];
      var px = sx + (p.rx || 0) * 14, py = sy + 8 + (p.ry || 0) * 12 + anim.sway * 0.3;
      var psi = anim.playerStates ? anim.playerStates[idx] : { state: 'idle' };
      Art3.player(c, px, py, 13, idx,
        { legL: anim.legL * 0.3, legR: anim.legR * 0.3, blink: anim.blink, sway: 0,
          state: psi.state, swing: psi.swing, hurt: psi.hurt,
          warmth: p.warmth, hp: p.hp, name: idx === 0 ? 'ДРОВОСЕК' : 'ИСКРА' }, t);
    }
  };

  // ---- v3.3: контекстная подсказка, обучение, цифры урона, карта/рюкзак/помощь/пауза
  Renderer3.prototype._gameplayDraw = function (world, anim) {
    var c = this.ctx, W = this.W, H = this.H, s = world.snapshot(), i;
    var split = world.viewMode === 'split';
    var ex = split ? { x: W / 2, y: 0, w: W / 2, h: H } :
                      { x: 0, y: 0, w: W, h: Math.floor(H * 0.62) };
    var camX = split ? (world.players[0].inside ? world.players[1].x : world.players[0].x) : world.hut.x;
    var camY = split ? (world.players[0].inside ? world.players[1].y : world.players[0].y) : world.hut.y;
    var toX = function (wx) { return ex.x + ex.w / 2 + (wx - camX) * 10; };
    var toY = function (wy) { return ex.y + ex.h / 2 + (wy - camY) * 10; };

    // Ночь как свет и погода: затемняем мир (без фазных ворот)
    if (s.env && s.env.dark) {
      var nightA = (1 - (s.env.lightK || 0.7)) * 0.55 + 0.12;
      this._rect(ex.x, ex.y, ex.w, ex.h, 'rgba(3,8,18,' + nightA.toFixed(2) + ')');
      this._text('🌙 НОЧЬ · холод сильнее · звери активнее', ex.x + ex.w - 14, ex.y + 30,
                 '#9fb6d0', 10, 'right');
    }
    // Кольцо света избы и мини-костры
    c.strokeStyle = 'rgba(255,190,110,.30)'; c.lineWidth = 2;
    c.beginPath(); c.arc(toX(world.hut.x), toY(world.hut.y), s.lightRadius * 10, 0, 6.2832); c.stroke();
    for (i = 0; i < world.miniFires.length; i++) {
      var mf = world.miniFires[i];
      if (Art3) Art3.flame(c, toX(mf.x), toY(mf.y), 10, 80, world.time);
      c.strokeStyle = 'rgba(255,190,110,.35)';
      c.beginPath(); c.arc(toX(mf.x), toY(mf.y), B.MINI_FIRE.radius * 10, 0, 6.2832); c.stroke();
    }
    // Кольцо прогресса сбора и «3…2…1…ТЯНИ!»
    var st = null;
    for (var k in world.chunks) {
      var ch = world.chunks[k];
      for (var j = 0; j < ch.nodes.length; j++) {
        var nd = ch.nodes[j];
        if (nd.taken || nd.tier > world.hut.tier || nd.progress <= 0) continue;
        st = { nd: nd, state: world.nodeInteractState(nd, world.players[0]) }; break;
      }
      if (st) break;
    }
    if (st) {
      var nx = toX(st.nd.x), ny = toY(st.nd.y);
      c.strokeStyle = '#ffd9a0'; c.lineWidth = 3;
      c.beginPath(); c.arc(nx, ny, 18, -Math.PI / 2,
        -Math.PI / 2 + 6.2832 * u.clamp(st.nd.progress, 0, 1)); c.stroke();
      this._text(Math.round(st.nd.progress * 100) + '%', nx, ny, '#ffd9a0', 10, 'center');
      if (st.nd.needsBoth && st.state.syncLeft > 0)
        this._text('3…2…1…ТЯНИ! ' + Math.ceil(st.state.syncLeft) + 'с', nx, ny - 28, '#ffe08a', 12, 'center');
      if (st.state.mods.length) this._text(st.state.mods.join('·'), nx, ny + 28, '#9fe8ff', 9, 'center');
    }
    // Цифры урона / ресурсов
    for (i = 0; i < world.floaters.length; i++) {
      var f = world.floaters[i];
      this._text(f.text, toX(f.x), toY(f.y) - (1 - f.life / f.max) * 18,
                 f.color, 12, 'center');
    }
    // v3.5: крадущиеся игроки, жесты печи, маркеры за краем экрана
    for (i = 0; i < 2; i++) {
      var pl = world.players[i];
      if (pl.sneaking) this._text('🤫 крадётся', toX(pl.x), toY(pl.y) - 22, '#9fb6d0', 9, 'center');
    }
    if (s.gestures) {
      var gs = s.gestures, gl = [];
      if (gs.cover) gl.push('угли прикрыты');
      if (gs.fanT > 0) gl.push('раздута ' + Math.ceil(gs.fanT) + 'с');
      if (gs.chimneyCd > 0) gl.push('труба ' + Math.ceil(gs.chimneyCd) + 'с');
      if (gs.crossCd > 0) gl.push('рывок ' + Math.ceil(gs.crossCd) + 'с');
      if (gl.length) this._text('ПЕЧЬ: ' + gl.join(' · '), ex.x + ex.w / 2, ex.y + ex.h - 80, '#ffb347', 11, 'center');
    }
    if (world.offscreenTargets) {
      var marks = world.offscreenTargets(camX, camY, ex.w / 20, ex.h / 20);
      for (i = 0; i < marks.length; i++) {
        var mk = marks[i], ca = Math.cos(mk.angle), sa = Math.sin(mk.angle);
        var hw = ex.w / 2 - 26, hh = ex.h / 2 - 34;
        var sc = Math.min(hw / Math.max(Math.abs(ca), 1e-6), hh / Math.max(Math.abs(sa), 1e-6));
        var mx = ex.x + ex.w / 2 + ca * sc, my = ex.y + ex.h / 2 + sa * sc;
        var col = mk.kind === 'down' ? '#ff6b6b' : (mk.kind === 'hut' ? '#ffb347' : '#9fe8ff');
        c.fillStyle = col; c.beginPath();   // треугольник-стрелка без rotate()
        c.moveTo(mx + ca * 10, my + sa * 10);
        c.lineTo(mx - ca * 6 + sa * 7, my - sa * 6 - ca * 7);
        c.lineTo(mx - ca * 6 - sa * 7, my - sa * 6 + ca * 7);
        c.closePath(); c.fill();
        this._text(mk.label + ' ' + Math.round(mk.dist) + 'м', mx, my + 16, col, 9, 'center');
      }
    }
    // Контекстная подсказка и обучение (низ окна)
    var hintY = ex.y + ex.h - 22;
    this._rect(ex.x, hintY - 12, ex.w, 22, 'rgba(6,14,24,.85)');
    this._text((s.contextHint || '').slice(0, 110), ex.x + 10, hintY, '#ffd9a0', 11);
    if (s.tutorialStep < B.TUTORIAL.length && s.time < 90) {
      this._rect(ex.x + 8, hintY - 40, Math.min(ex.w - 16, 520), 24, 'rgba(42,28,18,.92)', '#d9a05b');
      this._text('ОБУЧЕНИЕ: ' + String(s.tutorialMsg).slice(0, 74), ex.x + 16, hintY - 28, '#ffe9a8', 10);
    }
    // Оверлеи: карта / рюкзак / помощь / пауза
    if (s.overlay) this._infoOverlay(world, s);
  };

  Renderer3.prototype._infoOverlay = function (world, s) {
    var c = this.ctx, W = this.W, H = this.H, i;
    var w = 520, h = 330, x = (W - w) / 2, y = (H - h) / 2;
    this._panel(x, y, w, h, s.overlay === 'map' ? 'КАРТА · открытые земли' :
      s.overlay === 'inventory' ? 'РЮКЗАК И СКЛАД ИЗБЫ' :
      s.overlay === 'furniture' ? 'ОБСТАНОВКА ИЗБЫ · 6 слотов' :
      s.overlay === 'history' ? 'ЛЕТОПИСЬ ПОХОДОВ · вместо «истории ранов»' :
      s.overlay === 'help' ? 'ПОМОЩЬ · УПРАВЛЕНИЕ' : 'ПАУЗА · оба подтвердили');
    var lines = [];
    if (s.overlay === 'furniture') {
      lines.push('Слот выбран: ' + (s.slotSel + 1) + ' · [,] сменить слот · цифры 1…12 — поставить предмет');
      for (i = 0; i < 6; i++) {
        var fid = s.slots[i], fn = fid;
        for (var fi = 0; fi < B.FURNITURE.length; fi++)
          if (B.FURNITURE[fi].id === fid) fn = B.FURNITURE[fi].name + ' — ' + B.FURNITURE[fi].desc;
        lines.push('[' + (i + 1) + '] ' + (i === s.slotSel ? '▶ ' : '  ') + fn.slice(0, 58));
      }
      lines.push('КАТАЛОГ:');
      for (i = 0; i < B.FURNITURE.length; i++) {
        var it = B.FURNITURE[i];
        lines.push('  [' + (i + 1) + '] ' + it.name + ' · ' + it.desc + ' · ' +
                   Object.keys(it.cost).map(function (k) { return k + ':' + it.cost[k]; }).join(' '));
      }
      lines.push('Активные временные корма: ' + (s.tempKorma.map(function (k) { return k.id; }).join(', ') || '—'));
    } else if (s.overlay === 'history') {
      lines.push('Непрерывное выживание: вместо «ранов» — походы между привалами/деревушками.');
      lines.push('Всего походов: ' + s.expeditions.length + ' · глав пройдено: ' + (s.chapter.done || 0));
      lines.push('Достижения: ' + (s.achievements.join(', ') || '—'));
      for (i = 0; i < s.expeditions.length; i++) {
        var ex = s.expeditions[i];
        lines.push('  ' + ex.n + '. ' + ex.from + '→' + ex.to + ' · ' + ex.versts + ' вёрст · ' +
                   ex.zone + ' · ' + ex.cause + ' · убито ' + ex.kills + ' · сборов ' + ex.harvests);
      }
      lines.push('Причина последней остановки: ' +
                 (s.stopReason ? s.stopReason.reason + ' — ' + s.stopReason.hint : 'изба не вставала'));
      lines.push('Калибровка: сытость ' + s.calibration.satietySeconds + ' с · сутки ' +
                 s.calibration.daySeconds + ' с · год ' + s.calibration.seasonSeconds + ' с');
    } else if (s.overlay === 'map') {
      lines.push('Открыто кругов: ' + world.revealed.length + ' · чанков: ' + s.chunks +
                 ' · открытия: ' + s.discoveries.join(' → '));
      lines.push('Фрагменты карты: ' + s.stats.fragments + ' · Искры: ' + s.sparks);
      var zones = {};
      for (var k in world.chunks) {
        var z = world.chunks[k].zone; zones[z] = (zones[z] || 0) + 1;
      }
      for (var z2 in zones) lines.push('  ' + z2 + ' — ' + zones[z2] + ' чанков');
      lines.push('Курс: ' + s.headingName + ' · вёрсты: ' + u.round1(s.distance / 10) +
                 ' · свет избы: ' + u.round1(s.lightRadius) + ' м');
      lines.push('Цепочки событий: ' + (s.quests.chains.join(', ') || '—'));
    } else if (s.overlay === 'inventory') {
      lines.push('СКЛАД ИЗБЫ: уголь ' + u.round1(s.coal) + '/' + s.coalMax +
                 ' · еда ' + s.food + '/' + s.foodMax + ' · корм ножек ' + s.feed);
      lines.push('Материалы: ' + B.MATERIALS.map(function (m) { return m.name + ' ' + (s.materials[m.id] || 0); }).join(', '));
      for (i = 0; i < s.players.length; i++) {
        var p = s.players[i], bp = p.backpack || {};
        lines.push((i === 0 ? 'ДРОВОСЕК' : 'ИСКРА') + ' · рюкзак: уголь ' + (bp.coal || 0) +
                   ' · еда ' + (bp.food || 0) + ' · корм ' + (bp.feed || 0) +
                   ' · сытость ' + Math.round(p.satiety));
      }
      lines.push('Постоянные корма: ' + (s.upgrades.join(', ') || '—'));
      lines.push('Разовые рецепты: ' + s.recipes + ' · репутация: ' + s.reputation);
    } else if (s.overlay === 'help') {
      lines.push('КУРС: Q/E или клик · стоп/ход Space · 1…6 станции/выбор');
      lines.push('ДВИЖЕНИЕ: P1 WASD, P2 стрелки · F/J выйти-зайти');
      lines.push('СБОР: ДЕРЖАТЬ N / \' у узла; 👥 ОБА — синхронно «ТЯНИ!»; 🔥 — нужна Искра');
      lines.push('БОЙ: Shift удар в конусе · Z блок(P1) · 9 перекат(P2) · 7/8 способности');
      lines.push('ВЫЖИВАНИЕ: P/I съесть · 0 мини-костёр · G+K чинить избу');
      lines.push('ОКНА: O магазин · H бартер · X верстак · M карта · Tab рюкзак · ` летопись');
      lines.push('ПАУЗА: только Esc + Backspace одновременно · V мягкий откат');
      lines.push('Столпы: холод/темнота снаружи, решения вдвоём, изба — персонаж, поломка даёт знание');
    } else {
      lines.push('Симуляция остановлена. Отпустите и нажмите Esc + Backspace ещё раз.');
      lines.push('Время: ' + u.fmt(s.time) + ' · сезон: ' + s.seasonName);
      lines.push('Убито зверей: ' + s.stats.kills + ' · комбо: ' + s.stats.combos);
      lines.push('Сборов: ' + s.stats.harvests + ' · воскрешений: ' + s.stats.revives);
    }
    for (i = 0; i < lines.length; i++)
      this._text(lines[i].slice(0, 66), x + 14, y + 40 + i * 24,
        i === 0 ? '#ffd9a0' : '#cfe0ee', 11);
    c.save(); c.restore();
  };

  Renderer3.prototype.draw = function (world) {
    var c = this.ctx, W = this.W, H = this.H;
    c.save();
    this._rect(0, 0, W, H, '#08111c');
    var anim = Anim3.frame(world);
    var split = world.viewMode === 'split';
    var inside = [], outside = null, i;
    for (i = 0; i < 2; i++) {
      if (world.players[i].inside && !world.players[i].deck) inside.push(i);
      else if (!world.players[i].inside) outside = world.players[i];
    }
    var camX = split && outside ? outside.x : world.hut.x;
    var camY = split && outside ? outside.y : world.hut.y;
    this._splitOwner = split ? (world.players[0].inside ? 1 : 0) : null;
    var ppm = 10;
    if (split) {
      this._interior(0, 0, W / 2, H, world, inside, anim);
      this._exterior(W / 2, 0, W / 2, H, world, camX, camY, ppm, anim);
    } else {
      var extH = Math.floor(H * 0.62);
      this._exterior(0, 0, W, extH, world, camX, camY, ppm, anim);
      this._interior(0, extH, W, H - extH, world, inside, anim);
    }
    if (Art3) Art3.vignette(c, W, H, anim.dark);
    this._hud(world, anim);
    if (LCF3.Gameplay3) this._gameplayDraw(world, anim);
    if (world.pending) this._overlay(world);
    if (world.chronicleOpen) this._chronicle(world);
    c.restore();
  };

  LCF3.Renderer3 = Renderer3;
  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
