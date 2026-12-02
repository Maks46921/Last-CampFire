/* =============================================================================
 * v3/src/world3.js — ЧИСТАЯ СИМУЛЯЦИЯ ИЗБУШКА v3.1 (без DOM/Canvas).
 * Верхний срез §12 + углубление: интерактивные встречи, магазин/бартер,
 * крафт постоянных кормов, активные станции, сезоны с механикой, открытия,
 * кодекс, летопись и радиолор, процедурные события для звука.
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});
  var B = LCF3.B, u = LCF3.u;

  var DIRS = ['В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ', 'С', 'СВ'];
  function dirName(a) {
    var i = Math.round(((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI / 4)) % 8;
    return DIRS[i];
  }
  function ckey(cx, cy) { return cx + ',' + cy; }

  function World3(opts) {
    opts = opts || {};
    this.seed = (opts.seed === undefined ? 12345 : opts.seed) >>> 0;
    // Отдельный детерминированный поток для эффектов/дропа/цепочек (не сдвигает сид чанков)
    this.fxRng = new LCF3.RNG(this.seed ^ 0x5eed17);
    this.time = 0;
    this.season = 0; this.lastSeason = 0;
    this.chunks = {};
    this.revealed = [];
    this.log = [];
    this.pings = [];
    this.events = [];
    this.prev = {};
    this.pending = null;
    this.chronicleOpen = false;
    this.overlay = null;          // 'map' | 'inventory' | 'help' | 'pause'
    this.paused = false;
    this.rollbackCount = 0;
    this.stats = { distance: 0, fragments: 0, stomps: 0, breakdowns: 0, collected: 0,
                   materialCycle: 0, stationUses: 0, buys: 0, barters: 0,
                   eventsResolved: 0, crafts: 0, kills: 0, combos: 0, harvests: 0,
                   revives: 0, miniFires: 0, damageDealt: 0, damageTaken: 0,
                   chaptersDone: 0, kormaUsed: 0, furnitureMoves: 0 };
    this.codex = { zones: [], beasts: [], recipes: [], events: [] };
    this.discoveries = [B.DISCOVERY[0].name];
    this.lore = [];
    // v3.3: мини-костри, цепочки событий, репутация, задания, обучение
    this.miniFires = [];
    this.quests = { chains: [], reputation: 0, wanderer: null, dog: null, dogSeen: false };
    this.tutorialStep = 0;
    this.tutorialMsg = B.TUTORIAL[0].msg;
    this.contextHint = '';
    this.floaters = [];
    // --- v3.4: осознанное движение, зоны, главы, походы, обстановка ---
    this.env = { coldMult: 1, beastMult: 1, lightMult: 1, dark: false,
                 dayPhase: 0, isNight: false, lightK: 1 };
    this.chapter = { index: 0, name: B.CHAPTERS[0].name, hint: B.CHAPTERS[0].hint,
                     goal: B.CHAPTERS[0].goal, need: B.CHAPTERS[0].n, progress: 0,
                     done: 0, reward: null };
    this.expeditions = [];
    this._expStart = { t: 0, x: 0, y: 0, versts: 0 };
    this.achievements = [];
    this.logFilter = 0;
    this.tempKorma = [];       // активные временные корма { id, left, dur }
    this.kormaStock = [];      // найденные, но не применённые
    this.mods34 = { burnMult: 1, legArmor: 0, lightBonus: 0, coldMult: 1, dmgMult: 1,
                    warmthRegen: 0, foodMax: 0, coalMax: 0, fearBonus: 0 };
    this.stopReason = null;
    this.voice = B.HUT_VOICE.content;
    this.mood = 'content';
    this._voiceT = 0;
    this.travel = { go: false, legLeft: B.MOVE.maxLeg, restT: 0, reason: 'СТОЯНКА' };
    this.deckAll = false;

    var materials = {};
    for (var mi = 0; mi < B.MATERIALS.length; mi++) materials[B.MATERIALS[mi].id] = 0;

    this.hut = {
      x: 0, y: 0, heading: 0, moving: false,
      coal: B.HUT.coalStart, coalMax: B.HUT.coalMax,
      food: B.SURVIVAL.foodStart, foodMax: B.SURVIVAL.foodMax,
      feed: B.HUT.feedStart, sparks: 0, radio: 0, materials: materials,
      heat: B.HUT.heatStart, heatMax: B.HUT.heatMax,
      legsHp: B.HUT.legsHpStart, legsHpMax: B.HUT.legsHpMax,
      burnMult: 1, legArmor: 0, stompCdMult: 1, revealBonus: 0, repairMult: 1,
      upgrades: [], recipes: 0, tier: 0,
      stopped: false, stopT: 0, repairHold: 0, stompCd: 0,
      stationCd: {}, shutterT: 0, lastVillage: null,
      lightRadius: B.LIGHT.base,
      // v3.4: обстановка избы
      slots: ['stove', 'bench', 'shutter', 'lantern', 'chest', 'bed'],
      slotSel: 0, furnitureMoves: 0
    };
    this.players = [this._makePlayer(0), this._makePlayer(1)];
    this.viewMode = 'shared';

    this.reveal(0, 0, B.FOG_START);
    this._ensureChunks();
    this._log('Изба вышла в лес. Карта открыта только вокруг стоянки.', 'move');
    this._log('ОТКРЫТИЕ: ' + B.DISCOVERY[0].name + ' — ' + B.DISCOVERY[0].desc, 'discovery');
  }

  World3.prototype._makePlayer = function (i) {
    var kind = i === 0 ? 'lumberjack' : 'spark';
    return { id: i, kind: kind, x: this.hut.x + (i === 0 ? -1 : 1), y: this.hut.y,
             inside: true, warmth: B.HUT.warmthMax, hp: B.HUT.hpMax,
             satiety: B.SURVIVAL.satietyMax, down: false, leftBehind: false,
             backpack: { coal: 0, food: 0, feed: 0, mats: {} },
             facing: { x: 1, y: 0 }, attackCd: 0, blockCd: 0, dodgeCd: 0,
             abilityCd: 0, eatCd: 0, blocking: 0, iFrames: 0,
             downTimer: 0, reviveHold: 0, lastDamageAt: -99, burn: 0,
             // v3.4: прогулка по избе (комната) и по крыльцу (палуба)
             deck: false, rx: i === 0 ? -2 : 2, ry: 0, dx: 0, dy: 0 };
  };

  World3.prototype._log = function (msg, kind) {
    this.log.push({ t: u.round1(this.time), msg: msg, kind: kind || 'info' });
    if (this.log.length > 200) this.log.shift();
  };
  World3.prototype.emit = function (kind, data) {
    this.events.push({ kind: kind, data: data || {} });
    if (this.events.length > 100) this.events.shift();
  };
  World3.prototype.drainEvents = function () { var e = this.events.slice(); this.events = []; return e; };
  World3.prototype.addCodex = function (kind, value) {
    var arr = this.codex[kind];
    if (arr && arr.indexOf(value) < 0) arr.push(value);
  };

  // ---- Детерминированная генерация чанка -----------------------------------
  World3.prototype._genChunk = function (cx, cy) {
    var rng = LCF3.chunkRng(this.seed, cx, cy);
    var ox = cx * B.CHUNK, oy = cy * B.CHUNK;
    var distStart = Math.sqrt(ox * ox + oy * oy);
    var trend = B.CLIMATE.trendPer100m * distStart / 100;
    var harsh = rng.next() < 0.5, many = rng.next() < 0.5;
    var severity = u.clamp(0.15 + trend + (harsh ? B.CLIMATE.harshBonus : 0) +
                           rng.range(-B.CLIMATE.patchJitter, B.CLIMATE.patchJitter), 0, 1);
    var density = u.clamp(0.15 + (many ? B.CLIMATE.manyBonus : 0) + rng.range(0, 0.15), 0, 1);
    var permanentSeason = rng.next() < B.CLIMATE.permanentSeasonChance ? rng.int(0, 3) : null;
    var tier = Math.min(B.DISCOVERY.length - 1, Math.floor(distStart / 300));
    var zone = B.DISCOVERY[tier].name;

    var ch = { cx: cx, cy: cy, severity: severity, density: density,
               harsh: harsh, many: many, permanentSeason: permanentSeason,
               tier: tier, zone: zone,
               nodes: [], beasts: [], fragments: [], radio: [], events: [],
               traders: [], npcs: [], village: null };

    var n = rng.int(2, 4), i, j;
    for (i = 0; i < n; i++) {
      var roll = rng.next();
      var kind = roll < 0.18 ? 'coal' : (roll < 0.34 ? 'food' : 'normal');
      var nd = { x: ox + rng.range(2, B.CHUNK - 2), y: oy + rng.range(2, B.CHUNK - 2),
                 kind: kind, coal: kind === 'coal' ? B.WORLD.coalNodeBonus : B.WORLD.nodeCoal,
                 food: kind === 'food' ? rng.int(2, 4) : 0,
                 feed: kind === 'coal' ? B.WORLD.coalNodeFeed : 0,
                 material: null, taken: false, tier: tier,
                 // v3.3: модификаторы узлов и синхронный сбор (как v2.3)
                 mods: [], needsBoth: false, needSpark: false, progress: 0,
                 syncT: 0, syncOpen: false, syncDone: false };
      if (rng.next() < B.WORLD.materialChance)
        nd.material = B.MATERIALS[rng.int(0, B.MATERIALS.length - 1)].id;
      var mc = rng.next() < B.HARVEST.modChance ? rng.int(0, B.HARVEST.maxMods) : 0;
      var modPool = ['snow', 'ice', 'collapse', 'tracks', 'rich'];
      for (j = 0; j < mc; j++) {
        var md = rng.pick(modPool);
        if (nd.mods.indexOf(md) < 0) nd.mods.push(md);
      }
      if (nd.mods.indexOf('collapse') >= 0 || rng.next() < B.HARVEST.syncNodeChance) nd.needsBoth = true;
      if (nd.mods.indexOf('ice') >= 0 || rng.next() < B.HARVEST.sparkNodeChance) nd.needSpark = true;
      ch.nodes.push(nd);
    }
    var m = Math.floor(density * 3);
    for (i = 0; i < m; i++) {
      var bx = ox + rng.range(2, B.CHUNK - 2), by = oy + rng.range(2, B.CHUNK - 2);
      var elite = rng.next() < B.COMBAT.eliteChance;
      var hp = Math.round(B.BEASTS.hp * (elite ? B.COMBAT.eliteHpMult : 1));
      ch.beasts.push({ x: bx, y: by, homeX: bx, homeY: by,
                       kind: rng.next() < 0.5 ? 'stationary' : 'roaming',
                       hp: hp, maxHp: hp, alive: true, aggressive: false, cd: 0,
                       fear: 0, blind: 0, burn: 0, elite: elite,
                       affix: elite ? rng.pick(['ice', 'berserk', 'scavenger']) : null,
                       tier: tier, name: B.BEAST_NAMES[tier] });
    }
    if (rng.next() < 0.12) {
      ch.village = { x: ox + rng.range(4, B.CHUNK - 4), y: oy + rng.range(4, B.CHUNK - 4),
                     name: 'Деревушка ' + (cx + 100) + ':' + (cy + 100) };
    }
    if (rng.next() < B.WORLD.eventChance) {
      ch.events.push({ x: ox + rng.range(3, B.CHUNK - 3), y: oy + rng.range(3, B.CHUNK - 3),
                       id: rng.pick(B.EVENTS).id, resolved: false });
    }
    if (rng.next() < 0.20) {
      ch.fragments.push({ x: ox + rng.range(3, B.CHUNK - 3), y: oy + rng.range(3, B.CHUNK - 3), taken: false });
    }
    if (rng.next() < B.WORLD.radioChance) {
      ch.radio.push({ x: ox + rng.range(3, B.CHUNK - 3), y: oy + rng.range(3, B.CHUNK - 3), taken: false });
    }
    if (rng.next() < B.WORLD.traderChance) {
      var tx = ox + rng.range(4, B.CHUNK - 4), ty = oy + rng.range(4, B.CHUNK - 4);
      ch.traders.push({ x: tx, y: ty, homeX: tx, homeY: ty });
    }
    // v3.3: путник с заданием и заблудившийся пёс (B1.6 / B4.2 из v2)
    if (rng.next() < 0.10) {
      ch.npcs.push({ type: 'wanderer', x: ox + rng.range(4, B.CHUNK - 4),
                     y: oy + rng.range(4, B.CHUNK - 4), done: false });
    }
    if (rng.next() < 0.08) {
      ch.npcs.push({ type: 'dog', x: ox + rng.range(4, B.CHUNK - 4),
                     y: oy + rng.range(4, B.CHUNK - 4), fed: false });
    }
    return ch;
  };

  World3.prototype._ensureChunk = function (cx, cy) {
    var k = ckey(cx, cy);
    if (!this.chunks[k]) this.chunks[k] = this._genChunk(cx, cy);
    return this.chunks[k];
  };
  World3.prototype._ensureChunks = function () {
    var h = this.hut, cx = Math.floor(h.x / B.CHUNK), cy = Math.floor(h.y / B.CHUNK), dx, dy, k;
    for (dx = -B.GEN_RADIUS; dx <= B.GEN_RADIUS; dx++)
      for (dy = -B.GEN_RADIUS; dy <= B.GEN_RADIUS; dy++) this._ensureChunk(cx + dx, cy + dy);
    for (k = 1; k <= B.GEN_AHEAD; k++) {
      var ax = h.x + Math.cos(h.heading) * B.CHUNK * k;
      var ay = h.y + Math.sin(h.heading) * B.CHUNK * k;
      this._ensureChunk(Math.floor(ax / B.CHUNK), Math.floor(ay / B.CHUNK));
    }
  };
  World3.prototype._chunkAt = function (x, y) {
    return this._ensureChunk(Math.floor(x / B.CHUNK), Math.floor(y / B.CHUNK));
  };
  World3.prototype.climateAt = function (x, y) {
    var ch = this._chunkAt(x, y); return ch ? ch.severity : 0.2;
  };
  World3.prototype.seasonAt = function (x, y) {
    var ch = this._chunkAt(x, y);
    return ch && ch.permanentSeason !== null && ch.permanentSeason !== undefined ? ch.permanentSeason : this.season;
  };
  World3.prototype.seasonCfg = function (x, y) {
    return B.SEASONS[this.seasonAt(x, y)] || B.SEASONS[0];
  };

  // ---- Карта / разведка ----------------------------------------------------
  World3.prototype.reveal = function (x, y, r) {
    this.revealed.push({ x: x, y: y, r: r });
    if (this.revealed.length > 400) this.revealed.shift();
  };
  World3.prototype.isRevealed = function (x, y) {
    for (var i = 0; i < this.revealed.length; i++) {
      var c = this.revealed[i];
      if ((x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) <= c.r * c.r) return true;
    }
    return false;
  };

  // ---- Ввод: любое важное действие без проверки согласия (столп №2) --------
  World3.prototype._edge = function (key, val) {
    var was = !!this.prev[key]; this.prev[key] = !!val;
    return !!val && !was;
  };
  World3.prototype.setCourse = function (angle) {
    if (Math.abs(this.hut.heading - angle) < 1e-6) return;
    this.hut.heading = angle;
    this._log('Курс сменён: ' + dirName(angle) + ' (пинг + договорённость вслух)', 'move');
  };

  // ---- Ресурсы: материалы, радиолор, эффекты -------------------------------
  World3.prototype._grantMaterial = function (n) {
    var h = this.hut;
    for (var i = 0; i < n; i++) {
      var m = B.MATERIALS[(this.stats.materialCycle++) % B.MATERIALS.length];
      h.materials[m.id] = (h.materials[m.id] || 0) + 1;
    }
  };
  World3.prototype._grantRadio = function (n) {
    var h = this.hut;
    for (var i = 0; i < n; i++) {
      h.radio++;
      var line = B.LORE[(h.radio - 1) % B.LORE.length];
      this.lore.push(line);
      this._log('Радиочастица: «' + line + '»', 'lore');
    }
    this.emit('lore', { count: n });
  };
  World3.prototype._spawnBeasts = function (n) {
    var ch = this._chunkAt(this.hut.x, this.hut.y);
    for (var i = 0; i < n; i++) {
      ch.beasts.push({ x: this.hut.x + 2 + i, y: this.hut.y + 1,
                       homeX: this.hut.x + 2 + i, homeY: this.hut.y + 1,
                       kind: 'stationary', hp: B.BEASTS.hp, alive: true,
                       aggressive: true, cd: 0, tier: this.hut.tier,
                       name: B.BEAST_NAMES[this.hut.tier] });
    }
  };
  World3.prototype._applyEffect = function (e, src) {
    var h = this.hut;
    if (!e) return;
    if (e.coal) h.coal = u.clamp(h.coal + e.coal, 0, h.coalMax);
    if (e.feed) h.feed = Math.max(0, h.feed + e.feed);
    if (e.sparks) h.sparks = Math.max(0, h.sparks + e.sparks);
    if (e.heat) h.heat = u.clamp(h.heat + e.heat, 0, h.heatMax);
    if (e.legsDamage) {
      h.legsHp = Math.max(0, h.legsHp - e.legsDamage);
      if (h.legsHp <= 0) this._breakdown('ножки повреждены встречей');
    }
    if (e.recipe) h.recipes += e.recipe;
    if (e.radio) this._grantRadio(e.radio);
    if (e.fragment) {
      this.reveal(h.x, h.y, B.FRAGMENT_RADIUS + h.revealBonus);
      this.stats.fragments += e.fragment;
    }
    if (e.material) this._grantMaterial(e.material);
    if (e.log) this._log('Встреча отмечена пингом: ' + src, 'event');
    if (e.spawnBeast) this._spawnBeasts(e.spawnBeast);
    if (e.barter) this.pending = { type: 'barter', name: 'Странствующий торговец' };
  };

  // ---- Сбор, торговля, верстак --------------------------------------------
  World3.prototype._collect = function (p) {
    var h = this.hut, ch = this._chunkAt(p.x, p.y), i, got = false;
    var cfg = this.seasonCfg(p.x, p.y);
    for (i = 0; i < ch.nodes.length; i++) {
      var nd = ch.nodes[i];
      if (!nd.taken && (nd.tier || 0) <= h.tier && u.dist(p, nd) <= B.PLAYERS.pickupRadius) {
        nd.taken = true;
        var coalGain = Math.round(nd.coal * cfg.harvestMult);
        h.coal = Math.min(h.coalMax, h.coal + coalGain);
        if (nd.feed) h.feed += nd.feed;
        if (nd.material) { h.materials[nd.material] = (h.materials[nd.material] || 0) + 1; }
        this.stats.collected++;
        this._log('Собрано: +' + coalGain + ' угля' +
                  (nd.feed ? ', +' + nd.feed + ' корма' : '') +
                  (nd.material ? ', +1 ' + nd.material : ''), 'resource');
        this.emit('collect', { coal: coalGain });
        got = true;
      }
    }
    for (i = 0; i < ch.fragments.length; i++) {
      var fr = ch.fragments[i];
      if (!fr.taken && u.dist(p, fr) <= B.PLAYERS.pickupRadius) {
        fr.taken = true; this.reveal(fr.x, fr.y, B.FRAGMENT_RADIUS + h.revealBonus);
        this.stats.fragments++;
        this._log('Найден фрагмент исследования: открыт радиус ' + B.FRAGMENT_RADIUS + ' м', 'resource');
        this.emit('fragment', {}); got = true;
      }
    }
    for (i = 0; i < ch.radio.length; i++) {
      var rd = ch.radio[i];
      if (!rd.taken && u.dist(p, rd) <= B.PLAYERS.pickupRadius) {
        rd.taken = true; this._grantRadio(1); got = true;
      }
    }
    if (ch.village && u.dist(p, ch.village) <= B.PLAYERS.villageRadius) {
      h.sparks += B.WORLD.villageSparks;
      this._log('Торговля в ' + ch.village.name + ': +' + B.WORLD.villageSparks + ' Искр', 'trade');
      got = true;
    }
    // Встреча / торговец рядом — открываем оверлей (решение вдвоём, без проверки).
    for (i = 0; i < ch.events.length; i++) {
      var ev = ch.events[i];
      if (!ev.resolved && u.dist(p, ev) <= B.PLAYERS.pickupRadius + 1) {
        this.pending = { type: 'event', id: ev.id, x: ev.x, y: ev.y, key: ckey(ch.cx, ch.cy), idx: i };
        this._log('ВСТРЕЧА: ' + LCF3.eventById(ev.id).name + ' — выберите вместе [1…3]', 'event');
        this.emit('event', { id: ev.id }); got = true;
      }
    }
    for (i = 0; i < ch.traders.length; i++) {
      var tr = ch.traders[i];
      if (u.dist(p, tr) <= B.PLAYERS.traderRadius) {
        this.pending = { type: 'barter', name: 'Странствующий торговец' };
        this._log('СТРАНСТВУЮЩИЙ ТОРГОВЕЦ: бартер без Искр [1…4]', 'trade');
        this.emit('trader', {}); got = true;
      }
    }
    if (!got) this._log('Рядом нечего собирать', 'info');
    return got;
  };

  World3.prototype._nearVillage = function () {
    var ch = this._chunkAt(this.hut.x, this.hut.y);
    return ch.village && u.dist(this.hut, ch.village) <= B.PLAYERS.villageRadius + 2;
  };
  World3.prototype._nearTrader = function () {
    var ch = this._chunkAt(this.hut.x, this.hut.y), i;
    for (i = 0; i < ch.traders.length; i++)
      if (u.dist(this.hut, ch.traders[i]) <= B.PLAYERS.traderRadius + 3) return true;
    for (i = 0; i < 2; i++) {
      var p = this.players[i];
      if (p.inside) continue;
      var pc = this._chunkAt(p.x, p.y);
      for (var j = 0; j < pc.traders.length; j++)
        if (u.dist(p, pc.traders[j]) <= B.PLAYERS.traderRadius) return true;
    }
    return false;
  };

  World3.prototype._buyFragment = function () {
    var h = this.hut;
    if (!this._nearVillage()) { this._log('Фрагменты продают только в деревушке', 'trade'); return false; }
    if (h.sparks < B.FRAGMENT_COST) {
      this._log('Не хватает Искр (нужно ' + B.FRAGMENT_COST + ')', 'trade'); return false;
    }
    h.sparks -= B.FRAGMENT_COST;
    this.reveal(h.x, h.y, B.FRAGMENT_RADIUS + h.revealBonus);
    this.stats.fragments++;
    this._log('Куплен фрагмент исследования за ' + B.FRAGMENT_COST + ' Искр', 'trade');
    this.emit('buy', {});
    return true;
  };

  World3.prototype._buyItem = function (item) {
    var h = this.hut;
    if (!this._nearVillage()) { this._log('Магазин только в деревушке', 'trade'); return false; }
    if (h.sparks < item.price) { this._log('Не хватает Искр на «' + item.name + '»', 'trade'); return false; }
    h.sparks -= item.price;
    this._applyEffect(item.e, 'магазин');
    this.stats.buys++;
    this._log('Куплено: ' + item.name + ' (−' + item.price + ' Искр)', 'trade');
    this.emit('buy', { id: item.id });
    return true;
  };

  World3.prototype._barter = function (deal) {
    var h = this.hut, k;
    for (k in deal.give) {
      var need = deal.give[k];
      if (k === 'coal') { if (h.coal < need) { this._log('Не хватает угля для обмена', 'trade'); return false; } }
      else if (k === 'feed') { if (h.feed < need) { this._log('Не хватает корма для обмена', 'trade'); return false; } }
      else if ((h.materials[k] || 0) < need) { this._log('Не хватает ' + k + ' для обмена', 'trade'); return false; }
    }
    for (k in deal.give) {
      var val = deal.give[k];
      if (k === 'coal') h.coal -= val;
      else if (k === 'feed') h.feed -= val;
      else h.materials[k] -= val;
    }
    this._applyEffect(deal.get, 'бартер');
    this.stats.barters++;
    this._log('Бартер: ' + deal.name, 'trade');
    this.emit('barter', {});
    return true;
  };

  // ---- Постоянные корма (крафт на верстаке) --------------------------------
  World3.prototype._craftPermanent = function (rec) {
    var h = this.hut, k;
    if (rec.tier > h.tier) { this._log('«' + rec.name + '» ещё не открыто (нужно дальше в путь)', 'craft'); return false; }
    if (h.upgrades.indexOf(rec.id) >= 0) { this._log('«' + rec.name + '» уже применено', 'craft'); return false; }
    for (k in rec.cost) {
      if (k === 'coal') { if (h.coal < rec.cost[k]) { this._log('Не хватает угля для «' + rec.name + '»', 'craft'); return false; } }
      else if ((h.materials[k] || 0) < rec.cost[k]) { this._log('Не хватает ' + k + ' для «' + rec.name + '»', 'craft'); return false; }
    }
    for (k in rec.cost) {
      if (k === 'coal') h.coal -= rec.cost[k]; else h.materials[k] -= rec.cost[k];
    }
    var e = rec.e;
    if (e.burnMult) h.burnMult *= e.burnMult;
    if (e.legsHpMax) { h.legsHpMax += e.legsHpMax; h.legsHp = Math.min(h.legsHpMax, h.legsHp + e.legsHpMax); }
    if (e.legArmor) h.legArmor += e.legArmor;
    if (e.stompCdMult) h.stompCdMult *= e.stompCdMult;
    if (e.revealBonus) h.revealBonus += e.revealBonus;
    if (e.coalMax) h.coalMax += e.coalMax;
    if (e.repairMult) h.repairMult *= e.repairMult;
    h.upgrades.push(rec.id);
    this.stats.crafts++;
    this.addCodex('recipes', rec.id);
    this._log('ПОСТОЯННЫЙ КОРМ: ' + rec.name + ' — ' + rec.desc, 'craft');
    this.emit('craft', { id: rec.id });
    return true;
  };

  // ---- Активные станции избы ------------------------------------------------
  World3.prototype._stations = function (I) {
    if (!I.station) return;
    var st = B.STATIONS[I.station - 1];
    if (!st) return;
    if (!this.players.some(function (p) { return p.inside; })) {
      this._log('Станцией может пользоваться только тот, кто в избе', 'station'); return;
    }
    var h = this.hut;
    if ((h.stationCd[st.id] || 0) > 0) { this._log(st.name + ' ещё не готова', 'station'); return; }
    if (st.cost && st.cost.coal && h.coal < st.cost.coal) {
      this._log('Не хватает угля для «' + st.name + '»', 'station'); return;
    }
    if (st.cost && st.cost.coal) h.coal -= st.cost.coal;
    if (st.id === 'stove') h.heat = u.clamp(h.heat + 25, 0, h.heatMax);
    else if (st.id === 'bench') this.pending = { type: 'craft', name: 'Верстак' };
    else if (st.id === 'shutter') h.shutterT = 10;
    else if (st.id === 'lantern') this.reveal(h.x, h.y, B.FRAGMENT_RADIUS + h.revealBonus);
    else if (st.id === 'chest') this._grantMaterial(1);
    else if (st.id === 'bed') {
      for (var i = 0; i < 2; i++) {
        this.players[i].warmth = Math.min(B.HUT.warmthMax, this.players[i].warmth + 30);
        this.players[i].hp = Math.min(B.HUT.hpMax, this.players[i].hp + 30);
      }
    }
    h.stationCd[st.id] = st.cd;
    this.stats.stationUses++;
    this._log('СТАНЦИЯ «' + st.name + '»: ' + st.desc, 'station');
    this.emit('station', { id: st.id });
  };

  // ---- Оверлеи: встреча / магазин / бартер / крафт --------------------------
  World3.prototype._resolvePending = function (I) {
    if (!this.pending || !I.choice) return;
    var p = this.pending, n = I.choice;
    if (p.type === 'event') {
      var def = LCF3.eventById(p.id);
      var opt = def && def.options[n - 1];
      if (opt) {
        this._applyEffect(opt.e, def.name + ' / ' + opt.label);
        this.addCodex('events', p.id);
        var ch = this.chunks[p.key];
        if (ch && ch.events[p.idx]) ch.events[p.idx].resolved = true;
        this.stats.eventsResolved++;
        this._log('ВЫБОР: ' + opt.label, 'event');
        this.emit('eventChoice', { id: p.id, option: n });
      }
    } else if (p.type === 'shop') {
      var item = B.SHOP[n - 1]; if (item) this._buyItem(item);
    } else if (p.type === 'barter') {
      var deal = B.BARTER[n - 1]; if (deal) this._barter(deal);
    } else if (p.type === 'craft') {
      var rec = B.RECIPES[n - 1]; if (rec) this._craftPermanent(rec);
    }
    this.pending = null;
  };
  World3.prototype._openOverlay = function (I) {
    if (this._edge('openShop', I.openShop) && this._nearVillage()) {
      this.pending = { type: 'shop', name: 'Деревушка' };
      this._log('МАГАЗИН ДЕРЕВУШКИ: выберите товар [1…6]', 'trade');
    }
    if (this._edge('openBarter', I.openBarter) && this._nearTrader()) {
      this.pending = { type: 'barter', name: 'Странствующий торговец' };
      this._log('БАРТЕР: выберите обмен [1…4]', 'trade');
    }
    if (this._edge('openCraft', I.openCraft) && this.players.some(function (p) { return p.inside; })) {
      this.pending = { type: 'craft', name: 'Верстак' };
      this._log('ВЕРСТАК: выберите постоянный корм [1…6]', 'craft');
    }
    if (this._edge('closeOverlay', I.closeOverlay) && this.pending) {
      this._log('Оверлей закрыт', 'info'); this.pending = null;
    }
    if (this._edge('toggleChronicle', I.toggleChronicle)) {
      this.chronicleOpen = !this.chronicleOpen;
      this._log(this.chronicleOpen ? 'Летопись открыта' : 'Летопись закрыта', 'info');
    }
  };

  // ---- Поломка, починка, разовый рецепт, мягкий откат ----------------------
  World3.prototype._breakdown = function (reason) {
    var h = this.hut;
    if (h.stopped) return;
    h.stopped = true; h.stopT = 0; h.repairHold = 0;
    this.stats.breakdowns++;
    this._log('ИЗБА ВСТАЛА: ' + reason + '. Чините вдвоём [G]+[K]', 'breakdown');
    this.emit('breakdown', { reason: reason });
  };
  World3.prototype._repair = function (dt, I) {
    var h = this.hut;
    var near = this.players.every(function (p) { return p.inside || u.dist(p, h) <= 3; });
    if (!h.stopped || !near || !I.p1.repair || !I.p2.repair) { h.repairHold = 0; return; }
    h.repairHold += dt;
    if (h.repairHold >= B.HUT.repairHold * h.repairMult && h.coal >= B.HUT.repairCoal) {
      h.coal -= B.HUT.repairCoal;
      h.heat = B.HUT.repairHeat;
      h.stopped = false; h.stopT = 0; h.repairHold = 0;
      h.recipes += 1;
      this._log('Изба починена (-' + B.HUT.repairCoal + ' угля). Открыт РАЗОВЫЙ рецепт.', 'repair');
      this.emit('repair', {});
    }
  };
  World3.prototype._craft = function (I) {
    var h = this.hut;
    if (!this._edge('craft', I.p1.craft || I.p2.craft)) return;
    if (!this.players.some(function (p) { return p.inside; })) return;
    if (h.recipes <= 0) { this._log('Нет разовых рецептов', 'craft'); return; }
    h.recipes -= 1;
    h.upgrades.push('oneShot');
    h.legsHpMax += 10; h.legsHp = h.legsHpMax;
    h.burnMult *= 0.95;
    this._log('Рецепт применён (сгорел): ножки +10 HP, расход печи −5%', 'craft');
    this.emit('craftOneShot', {});
  };
  World3.prototype._nearestVillage = function () {
    var h = this.hut, best = h.lastVillage, bd = best ? u.dist(h, best) : 1e9, k, ch;
    for (k in this.chunks) {
      if (!Object.prototype.hasOwnProperty.call(this.chunks, k)) continue;
      ch = this.chunks[k];
      if (ch.village && u.dist(h, ch.village) < bd) { bd = u.dist(h, ch.village); best = ch.village; }
    }
    return best;
  };
  World3.prototype._rollback = function (reason) {
    var h = this.hut, v = this._nearestVillage();
    if (v) { h.x = v.x; h.y = v.y; h.lastVillage = v; }
    else { h.x = 0; h.y = 0; }
    h.coal = u.round1(Math.max(0, h.coal * (1 - B.HUT.cargoLoss)));
    h.feed = Math.max(0, Math.floor(h.feed * (1 - B.HUT.cargoLoss)));
    h.sparks = Math.max(0, Math.floor(h.sparks * (1 - B.HUT.cargoLoss)));
    h.heat = h.heatMax * 0.6; h.legsHp = h.legsHpMax;
    h.stopped = false; h.stopT = 0; h.repairHold = 0; h.moving = false;
    for (var i = 0; i < 2; i++) {
      var p = this.players[i];
      p.x = h.x + (i === 0 ? -1 : 1); p.y = h.y; p.inside = true;
      p.warmth = B.HUT.warmthMax; p.hp = B.HUT.hpMax; p.down = false; p.leftBehind = false;
    }
    this.pending = null;
    this.rollbackCount++;
    this._log('МЯГКИЙ ОТКАТ (' + reason + '): изба и летопись целы, часть груза потеряна', 'rollback');
    this.emit('rollback', { reason: reason });
    this._ensureChunks();
  };

  // ---- Лягание (корм из Гари, не уголь; ножки не стачиваются) ---------------
  World3.prototype._nearbyBeasts = function (r) {
    var out = [], k, ch, i;
    for (k in this.chunks) {
      if (!Object.prototype.hasOwnProperty.call(this.chunks, k)) continue;
      ch = this.chunks[k];
      for (i = 0; i < ch.beasts.length; i++) {
        var b = ch.beasts[i];
        if (b.alive && (b.tier || 0) <= this.hut.tier && u.dist(b, this.hut) <= r) out.push(b);
      }
    }
    return out;
  };
  World3.prototype._stomp = function (I) {
    var h = this.hut;
    if (!this._edge('stomp', I.p1.stomp || I.p2.stomp)) return;
    if (!this.players.some(function (p) { return p.inside; })) return;
    if (h.feed < B.HUT.stompFeed) { this._log('Нет корма для ножек (нужен особый корм из Гари)', 'combat'); return; }
    if (h.stompCd > 0) return;
    h.feed -= B.HUT.stompFeed; h.stompCd = B.HUT.stompCd * h.stompCdMult;
    var beasts = this._nearbyBeasts(B.HUT.stompRadius), killed = 0;
    for (var i = 0; i < beasts.length; i++) {
      var b = beasts[i], dx = b.x - h.x, dy = b.y - h.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      b.x += dx / d * B.HUT.stompKnockback;
      b.y += dy / d * B.HUT.stompKnockback;
      b.hp -= B.HUT.stompDamage;
      if (b.hp <= 0) { b.alive = false; killed++; }
      this.addCodex('beasts', b.name || B.BEAST_NAMES[b.tier || 0]);
    }
    this.stats.stomps++;
    this._log('ЛЯГАНИЕ: −' + B.HUT.stompFeed + ' корма, ' + beasts.length + ' зверей задето, ' + killed + ' убито', 'combat');
    this.emit('stomp', { killed: killed });
  };

  // ---- Живая экосистема: стоячие / бродячие, атака на ножки ----------------
  World3.prototype._beasts = function (dt) {
    var h = this.hut, beasts = this._nearbyBeasts(30), cfg = this.seasonCfg(h.x, h.y);
    for (var i = 0; i < beasts.length; i++) {
      var b = beasts[i];
      // Свет как территория: напуганный/ослеплённый зверь не грызёт ножки
      if ((b.fear || 0) > 0 || (b.blind || 0) > 0) continue;
      if (b.kind === 'stationary') {
        var sensed = this.players.some(function (p) { return !p.inside && u.dist(p, b) < (p.sneaking ? B.V2PORT.sneak.senseRadius : B.BEASTS.stationarySense); });
        b.aggressive = sensed || u.dist(h, b) < B.BEASTS.attackRange;
      } else {
        b.x += Math.sin(this.time * 0.7 + b.homeX) * B.BEASTS.roamWander;
        b.y += Math.cos(this.time * 0.6 + b.homeY) * B.BEASTS.roamWander;
        b.aggressive = u.dist(h, b) < B.BEASTS.aggroRange * cfg.beastMult;
      }
      b.cd = Math.max(0, b.cd - dt);
      if (b.aggressive && u.dist(h, b) <= B.BEASTS.attackRange && b.cd <= 0 && !h.stopped) {
        b.cd = B.BEASTS.attackCd;
        var dmg = Math.max(1, Math.round(B.BEASTS.legsDamage * cfg.beastMult) - h.legArmor);
        if (h.shutterT > 0) dmg = Math.max(1, Math.round(dmg * 0.5));
        h.legsHp = Math.max(0, h.legsHp - dmg);
        this.addCodex('beasts', b.name || B.BEAST_NAMES[b.tier || 0]);
        this._log('Зверь (' + (b.name || '?') + ') грызёт ножки: −' + dmg + ' HP', 'combat');
        if (h.legsHp <= 0) this._breakdown('ножки сломаны');
      }
    }
  };
  World3.prototype._traders = function () {
    var w = B.WORLD.traderWander, k, ch, i;
    for (k in this.chunks) {
      if (!Object.prototype.hasOwnProperty.call(this.chunks, k)) continue;
      ch = this.chunks[k];
      for (i = 0; i < ch.traders.length; i++) {
        var t = ch.traders[i];
        t.x = t.homeX + Math.sin(this.time * 0.2 + t.homeX) * w;
        t.y = t.homeY + Math.cos(this.time * 0.17 + t.homeY) * w;
      }
    }
  };

  // ---- Игроки: высадка, холод только снаружи, риск отстать -----------------
  World3.prototype._players = function (dt, I) {
    var h = this.hut, cfg = this.seasonCfg(h.x, h.y);
    for (var i = 0; i < 2; i++) {
      var p = this.players[i], ip = I['p' + (i + 1)];
      if (this._edge('disembark' + i, ip.disembark)) {
        p.inside = !p.inside;
        this._log((i === 0 ? 'Дровосек' : 'Искра') + (p.inside ? ' зашёл(ла) в избу' : ' вышел(ла) наружу'), 'move');
      }
      if (p.inside) {
        p.x = h.x + (i === 0 ? -1 : 1); p.y = h.y;
        p.warmth = Math.min(B.HUT.warmthMax, p.warmth + 8 * dt);
        p.hp = Math.min(B.HUT.hpMax, p.hp + 4 * dt);
        p.down = p.hp <= 0; p.leftBehind = false;
      } else {
        var mag = Math.sqrt(ip.mx * ip.mx + ip.my * ip.my) || 1;
        p.x += ip.mx / mag * B.PLAYERS.speed * dt;
        p.y += ip.my / mag * B.PLAYERS.speed * dt;
        var sev = this.climateAt(p.x, p.y), s = this.seasonCfg(p.x, p.y);
        var cold = B.HUT.coldPerSecOutside * (1 + sev * 1.5) * s.coldMult;
        p.warmth = Math.max(0, p.warmth - cold * dt);
        if (p.warmth <= 0) p.hp = Math.max(0, p.hp - B.HUT.coldHpPerSec * dt);
        p.down = p.hp <= 0;
        p.leftBehind = u.dist(p, h) > B.HUT.tether;
        if (p.leftBehind) p.warmth = Math.max(0, p.warmth - dt);
        if (this._edge('collect' + i, ip.collect)) this._collect(p);
      }
      if (this._edge('ping' + i, ip.ping)) {
        this.pings.push({ x: p.x, y: p.y, who: i, life: 6 });
        this._log('ПИНГ от ' + (i === 0 ? 'Дровосека' : 'Искры'), 'info');
        this.emit('ping', { who: i });
      }
    }
    this.viewMode = this.players[0].inside !== this.players[1].inside ? 'split' : 'shared';
    if (this.players[0].down && this.players[1].down) this._rollback('оба игрока вне избы');
  };

  // ---- Открытия по вёрстам --------------------------------------------------
  World3.prototype._discoveries = function () {
    var d = this.stats.distance;
    for (var i = 0; i < B.DISCOVERY.length; i++) {
      var e = B.DISCOVERY[i];
      if (d >= e.dist && this.hut.tier < e.tier) {
        this.hut.tier = e.tier;
        this.discoveries.push(e.name);
        this.reveal(this.hut.x, this.hut.y, B.FRAGMENT_RADIUS + this.hut.revealBonus);
        this._log('ОТКРЫТИЕ: ' + e.name + ' — ' + e.desc, 'discovery');
        this.emit('discovery', { name: e.name });
      }
    }
    var ch = this._chunkAt(this.hut.x, this.hut.y);
    if (ch && ch.zone) this.addCodex('zones', ch.zone);
  };

  // ---- Главный шаг ---------------------------------------------------------
  World3.prototype.step = function (dt, I) {
    I = I || LCF3.blankInput();
    dt = u.clamp(dt, 0, 0.1);
    // Пауза ТОЛЬКО по обоим игрокам (Esc + Backspace), как в v2.
    if (this._edge('pauseBoth', I.pause1 && I.pause2)) {
      this.paused = !this.paused;
      this.overlay = this.paused ? 'pause' : null;
      this._log(this.paused ? 'ПАУЗА (оба подтвердили)' : 'Пауза снята', 'info');
      this.emit('pause', { on: this.paused });
    }
    if (this.paused) return this;
    var h = this.hut;
    this.time += dt;
    if (this._dayNight) this._dayNight(dt);   // v3.4: суточный цикл до всех систем
    this.season = Math.floor(this.time / B.WORLD.dayLength) % B.SEASONS.length;
    if (this.season !== this.lastSeason) {
      this.lastSeason = this.season;
      this._log('СЕЗОН: ' + B.SEASONS[this.season].name, 'season');
      this.emit('season', { season: this.season });
    }
    var cfg = this.seasonCfg(h.x, h.y);

    if (I.course !== null && I.course !== undefined) this.setCourse(I.course);
    // v3.4: изба НЕ идёт сама. Ход — осознанное удержание [Space], только когда
    // все на борту, есть уголь и не привал; после maxLeg метров — обязательный привал.
    if (this._edge('toggleMove', I.toggleMove)) {
      this.travel.go = !this.travel.go;
      this._log(this.travel.go ? 'Курс взят: держите [Space] для движения' : 'Курс снят', 'move');
    }
    var goHeld = !!(I.go || this.travel.go);
    var allAboard = this.players.every(function (p) { return p.inside; });
    var canGo = !h.stopped && h.coal >= B.MOVE.minCoal && allAboard && this.travel.restT <= 0 &&
                !(h.gest && h.gest.cover);   // v3.5: прикрытая печь не даёт ножкам идти
    if (this.travel.restT > 0) this.travel.restT = Math.max(0, this.travel.restT - dt);
    h.moving = goHeld && canGo;
    this.travel.reason = h.stopped ? 'ВСТАЛА' :
      !allAboard ? B.MOVE.reasonWait :
      h.coal < B.MOVE.minCoal ? B.MOVE.reasonCoal :
      (h.gest && h.gest.cover) ? 'УГЛИ ПРИКРЫТЫ' :
      this.travel.restT > 0 ? B.MOVE.reasonRest :
      h.moving ? B.MOVE.reasonGo : 'СТОЯНКА';

    h.coal = Math.max(0, h.coal - B.HUT.burnPerSec * h.burnMult * cfg.burnMult * this.mods34.burnMult *
                              (this._gestureBurn ? this._gestureBurn() : 1) * dt);
    if (h.moving) {
      var cost = B.HUT.stepCostPerSec * dt;
      if (h.coal >= cost) {
        h.coal -= cost;
        var step = B.MOVE.speed * dt;
        h.x += Math.cos(h.heading) * step;
        h.y += Math.sin(h.heading) * step;
        this.stats.distance += step;
        this.travel.legLeft -= step;
        if (this.travel.legLeft <= 0) {
          this.travel.legLeft = B.MOVE.maxLeg;
          this.travel.restT = B.MOVE.restSeconds;
          this._log('ПРИВАЛ: изба прошла ' + B.MOVE.maxLeg + ' м, ножки отдыхают ' +
                    B.MOVE.restSeconds + ' с', 'move');
          this.emit('rest', {});
        }
      }
    }
    if (h.coal <= 0) h.heat = Math.max(0, h.heat - B.HUT.heatDecayStarving * dt);
    if (h.heat <= 0 && !h.stopped) this._breakdown('Жар печи иссяк');

    this._ensureChunks();
    this._discoveries();
    this._traders();
    this._players(dt, I);
    this._repair(dt, I);
    this._craft(I);
    this._stomp(I);
    this._stations(I);
    this._beasts(dt);
    this._gameplayStep(dt, I);
    this._expansionStep(dt, I);
    this._openOverlay(I);
    this._resolvePending(I);

    if (this._edge('buyFragment', I.buyFragment)) this._buyFragment();
    if (this._edge('returnToVillage', I.returnToVillage)) this._rollback('добровольный возврат');

    var ch = this._chunkAt(h.x, h.y);
    if (ch.village && u.dist(h, ch.village) <= B.PLAYERS.villageRadius) h.lastVillage = ch.village;

    if (h.stopped) {
      h.stopT += dt;
      if (h.stopT >= B.HUT.rollbackAfter) this._rollback('починка не удалась');
    }
    h.stompCd = Math.max(0, h.stompCd - dt);
    h.shutterT = Math.max(0, h.shutterT - dt);
    for (var st in h.stationCd) {
      if (h.stationCd[st] > 0) h.stationCd[st] = Math.max(0, h.stationCd[st] - dt);
    }
    for (var j = this.pings.length - 1; j >= 0; j--) {
      this.pings[j].life -= dt;
      if (this.pings[j].life <= 0) this.pings.splice(j, 1);
    }
    return this;
  };

  // ---- Сохранение мира: чанки ПОМНЯТСЯ (сид + дельты + состояние) ----------
  World3.prototype.serialize = function () {
    return JSON.parse(JSON.stringify({
      seed: this.seed, time: this.time, season: this.season, lastSeason: this.lastSeason,
      hut: this.hut, players: this.players, chunks: this.chunks,
      revealed: this.revealed, log: this.log, pings: this.pings, events: this.events,
      prev: this.prev, pending: this.pending, chronicleOpen: this.chronicleOpen,
      rollbackCount: this.rollbackCount, stats: this.stats, codex: this.codex,
      discoveries: this.discoveries, lore: this.lore, viewMode: this.viewMode,
      // --- v3.3 ---
      fxRngS: this.fxRng.s, overlay: this.overlay, paused: this.paused,
      miniFires: this.miniFires, quests: this.quests,
      tutorialStep: this.tutorialStep, tutorialMsg: this.tutorialMsg,
      contextHint: this.contextHint, floaters: this.floaters,
      miniBuild: this._miniBuild || 0, lastResolvedEvent: this._lastResolvedEvent || null,
      // --- v3.4 ---
      env: this.env, chapter: this.chapter, expeditions: this.expeditions,
      expStart: this._expStart, achievements: this.achievements, logFilter: this.logFilter,
      tempKorma: this.tempKorma, kormaStock: this.kormaStock, mods34: this.mods34,
      stopReason: this.stopReason, voice: this.voice, mood: this.mood,
      voiceT: this._voiceT, travel: this.travel, deckAll: this.deckAll
    }));
  };
  World3.restore = function (s) {
    var w = new World3({ seed: s.seed });
    function cp(v) { return JSON.parse(JSON.stringify(v)); }
    w.time = s.time; w.season = s.season; w.lastSeason = s.lastSeason;
    w.hut = cp(s.hut); w.players = cp(s.players); w.chunks = cp(s.chunks);
    w.revealed = cp(s.revealed); w.log = cp(s.log); w.pings = cp(s.pings);
    w.events = cp(s.events); w.prev = cp(s.prev); w.pending = cp(s.pending);
    w.chronicleOpen = !!s.chronicleOpen; w.rollbackCount = s.rollbackCount;
    w.stats = cp(s.stats); w.codex = cp(s.codex); w.discoveries = cp(s.discoveries);
    w.lore = cp(s.lore); w.viewMode = s.viewMode;
    if (s.fxRngS !== undefined) w.fxRng.s = s.fxRngS;
    w.overlay = s.overlay || null; w.paused = !!s.paused;
    w.miniFires = cp(s.miniFires || []); w.quests = cp(s.quests || w.quests);
    w.tutorialStep = s.tutorialStep || 0;
    w.tutorialMsg = s.tutorialMsg || (B.TUTORIAL[0] && B.TUTORIAL[0].msg);
    w.contextHint = s.contextHint || ''; w.floaters = cp(s.floaters || []);
    w._miniBuild = s.miniBuild || 0; w._lastResolvedEvent = s.lastResolvedEvent || null;
    if (s.env) w.env = cp(s.env);
    if (s.chapter) w.chapter = cp(s.chapter);
    w.expeditions = cp(s.expeditions || []); w._expStart = cp(s.expStart || w._expStart);
    w.achievements = cp(s.achievements || []); w.logFilter = s.logFilter || 0;
    w.tempKorma = cp(s.tempKorma || []); w.kormaStock = cp(s.kormaStock || []);
    if (s.mods34) w.mods34 = cp(s.mods34);
    w.stopReason = cp(s.stopReason || null); w.voice = s.voice || B.HUT_VOICE.content;
    w.mood = s.mood || 'content'; w._voiceT = s.voiceT || 0;
    if (s.travel) w.travel = cp(s.travel);
    w.deckAll = !!s.deckAll;
    w._ensureChunks();
    return w;
  };

  // ---- Снимок для HUD -------------------------------------------------------
  World3.prototype.snapshot = function () {
    var h = this.hut, cfg = this.seasonCfg(h.x, h.y);
    return {
      time: this.time, season: this.season, seasonName: B.SEASONS[this.season].name,
      localSeason: cfg.name, dark: cfg.dark,
      heading: h.heading, headingName: dirName(h.heading), moving: h.moving,
      x: h.x, y: h.y, viewMode: this.viewMode,
      coal: h.coal, coalMax: h.coalMax, food: h.food, foodMax: h.foodMax,
      feed: h.feed, sparks: h.sparks, lightRadius: h.lightRadius,
      radio: h.radio, materials: h.materials,
      heat: h.heat, heatMax: h.heatMax, legsHp: h.legsHp, legsHpMax: h.legsHpMax,
      stopped: h.stopped, stopT: h.stopT, repairHold: h.repairHold,
      recipes: h.recipes, upgrades: h.upgrades.slice(), tier: h.tier,
      stompCd: h.stompCd, stationCd: h.stationCd, shutterT: h.shutterT,
      climate: this.climateAt(h.x, h.y), distance: this.stats.distance,
      pending: this.pending, chronicleOpen: this.chronicleOpen,
      overlay: this.overlay, paused: this.paused, contextHint: this.contextHint,
      tutorialMsg: this.tutorialMsg, tutorialStep: this.tutorialStep,
      miniFires: this.miniFires.length, reputation: this.quests.reputation,
      quests: this.quests, floaters: this.floaters.slice(),
      // --- v3.4 ---
      env: this.env, chapter: this.chapter, expeditions: this.expeditions,
      achievements: this.achievements, logFilter: this.logFilter,
      tempKorma: this.tempKorma, kormaStock: this.kormaStock, mods34: this.mods34,
      stopReason: this.stopReason, voice: this.voice, mood: this.mood,
      travel: this.travel, deckAll: this.deckAll, slots: h.slots.slice(),
      slotSel: h.slotSel, calibration: this.calibration ? this.calibration() : null,
      discoveries: this.discoveries.slice(), codex: this.codex,
      loreCount: this.lore.length,
      players: this.players.map(function (p) {
        return { inside: p.inside, warmth: p.warmth, hp: p.hp, down: p.down,
                 satiety: p.satiety, backpack: p.backpack, blocking: p.blocking,
                 iFrames: p.iFrames, attackCd: p.attackCd, blockCd: p.blockCd,
                 dodgeCd: p.dodgeCd, abilityCd: p.abilityCd,
                 leftBehind: p.leftBehind, x: p.x, y: p.y, kind: p.kind };
      }),
      log: this.log.slice(-6), stats: this.stats, rollbackCount: this.rollbackCount,
      chunks: Object.keys(this.chunks).length
    };
  };

  LCF3.World3 = World3;
  LCF3.dirName = dirName;
  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
