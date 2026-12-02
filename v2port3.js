/* =============================================================================
 * v3/src/v2port3.js — v3.5: работающие механики v2, которые не противоречат
 * идее v3 (CONCEPT_v3.0.md §14). Чистая симуляция без DOM.
 *
 *  1) Стелс (v2 A4): удержание «красться» — ×0.45 скорости, стоячие звери
 *     чуют крадущегося только с 1.5 м (вместо 5 м). Работает только снаружи.
 *  2) Жесты печи (v2 B2.2, наследие костра — столп №3). Делает оператор,
 *     стоящий в комнате (не на крыльце):
 *       «Раздуть»        — 2 угля → +15 Жара, +4 м света на 12 с, расход ×1.5;
 *       «Искры из трубы» — 15 Жара → поджог и 8 урона зверям в 5 м вокруг избы;
 *       «Прикрыть угли»  — переключатель: расход ×0.5, свет ×0.5, ножки не идут.
 *     Ни один жест не тратит корм из Гари: лягание остаётся отдельным выбором.
 *  3) Перекрёстный рывок (v2 B3.4): обе способности в окне 0.5 с, напарники
 *     ближе 8 м → кольцо 6 м, 60 урона, страх 5 с. Награда за сыгранность вдвоём.
 *  4) Маркеры за краем экрана (v2 B5.1): offscreenTargets() — чистая функция,
 *     рендер рисует стрелки к избе, напарнику и лежащему напарнику.
 *
 * Состояние хранится в hut.gest / hut.crossCd / player.sneaking /
 * player.lastAbilityT, поэтому serialize()/restore() его уже покрывают.
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});
  var B = LCF3.B, u = LCF3.u;
  var W = LCF3.World3;
  var P = B.V2PORT;

  function gest(h) {
    if (!h.gest) h.gest = { fanT: 0, fanCd: 0, chimneyCd: 0, cover: false };
    return h.gest;
  }
  function operatorIndex(w) {
    for (var i = 0; i < 2; i++) {
      var p = w.players[i];
      if (p.inside && !p.deck && !p.down) return i;
    }
    return -1;
  }

  // ---- Хуки, которые читают world3.js / gameplay3.js --------------------------
  W.prototype._gestureBurn = function () {
    var g = gest(this.hut), m = 1;
    if (g.fanT > 0) m *= P.fan.burnMult;
    if (g.cover) m *= P.cover.burnMult;
    return m;
  };
  W.prototype._gestureLight = function () {
    var g = gest(this.hut);
    return { add: g.fanT > 0 ? P.fan.light : 0, mult: g.cover ? P.cover.lightMult : 1 };
  };

  // ---- 2) Жесты печи ---------------------------------------------------------
  W.prototype._stoveGestures = function (dt, I) {
    var h = this.hut, g = gest(h);
    g.fanT = Math.max(0, g.fanT - dt);
    g.fanCd = Math.max(0, g.fanCd - dt);
    g.chimneyCd = Math.max(0, g.chimneyCd - dt);
    var fan = this._edge('gestFan', I.fan), chim = this._edge('gestChimney', I.chimney),
        cov = this._edge('gestCover', I.cover);
    if (!(fan || chim || cov)) return;
    var op = operatorIndex(this);
    if (op < 0) {
      this._log('Жесты печи делает тот, кто в комнате избы', 'hut');
      return;
    }
    if (cov) {
      g.cover = !g.cover;
      if (g.cover) g.fanT = 0;
      this._log(g.cover ? 'УГЛИ ПРИКРЫТЫ: расход ×' + P.cover.burnMult + ', свет ×' +
                P.cover.lightMult + ', ножки стоят' : 'Угли открыты: печь снова светит', 'hut');
      this.emit('cover', { on: g.cover });
    }
    if (fan) {
      if (g.cover) this._log('Сначала откройте угли', 'hut');
      else if (g.fanCd > 0) this._log('Раздуть можно через ' + Math.ceil(g.fanCd) + ' с', 'hut');
      else if (h.coal < P.fan.coal) this._log('Нечем раздувать: нужно ' + P.fan.coal + ' угля', 'hut');
      else {
        h.coal -= P.fan.coal;
        h.heat = Math.min(h.heatMax, h.heat + P.fan.heat);
        g.fanT = P.fan.dur; g.fanCd = P.fan.cd;
        this._log('РАЗДУТЬ: +' + P.fan.heat + ' Жара, свет +' + P.fan.light + ' м на ' +
                  P.fan.dur + ' с', 'hut');
        this.emit('fan', {}); this._floater(h.x, h.y - 2, '+' + P.fan.heat + ' ЖАР', '#ffb347');
      }
    }
    if (chim) {
      if (g.chimneyCd > 0) this._log('Труба остывает ещё ' + Math.ceil(g.chimneyCd) + ' с', 'hut');
      else if (h.heat < P.chimney.minHeat) this._log('Слишком мало Жара для искр из трубы', 'hut');
      else {
        h.heat -= P.chimney.heatCost;
        g.chimneyCd = P.chimney.cd;
        var bs = this._nearbyBeasts(P.chimney.radius), z;
        for (z = 0; z < bs.length; z++) {
          bs[z].burn = B.COMBAT.burnDuration;
          if (this._damageBeast) this._damageBeast(bs[z], P.chimney.damage, op, true);   // комбо с тем, кто снаружи
          else bs[z].hp -= P.chimney.damage;
        }
        this._log('ИСКРЫ ИЗ ТРУБЫ: −' + P.chimney.heatCost + ' Жара, подожжено зверей: ' + bs.length, 'combat');
        this.emit('chimney', { hit: bs.length }); this._floater(h.x, h.y - 3, '✸', '#ffd27a');
      }
    }
  };

  // ---- 1) Стелс ---------------------------------------------------------------
  var basePlayers = W.prototype._players;
  W.prototype._players = function (dt, I) {
    for (var i = 0; i < 2; i++) {
      var p = this.players[i], ip = I['p' + (i + 1)];
      p.sneaking = !!(ip && ip.sneak) && !p.inside && !p.down;
    }
    basePlayers.call(this, dt, I);
  };
  // Скорость снаружи считается через _speedMult (вес рюкзака) — домножаем на стелс
  var baseSpeedMult = W.prototype._speedMult;
  W.prototype._speedMult = function (p) {
    return baseSpeedMult.call(this, p) * (p.sneaking ? P.sneak.speedMult : 1);
  };

  // ---- 3) Перекрёстный рывок -------------------------------------------------
  var baseCombat = W.prototype._combat;
  W.prototype._combat = function (dt, I) {
    var before = [this.players[0].abilityCd || 0, this.players[1].abilityCd || 0], i;
    baseCombat.call(this, dt, I);
    var h = this.hut;
    h.crossCd = Math.max(0, (h.crossCd || 0) - dt);
    for (i = 0; i < 2; i++) {
      var p = this.players[i];
      if ((p.abilityCd || 0) > before[i] + 1e-9) p.lastAbilityT = this.time;
    }
    var a = this.players[0], b = this.players[1];
    if (h.crossCd > 0 || a.inside || b.inside || a.down || b.down) return;
    if (a.lastAbilityT === undefined || b.lastAbilityT === undefined) return;
    if (Math.abs(a.lastAbilityT - b.lastAbilityT) > P.cross.window) return;
    if (Math.max(a.lastAbilityT, b.lastAbilityT) < this.time - 1e-9) return;   // только в кадре второй способности
    if (u.dist(a, b) > P.cross.pairDist) return;
    var mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    var all = this._nearbyBeasts(60), hit = 0;
    for (i = 0; i < all.length; i++) {
      if (u.dist(all[i], mid) > P.cross.radius) continue;
      all[i].fear = Math.max(all[i].fear || 0, P.cross.fear);
      if (this._damageBeast) this._damageBeast(all[i], P.cross.damage, 0, true);
      else all[i].hp -= P.cross.damage;
      hit++;
    }
    h.crossCd = P.cross.cd;
    this.stats.crossDashes = (this.stats.crossDashes || 0) + 1;
    this._log('ПЕРЕКРЁСТНЫЙ РЫВОК: кольцо ' + P.cross.radius + ' м, ' + P.cross.damage +
              ' урона, страх ' + P.cross.fear + ' с · зверей: ' + hit, 'combat');
    this.emit('crossDash', { hit: hit }); this._floater(mid.x, mid.y, '✦✺ ВДВОЁМ', '#ffe08a');
  };

  // ---- 4) Маркеры за краем экрана ----------------------------------------------
  // camX/camY — центр вида в метрах, halfW/halfH — полуразмер вида в метрах.
  W.prototype.offscreenTargets = function (camX, camY, halfW, halfH) {
    var out = [], m = P.markers.margin, h = this.hut, i;
    function off(x, y) { return Math.abs(x - camX) > halfW - m || Math.abs(y - camY) > halfH - m; }
    var anyOut = this.players.some(function (p) { return !p.inside; });
    if (anyOut && off(h.x, h.y)) out.push({ kind: 'hut', x: h.x, y: h.y, label: 'ИЗБА' });
    for (i = 0; i < 2; i++) {
      var p = this.players[i];
      if (p.inside || !off(p.x, p.y)) continue;
      out.push({ kind: p.down ? 'down' : 'player', x: p.x, y: p.y, who: i,
                 label: (i === 0 ? 'ДРОВОСЕК' : 'ИСКРА') + (p.down ? ' ЛЕЖИТ' : '') });
    }
    for (i = 0; i < out.length; i++) {
      out[i].angle = Math.atan2(out[i].y - camY, out[i].x - camX);
      out[i].dist = u.dist(out[i], { x: camX, y: camY });
    }
    // Лежащий напарник важнее всего
    out.sort(function (p1, p2) { return (p1.kind === 'down' ? 0 : 1) - (p2.kind === 'down' ? 0 : 1); });
    return out;
  };

  // ---- Встраивание в шаг и снимок ---------------------------------------------
  var baseExpansion = W.prototype._expansionStep;
  W.prototype._expansionStep = function (dt, I) {
    baseExpansion.call(this, dt, I);
    if (this.paused) return;
    this._stoveGestures(dt, I);
  };
  var baseSnapshot = W.prototype.snapshot;
  W.prototype.snapshot = function () {
    var s = baseSnapshot.call(this), g = gest(this.hut);
    s.gestures = { fanT: g.fanT, fanCd: g.fanCd, chimneyCd: g.chimneyCd, cover: g.cover,
                   crossCd: this.hut.crossCd || 0 };
    s.sneaking = [!!this.players[0].sneaking, !!this.players[1].sneaking];
    return s;
  };

  LCF3.V2Port3 = { installed: true };
  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
