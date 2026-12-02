/* =============================================================================
 * v3/src/expansion3.js — v3.4: закрываем §11 CONCEPT_v3.0.md, пробелы,
 * оставшийся список из v2 и две новые просьбы пользователя.
 *
 *  1) Изба БОЛЬШЕ НЕ ИДЁТ САМА: ход — осознанное удержание, привалы,
 *     требование «все на борту» (логика движения в world3.js step()).
 *  2) Прогулка ПО САМОЙ ИЗБЕ: комната (rx/ry) и крыльцо/палуба (deck, dx/dy).
 *  3) §11: путевые главы (интересность без победы), «Летопись походов»
 *     (имя + структура вместо «истории ранов»), калибровка чисел.
 *  4) Пробелы: обстановка избы (12 предметов на 6 слотов), день/ночь,
 *     «особая информация» по ролям, голос/настроение избы, временные корма,
 *     ачивки.
 *  5) Остаток v2: звуковые слои погоды, фильтры летописи, обновление запасов
 *     магазина, разбор причины остановки (переназначение клавиш — не сделано).
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});
  var B = LCF3.B, u = LCF3.u;
  var W = LCF3.World3;

  // ---- День/ночь как свет и погода (без фазных ворот) -----------------------
  W.prototype._dayNight = function () {
    var DN = B.DAYNIGHT, t = (this.time % DN.cycle) / DN.cycle;
    var night = t >= DN.nightFrom;
    var lightK = night ? 1 - (t - DN.nightFrom) / (1 - DN.nightFrom) * 0.4 : 1;
    this.env = {
      dayPhase: t, isNight: night, lightK: u.clamp(lightK, 0.55, 1),
      coldMult: night ? DN.coldNightMult : 1,
      beastMult: night ? DN.beastNightMult : 1,
      lightMult: night ? DN.lightNightMult : 1,
      dark: night
    };
  };
  var origSeasonCfg = W.prototype.seasonCfg;
  W.prototype.seasonCfg = function (x, y) {
    var c = origSeasonCfg.call(this, x, y), e = this.env || { coldMult: 1, beastMult: 1, dark: false };
    return { id: c.id, name: c.name, burnMult: c.burnMult,
             coldMult: c.coldMult * e.coldMult, beastMult: c.beastMult * e.beastMult,
             harvestMult: c.harvestMult, dark: c.dark || e.dark };
  };

  // ---- Прогулка по избе: комната и крыльцо -----------------------------------
  W.prototype._cycleDeck = function (I) {
    if (!this._edge('deckAll', I.deckAll)) return;
    var both = this.players.every(function (p) { return p.inside; });
    if (!both) { this._log('Сначала вернитесь в избу, чтобы выйти на крыльцо', 'info'); return; }
    var go = !this.players[0].deck;
    for (var i = 0; i < 2; i++) {
      this.players[i].deck = go;
      this.players[i].dx = 0; this.players[i].dy = 0;
    }
    this.deckAll = go;
    this._log(go ? 'Оба вышли на крыльцо избы: можно ходить по палубе' :
                   'Оба вернулись в комнату', 'move');
    this.emit('deck', { on: go });
  };
  W.prototype._zonesMove = function (dt, I) {
    var h = this.hut, i;
    for (i = 0; i < 2; i++) {
      var p = this.players[i], ip = I['p' + (i + 1)];
      if (!p.inside) { p.x = p.x; p.y = p.y; continue; }   // поле: обычное движение
      if (p.deck) {
        // Крыльцо: ходим по палубе вокруг избы, холод не действует
        p.dx = u.clamp(p.dx + ip.mx * B.PLAYERS.speed * 0.6 * dt,
                       -B.MOVE.deckRadius, B.MOVE.deckRadius);
        p.dy = u.clamp(p.dy + ip.my * B.PLAYERS.speed * 0.6 * dt,
                       -B.MOVE.deckRadius, B.MOVE.deckRadius);
        p.x = h.x + p.dx; p.y = h.y + p.dy;
        p.leftBehind = false;
      } else {
        // Комната: ходим внутри избы, подходим к станциям
        p.rx = u.clamp(p.rx + ip.mx * B.PLAYERS.speed * 0.45 * dt,
                       -B.MOVE.roomHalfW, B.MOVE.roomHalfW);
        p.ry = u.clamp(p.ry + ip.my * B.PLAYERS.speed * 0.45 * dt,
                       -B.MOVE.roomHalfH, B.MOVE.roomHalfH);
      }
    }
    // На крыльце действие [N] чинит ножки / подбрасывает уголь в печь
    for (i = 0; i < 2; i++) {
      var q = this.players[i], iq = I['p' + (i + 1)];
      if (!q.deck || !this._edge('deckUse' + i, iq.collect)) continue;
      if (h.legsHp < h.legsHpMax) {
        h.legsHp = Math.min(h.legsHpMax, h.legsHp + 12);
        this._log('С крыльца подправили ножки: +12 HP', 'station');
        this.emit('repair', {}); this._floater(q.x, q.y, '+12 ножки', '#9fd8ff');
      } else if (h.coal >= 2) {
        h.coal -= 2; h.heat = Math.min(h.heatMax, h.heat + 20);
        this._log('С крыльца подбросили уголь: +20 Жара', 'station');
        this.emit('stoke', {}); this._floater(q.x, q.y, '+20 ЖАР', '#ffb347');
      }
    }
  };
  var origPlayers = W.prototype._players;
  W.prototype._players = function (dt, I) {
    origPlayers.call(this, dt, I);
    this._zonesMove(dt, I);
  };
  var origGameplayStep = W.prototype._gameplayStep;
  W.prototype._gameplayStep = function (dt, I) {
    origGameplayStep.call(this, dt, I);
    this._cycleDeck(I);
  };

  // ---- §11.1 Путевые главы: интересность без победы --------------------------
  W.prototype._chapters = function (dt, I) {
    if (!this.chapter) return;
    var C = this.chapter, st = this.stats, done = false;
    var val = C.goal === 'harvest' ? st.harvests : C.goal === 'kill' ? st.kills :
              C.goal === 'event' ? st.eventsResolved : st.chaptersDone || 0;
    C.progress = Math.min(C.need, Math.max(0, val - (C.base || 0)));
    if (val - (C.base || 0) >= C.need) done = true;
    if (!done) return;
    st.chaptersDone = (st.chaptersDone || 0) + 1;
    C.done = st.chaptersDone;
    var rw = B.CHAPTERS[C.index % B.CHAPTERS.length].reward;
    this.hut.sparks += (rw.sparks || 0);
    if (rw.fragment) this.reveal(this.hut.x, this.hut.y, B.FRAGMENT_RADIUS);
    if (rw.recipe) this.hut.recipes += 1;
    if (rw.korma) this.kormaStock.push(B.TEMP_KORMA[st.chaptersDone % B.TEMP_KORMA.length].id);
    this._log('ГЛАВА «' + C.name + '» завершена: +' + (rw.sparks || 0) + ' Искр, ' +
              'новая глава впереди', 'chapter');
    this.emit('chapter', { n: C.done });
    this._floater(this.hut.x, this.hut.y, '✧ ГЛАВА ' + C.done, '#ffe9a8');
    this._endExpedition('глава');
    // Следующая глава: детерминированный выбор из шаблонов
    var tpl = B.CHAPTERS[this.fxRng.int(0, B.CHAPTERS.length - 1)];
    this.chapter = { index: C.index + 1, name: tpl.name, hint: tpl.hint,
                     goal: tpl.goal, need: tpl.n, progress: 0, done: C.done,
                     base: val, reward: tpl.reward };
  };

  // ---- §11.2 «Летопись походов» вместо «истории ранов» ----------------------
  W.prototype._endExpedition = function (cause) {
    var s = this._expStart, st = this.stats;
    var versts = u.round1((st.distance - s.versts) / 10);
    if (versts < B.EXPEDITION.minVersts && cause !== 'откат') return;
    this.expeditions.push({
      n: this.expeditions.length + 1, from: u.fmt(s.t), to: u.fmt(this.time),
      versts: versts, chapters: st.chaptersDone || 0, kills: st.kills,
      harvests: st.harvests, combos: st.combos, cause: cause,
      zone: this._chunkAt(this.hut.x, this.hut.y).zone
    });
    if (this.expeditions.length > B.EXPEDITION.maxEntries) this.expeditions.shift();
    this._expStart = { t: this.time, x: this.hut.x, y: this.hut.y, versts: st.distance };
    this._log('ПОХОД ' + this.expeditions.length + ' завершён: ' + versts + ' вёрст · ' + cause, 'expedition');
    this.emit('expedition', { n: this.expeditions.length });
  };
  var origRollback = W.prototype._rollback;
  W.prototype._rollback = function (reason) {
    var st = this.stats, before = { coal: this.hut.coal, heat: this.hut.heat,
                                    legs: this.hut.legsHp, time: this.time };
    origRollback.call(this, reason);
    this.stopReason = { reason: reason, coal: u.round1(before.coal),
                        heat: u.round1(before.heat), legs: u.round1(before.legs),
                        time: u.fmt(before.time), hint: this._stopHint(reason, before) };
    this._endExpedition('откат');
  };
  W.prototype._stopHint = function (reason, before) {
    if (before.coal <= B.MOVE.minCoal) return 'Уголь кончился — чаще заходите в кострища Гари.';
    if (before.heat <= 0) return 'Печь остыла — держите Жар мини-кострами и станцией Печь.';
    if (before.legs <= 0) return 'Ножки сломали — ставьте Заслонку и лягайтесь кормом.';
    return 'Привал: почините избу вдвоём и возьмите новый курс.';
  };
  var origBreakdown = W.prototype._breakdown;
  W.prototype._breakdown = function (reason) {
    if (this.hut.stopped) return;
    origBreakdown.call(this, reason);
    this.stopReason = { reason: reason, coal: u.round1(this.hut.coal),
                        heat: u.round1(this.hut.heat), legs: u.round1(this.hut.legsHp),
                        time: u.fmt(this.time), hint: this._stopHint(reason, this.hut) };
  };

  // ---- §11.3 Калибровка чисел ------------------------------------------------
  W.prototype.calibration = function () {
    var C = B.CALIBRATION;
    return { satietySeconds: u.round1(B.SURVIVAL.satietyMax / B.SURVIVAL.satietyDrain),
             seasonSeconds: B.WORLD.dayLength * B.SEASONS.length,
             daySeconds: B.WORLD.dayLength, stompCd: B.HUT.stompCd,
             stompDamage: B.HUT.stompDamage, legsHp: B.HUT.legsHpStart,
             fragmentRadius: B.FRAGMENT_RADIUS, chapterVersts: C.chapterVersts,
             burnPerSec: B.HUT.burnPerSec, stepPerSec: B.HUT.stepCostPerSec };
  };

  // ---- Обстановка избы: 6 слотов × 12 предметов ------------------------------
  W.prototype._furniture = function (dt, I) {
    if (this._edge('openFurniture', I.openFurniture))
      this.overlay = this.overlay === 'furniture' ? null : 'furniture';
    if (this.overlay !== 'furniture') return;
    if (I.slot > 0) this.hut.slotSel = u.clamp(I.slot - 1, 0, 5);
    var idx = I.choice - 1, F = B.FURNITURE;
    if (idx < 0 || idx >= F.length) return;
    var item = F[idx], h = this.hut, k;
    for (k in item.cost) {
      var have = k === 'coal' ? h.coal : (h.materials[k] || 0);
      if (have < item.cost[k]) { this._log('Не хватает ' + k + ' для «' + item.name + '»', 'craft'); return; }
    }
    for (k in item.cost) {
      if (k === 'coal') h.coal -= item.cost[k]; else h.materials[k] -= item.cost[k];
    }
    var slot = h.slotSel;
    h.slots[slot] = item.id;
    h.furnitureMoves = (h.furnitureMoves || 0) + 1;
    this._recomputeFurniture();
    this._log('ОБСТАНОВКА: слот ' + (slot + 1) + ' → «' + item.name + '» (' + item.desc + ')', 'craft');
    this.emit('furniture', { id: item.id });
  };
  W.prototype._recomputeFurniture = function () {
    var m = { burnMult: 1, legArmor: 0, lightBonus: 0, coldMult: 1, dmgMult: 1,
              warmthRegen: 0, foodMax: 0, coalMax: 0, fearBonus: 0 }, i;
    for (i = 0; i < 6; i++) {
      var id = this.hut.slots[i], def = null;
      for (var j = 0; j < B.FURNITURE.length; j++) if (B.FURNITURE[j].id === id) def = B.FURNITURE[j];
      if (!def || !def.e) continue;
      for (var k in def.e) m[k] = (k === 'burnMult' || k === 'coldMult' || k === 'dmgMult') ?
        m[k] * def.e[k] : m[k] + def.e[k];
    }
    this.mods34 = m;
    this.hut.foodMax = B.SURVIVAL.foodMax + m.foodMax;
    this.hut.coalMax = B.HUT.coalMax + m.coalMax;
  };
  var origStations = W.prototype._stations;
  W.prototype._stations = function (I) {
    if (!I.station) return;
    var id = this.hut.slots[I.station - 1], st = null;
    for (var i = 0; i < B.STATIONS.length; i++) if (B.STATIONS[i].id === id) st = B.STATIONS[i];
    if (!st) { this._log('В этом слоте «' + (id || 'пусто') + '» — не станция', 'station'); return; }
    var h = this.hut;
    if (!this.players.some(function (p) { return p.inside && !p.deck; })) return;
    if ((h.stationCd[st.id] || 0) > 0) return;
    if (st.cost && h.coal < st.cost.coal) return;
    if (st.cost) h.coal -= st.cost.coal;
    if (st.id === 'stove') h.heat = u.clamp(h.heat + 25, 0, h.heatMax);
    else if (st.id === 'bench') this.pending = { type: 'craft', name: 'Верстак' };
    else if (st.id === 'shutter') h.shutterT = 10;
    else if (st.id === 'lantern') this.reveal(h.x, h.y, B.FRAGMENT_RADIUS + h.revealBonus);
    else if (st.id === 'chest') this._grantMaterial(1);
    else if (st.id === 'bed') {
      for (var q = 0; q < 2; q++) {
        this.players[q].warmth = Math.min(B.HUT.warmthMax, this.players[q].warmth + 30);
        this.players[q].hp = Math.min(B.HUT.hpMax, this.players[q].hp + 30);
      }
    }
    h.stationCd[st.id] = st.cd;
    this.stats.stationUses++;
    this._log('СТАНЦИЯ «' + st.name + '»: ' + st.desc, 'station');
    this.emit('station', { id: st.id });
  };

  // ---- «Особая информация» по ролям ------------------------------------------
  W.prototype.roleInfo = function (pid) {
    var p = this.players[pid], isSpark = pid === 1, lines = [], i;
    var ch = this._chunkAt(p.x, p.y);
    if (isSpark) {
      var nodes = 0, frags = 0, radio = 0, traders = 0;
      for (i = 0; i < ch.nodes.length; i++) if (!ch.nodes[i].taken) nodes++;
      for (i = 0; i < ch.fragments.length; i++) if (!ch.fragments[i].taken) frags++;
      for (i = 0; i < ch.radio.length; i++) if (!ch.radio[i].taken) radio++;
      for (i = 0; i < ch.traders.length; i++) traders++;
      lines.push('Узлов рядом: ' + nodes + ' · фрагментов: ' + frags);
      lines.push('Радиочастиц: ' + radio + ' · торговцев: ' + traders);
      lines.push('Следы зверей: ' + ch.beasts.filter(function (b) { return b.alive; }).length);
      lines.push('Климат: ' + u.round1(ch.severity) + ' · зона: ' + ch.zone);
    } else {
      lines.push('Ножки: ' + u.round1(this.hut.legsHp) + '/' + this.hut.legsHpMax +
                 ' · Жар: ' + u.round1(this.hut.heat));
      lines.push('Уголь: ' + u.round1(this.hut.coal) + ' · свет: ' + u.round1(this.hut.lightRadius) + ' м');
      lines.push('Зверей с HP<50%: ' + this._nearbyBeasts(20).filter(function (b) {
        return b.hp < b.maxHp * 0.5; }).length);
      lines.push('Элит рядом: ' + this._nearbyBeasts(20).filter(function (b) { return b.elite; }).length);
      lines.push('Станции на КД: ' + Object.keys(this.hut.stationCd).filter(function (k) {
        return this.hut.stationCd[k] > 0; }, this).length);
    }
    return { title: isSpark ? B.ROLE_INFO.spark.title : B.ROLE_INFO.lumberjack.title,
             lines: lines };
  };

  // ---- Голос и настроение избы (столп №3) -----------------------------------
  W.prototype._hutMood = function (dt) {
    var h = this.hut, mood;
    if (h.stopped || h.legsHp < h.legsHpMax * 0.3) mood = 'groan';
    else if (h.coal < 12 || h.heat < 35) mood = 'ask';
    else if (h.heat > 85 && h.coal > 60) mood = 'sing';
    else if (this.chapter && this.chapter.progress > 0) mood = 'content';
    else mood = 'silent';
    var changed = mood !== this.mood;
    this.mood = mood; this.voice = B.HUT_VOICE[mood];
    this._voiceT += dt;
    if (changed || this._voiceT > 45) {
      this._voiceT = 0;
      this._log('ИЗБА: «' + this.voice + '»', 'voice');
      this.emit('voice', { mood: mood });
    }
  };

  // ---- Временные корма и ачивки ----------------------------------------------
  W.prototype._tempKorma = function (dt, I) {
    var i, m = this.mods34;
    if (I.korma > 0 && this.kormaStock.length) {
      var id = this.kormaStock.shift(), def = null;
      for (i = 0; i < B.TEMP_KORMA.length; i++) if (B.TEMP_KORMA[i].id === id) def = B.TEMP_KORMA[i];
      if (def) {
        this.tempKorma.push({ id: def.id, left: def.dur, dur: def.dur });
        this.stats.kormaUsed = (this.stats.kormaUsed || 0) + 1;
        this._log('ВРЕМЕННЫЙ КОРМ «' + def.name + '»: ' + def.desc, 'craft');
        this.emit('korma', { id: def.id });
      }
    }
    for (i = this.tempKorma.length - 1; i >= 0; i--) {
      this.tempKorma[i].left -= dt;
      if (this.tempKorma[i].left <= 0) {
        this._log('Корм «' + this.tempKorma[i].id + '» закончился', 'craft');
        this.tempKorma.splice(i, 1);
      }
    }
    // Пересчитываем множители от мебели + активных кормов
    this._recomputeFurniture();
    for (i = 0; i < this.tempKorma.length; i++) {
      var kd = null, tid = this.tempKorma[i].id;
      for (var j = 0; j < B.TEMP_KORMA.length; j++) if (B.TEMP_KORMA[j].id === tid) kd = B.TEMP_KORMA[j];
      if (!kd) continue;
      for (var k in kd.e) m[k] = (k === 'burnMult' || k === 'coldMult' || k === 'dmgMult') ?
        m[k] * kd.e[k] : m[k] + kd.e[k];
    }
    this.mods34 = m;
  };
  W.prototype._achievements = function () {
    var st = this.stats, metrics = {
      harvests: st.harvests, kills: st.kills, combos: st.combos,
      revives: st.revives, chapters: st.chaptersDone || 0,
      furnitureMoves: this.hut.furnitureMoves || 0,
      kormaUsed: st.kormaUsed || 0, miniFires: st.miniFires,
      expeditions: this.expeditions.length, tier: this.hut.tier,
      reputation: this.quests.reputation, radio: this.hut.radio
    };
    for (var i = 0; i < B.ACHIEVEMENTS.length; i++) {
      var a = B.ACHIEVEMENTS[i];
      if (this.achievements.indexOf(a.id) >= 0) continue;
      var m = /^(\w+)>=(.+)$/.exec(a.cond);
      if (!m) continue;
      if ((metrics[m[1]] || 0) >= parseFloat(m[2])) {
        this.achievements.push(a.id);
        this.hut.sparks += 2;
        this._log('🏅 ДОСТИЖЕНИЕ: ' + a.name + ' (+2 Искры)', 'achievement');
        this.emit('achievement', { id: a.id });
        this._floater(this.hut.x, this.hut.y, '🏅 ' + a.name, '#ffe9a8');
      }
    }
  };

  // ---- Остаток v2: запасы магазина, фильтры летописи, причина остановки -----
  W.prototype._shopRestock = function (dt) {
    var self = this;
    for (var k in this.chunks) {
      var ch = this.chunks[k];
      if (!ch.village) continue;
      if (!ch.shopStock) {
        ch.shopStock = {}; ch.restockT = 0;
        for (var i = 0; i < B.SHOP.length; i++) ch.shopStock[B.SHOP[i].id] = B.SHOP_RESTOCK.qty;
      }
      ch.restockT += dt;
      if (ch.restockT >= B.SHOP_RESTOCK.seconds) {
        ch.restockT = 0;
        for (var j = 0; j < B.SHOP.length; j++) ch.shopStock[B.SHOP[j].id] = B.SHOP_RESTOCK.qty;
      }
    }
  };
  W.prototype._buyItem34 = function (item) {
    var ch = this._chunkAt(this.hut.x, this.hut.y);
    if (ch.shopStock && ch.shopStock[item.id] <= 0) {
      this._log('«' + item.name + '» раскуплен — заходите позже', 'trade'); return false;
    }
    var ok = origBuy.call(this, item);
    if (ok && ch.shopStock) ch.shopStock[item.id] = Math.max(0, ch.shopStock[item.id] - 1);
    return ok;
  };
  var origBuy = W.prototype._buyItem;
  W.prototype._buyItem = function (item) { return this._buyItem34(item); };
  W.prototype._chronicleFilter = function (I) {
    if (I.logFilter > 0) this.logFilter = (this.logFilter + 1) % B.LOG_FILTERS.length;
  };
  W.prototype.filteredLog = function () {
    var f = B.LOG_FILTERS[this.logFilter];
    if (f === 'все' || !f) return this.log.slice(-14);
    var groups = {
      'ресурсы': ['resource', 'harvest', 'survival'], 'бой': ['combat', 'revive'],
      'события': ['event', 'trade', 'quest', 'chapter', 'expedition'],
      'ремесло': ['craft', 'station', 'achievement'],
      'изба': ['breakdown', 'repair', 'voice', 'move', 'rollback'],
      'обучение': ['tutorial', 'info', 'season', 'pause']
    };
    var g = groups[f] || [];
    return this.log.filter(function (e) { return g.indexOf(e.kind) >= 0; }).slice(-14);
  };

  // ---- Единая точка v3.4 ------------------------------------------------------
  W.prototype._expansionStep = function (dt, I) {
    if (this.paused) return;
    if (this._edge('openHistory', I.openHistory))
      this.overlay = this.overlay === 'history' ? null : 'history';
    this._chapters(dt, I);
    this._hutMood(dt);
    this._tempKorma(dt, I);
    this._furniture(dt, I);
    this._achievements();
    this._shopRestock(dt);
    this._chronicleFilter(I);
    // «Летопись походов» завершается у деревушки
    var ch = this._chunkAt(this.hut.x, this.hut.y);
    if (ch.village && this.travel.reason === 'СТОЯНКА' && this.time - this._expStart.t > 30)
      this._endExpedition('деревушка');
  };

  LCF3.Expansion3 = { installed: true };
  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
