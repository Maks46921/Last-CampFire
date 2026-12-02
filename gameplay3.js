/* =============================================================================
 * v3/src/gameplay3.js — геймплей v3.3, перенесённый из v2 в ИЗБУШКУ.
 * Добавляет методы к World3 (чистая симуляция, без DOM):
 *   - выживание: сытость, еда, реген, «лёжа» и воскрешение вдвоём (§2/§3 v2)
 *   - бой: удар в конусе, комбо +15, блок, перекат, Расчистка/Вспышка,
 *          HP/дроп/страх/элиты зверей (§2/§9, B2.4, B2.5 v2)
 *   - рюкзак, перенос, вес, выгрузка в избу (§2/§3 v2)
 *   - ЯВНЫЙ сбор: удержание, кольцо прогресса, модификаторы узлов,
 *          синхронное «3…2…1…ТЯНИ!» (v2.3 nodeInteractState)
 *   - мини-костёр в поле и «свет как территория» (§3, B2.1 v2)
 *   - карта / рюкзак / помощь / пауза по обоим, контекстная подсказка (§10/§11/§14 v2)
 *   - цепочки событий, репутация торговца, путник, пёс (B1.6/B4.2 v2)
 *   - обучающий скрипт первых минут (§14 v2)
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});
  var B = LCF3.B, u = LCF3.u;
  var W = LCF3.World3;

  function cap(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function near(a, b, r) { var dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy <= r * r; }
  function coneHit(from, target, facing, cone, reach) {
    var dx = target.x - from.x, dy = target.y - from.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > reach || d < 0.001) return false;
    var dot = (dx / d) * facing.x + (dy / d) * facing.y;
    return dot >= Math.cos(cone / 2);
  }

  // ---- Явное состояние взаимодействия с узлом (как v2.3) -------------------
  W.prototype.nodeInteractState = function (nd, p) {
    var timeMult = 1, i;
    for (i = 0; i < nd.mods.length; i++) timeMult *= (B.HARVEST.modTime[nd.mods[i]] || 1);
    var needSpark = nd.needSpark || nd.mods.indexOf('ice') >= 0;
    var sparkNear = this.players[1] && !this.players[1].inside &&
                    near(this.players[1], nd, 3);
    var blocked = nd.taken ? 'уже собран' :
      (nd.tier > this.hut.tier) ? 'ещё не открыто' :
      (nd.needsBoth && nd.syncT < B.HARVEST.syncCountdown) ? 'НУЖНЫ ОБА · ждите «ТЯНИ!»' :
      (needSpark && !sparkNear) ? 'нужен факел ИСКРЫ рядом' : null;
    return {
      name: nd.kind === 'coal' ? 'Угольное кострище' : nd.kind === 'food' ? 'Ягодник' : 'Лесопилка',
      region: this._chunkAt(nd.x, nd.y).zone,
      time: u.round1(B.HARVEST.hold * timeMult),
      progress: u.clamp(nd.progress, 0, 1),
      mods: nd.mods.slice(), needBoth: nd.needsBoth, needSpark: needSpark,
      sparkNear: sparkNear, blocked: blocked,
      syncLeft: Math.max(0, u.round1(B.HARVEST.syncCountdown - nd.syncT)),
      syncOpen: nd.syncOpen
    };
  };

  // ---- Контекстное взаимодействие (перекрывает _collect из world3.js) -------
  W.prototype._collect = function (p) {
    var ch = this._chunkAt(p.x, p.y), i, got = false;
    for (i = 0; i < ch.fragments.length; i++) {
      var fr = ch.fragments[i];
      if (!fr.taken && near(p, fr, B.PLAYERS.pickupRadius)) {
        fr.taken = true; this.reveal(fr.x, fr.y, B.FRAGMENT_RADIUS + this.hut.revealBonus);
        this.stats.fragments++;
        this._log('Найден фрагмент карты: открыт радиус ' + B.FRAGMENT_RADIUS + ' м', 'resource');
        this.emit('fragment', {}); got = true;
      }
    }
    for (i = 0; i < ch.radio.length; i++) {
      var rd = ch.radio[i];
      if (!rd.taken && near(p, rd, B.PLAYERS.pickupRadius)) { rd.taken = true; this._grantRadio(1); got = true; }
    }
    if (ch.village && near(p, ch.village, B.PLAYERS.villageRadius)) {
      this.hut.sparks += B.WORLD.villageSparks;
      this._log('Торговля в ' + ch.village.name + ': +' + B.WORLD.villageSparks + ' Искр', 'trade');
      got = true;
    }
    for (i = 0; i < ch.events.length; i++) {
      var ev = ch.events[i];
      if (!ev.resolved && near(p, ev, B.PLAYERS.pickupRadius + 1)) {
        this.pending = { type: 'event', id: ev.id, x: ev.x, y: ev.y,
                         key: ch.cx + ',' + ch.cy, idx: i };
        this._log('ВСТРЕЧА: ' + LCF3.eventById(ev.id).name + ' — выберите вместе [1…3]', 'event');
        this.emit('event', { id: ev.id }); got = true;
      }
    }
    for (i = 0; i < ch.traders.length; i++) {
      if (near(p, ch.traders[i], B.PLAYERS.traderRadius)) {
        this.pending = { type: 'barter', name: 'Странствующий торговец' };
        this._log('СТРАНСТВУЮЩИЙ ТОРГОВЕЦ: бартер без Искр [1…4]', 'trade');
        this.emit('trader', {}); got = true;
      }
    }
    // Путник и пёс (B1.6 v2)
    for (i = 0; i < ch.npcs.length; i++) {
      var np = ch.npcs[i];
      if (!near(p, np, 3)) continue;
      if (np.type === 'wanderer' && !np.done) {
        if (this.hut.food >= B.QUESTS.wandererFood || p.backpack.food >= B.QUESTS.wandererFood) {
          if (p.backpack.food >= B.QUESTS.wandererFood) p.backpack.food -= B.QUESTS.wandererFood;
          else this.hut.food -= B.QUESTS.wandererFood;
          np.done = true; this.quests.wanderer = 'done';
          this.hut.sparks += 3; this.reveal(np.x, np.y, B.FRAGMENT_RADIUS);
          this._log('ПУТНИК: отнесли еду → +3 Искры и открыта карта вокруг', 'quest');
          this.emit('quest', {}); got = true;
        } else { this._log('Путник просит ' + B.QUESTS.wandererFood + ' еды', 'quest'); got = true; }
      }
      if (np.type === 'dog' && !np.fed) {
        if (p.backpack.food > 0 || this.hut.food > 0) {
          if (p.backpack.food > 0) p.backpack.food--; else this.hut.food--;
          np.fed = true; this.quests.dog = 'fed'; this.quests.dogSeen = true;
          var beasts = this._nearbyBeasts(14);
          for (var z = 0; z < beasts.length; z++) beasts[z].fear = B.COMBAT.fearTime;
          this._log('ПЁС прикормлен — звери рядом разбежались', 'quest');
          this.emit('quest', {}); got = true;
        }
      }
    }
    if (!got) this._log('Рядом нечего собирать (уголёк берите удержанием [N])', 'info');
    return got;
  };

  // ---- Выживание: сытость, еда, реген, «лёжа», воскрешение ------------------
  W.prototype._survival = function (dt, I) {
    var h = this.hut, cfg = this.seasonCfg(h.x, h.y), i;
    for (i = 0; i < 2; i++) {
      var p = this.players[i], ip = I['p' + (i + 1)];
      p.eatCd = Math.max(0, p.eatCd - dt);
      p.satiety = Math.max(0, p.satiety - B.SURVIVAL.satietyDrain * cfg.burnMult * dt);
      if (p.satiety <= 0 && !p.down) p.hp = Math.max(0, p.hp - B.SURVIVAL.hungerHpDrain * dt);
      if (p.inside && !p.down) {
        p.hp = Math.min(B.HUT.hpMax, p.hp + B.SURVIVAL.hpRegenInside * dt);
        p.warmth = Math.min(B.HUT.warmthMax, p.warmth + B.SURVIVAL.warmthRegenInside * dt);
      }
      if (p.burn > 0) { p.burn = Math.max(0, p.burn - dt); }
      // Еда: из рюкзака, иначе из запаса избы
      if (this._edge('eat' + i, ip.eat) && p.eatCd <= 0 && !p.down) {
        var src = p.backpack.food > 0 ? 'pack' : (h.food > 0 ? 'hut' : null);
        if (src === 'pack') p.backpack.food--;
        else if (src === 'hut') h.food--;
        if (src) {
          p.satiety = Math.min(B.SURVIVAL.satietyMax, p.satiety + B.SURVIVAL.foodRestore);
          p.warmth = Math.min(B.HUT.warmthMax, p.warmth + B.SURVIVAL.foodWarmth);
          p.eatCd = B.SURVIVAL.eatCd;
          this._log((i === 0 ? 'Дровосек' : 'Искра') + ' поел(а): +' + B.SURVIVAL.foodRestore + ' сытости', 'survival');
          this.emit('eat', {}); this._floater(p.x, p.y, '+🍞', '#ffe9a8');
        } else this._log('Еды нет — соберите ягодник', 'survival');
      }
      p.down = p.hp <= 0;
      if (p.down) p.downTimer += dt; else p.downTimer = 0;
    }
    // Воскрешение: партнёр держит действие рядом с упавшим
    for (i = 0; i < 2; i++) {
      var q = this.players[i], other = this.players[1 - i], iq = I['p' + (i + 1)];
      if (!q.down && other.down && !q.inside && near(q, other, 2.5) &&
          (iq.collect || iq.revive)) {
        other.reviveHold += dt;
        if (other.reviveHold >= B.SURVIVAL.reviveHold) {
          other.down = false; other.downTimer = 0; other.reviveHold = 0;
          other.hp = B.SURVIVAL.reviveHp; other.warmth = 40;
          this.stats.revives++;
          this._log('ВОСКРЕШЕНИЕ: ' + (i === 0 ? 'Дровосек' : 'Искра') + ' поднял(а) напарника', 'revive');
          this.emit('revive', {}); this._floater(other.x, other.y, '+30 HP', '#9fe0a1');
        }
      } else if (!other.down) other.reviveHold = 0;
    }
  };

  // ---- Рюкзак: лимит, вес, выгрузка в избу ----------------------------------
  W.prototype._backpack = function (dt) {
    var h = this.hut, i;
    for (i = 0; i < 2; i++) {
      var p = this.players[i];
      p.backpack.mats = p.backpack.mats || {};
      if (!p.inside && !near(p, h, B.SURVIVAL.depositRadius)) continue;
      var moved = 0;
      var addCoal = Math.min(p.backpack.coal, h.coalMax - h.coal);
      h.coal += addCoal; moved += addCoal; p.backpack.coal -= addCoal;
      var addFood = Math.min(p.backpack.food, h.foodMax - h.food);
      h.food += addFood; moved += addFood; p.backpack.food -= addFood;
      var bf = p.backpack.feed || 0;
      h.feed += bf; moved += bf; p.backpack.feed = 0;
      for (var k in p.backpack.mats) {
        h.materials[k] = (h.materials[k] || 0) + p.backpack.mats[k];
        moved += p.backpack.mats[k]; p.backpack.mats[k] = 0;
      }
      if (moved > 0) {
        this._log('Выгрузка в избу: +' + u.round1(moved) + ' ресурсов', 'resource');
        this.emit('deposit', { n: moved });
      }
    }
  };
  W.prototype._speedMult = function (p) {
    var over = Math.max(0, (p.backpack.coal || 0) - B.SURVIVAL.freeLogs);
    return Math.max(0.55, 1 - over * B.SURVIVAL.weightPenaltyPerLog);
  };

  // ---- ЯВНЫЙ сбор: удержание, модификаторы, «ТЯНИ!» --------------------------
  W.prototype._harvestStep = function (dt, I) {
    var self = this, i, k, ch, j, nd;
    for (k in this.chunks) {
      if (!Object.prototype.hasOwnProperty.call(this.chunks, k)) continue;
      ch = this.chunks[k];
      for (j = 0; j < ch.nodes.length; j++) {
        nd = ch.nodes[j];
        if (nd.taken || nd.tier > this.hut.tier) continue;
        var holders = [];
        for (i = 0; i < 2; i++) {
          var p = this.players[i], ip = I['p' + (i + 1)];
          if (p.inside || p.down) continue;
          if (near(p, nd, B.PLAYERS.pickupRadius + 0.4) && (ip.collect || ip.action)) holders.push(i);
        }
        if (nd.needsBoth) {
          if (holders.length >= 2) {
            nd.syncT += dt;
            if (nd.syncT >= B.HARVEST.syncCountdown) nd.syncOpen = true;
          } else if (!nd.syncOpen) { nd.syncT = Math.max(0, nd.syncT - dt * 2); }
          if (nd.syncOpen && holders.length < 2) { nd.syncOpen = false; nd.syncT = 0; nd.progress = 0; }
        }
        var timeMult = 1;
        for (var mi = 0; mi < nd.mods.length; mi++) timeMult *= (B.HARVEST.modTime[nd.mods[mi]] || 1);
        var needSpark = nd.needSpark || nd.mods.indexOf('ice') >= 0;
        var sparkOk = !needSpark || (this.players[1] && !this.players[1].inside && near(this.players[1], nd, 3));
        var active = holders.length > 0 && (!nd.needsBoth || nd.syncOpen) && sparkOk;
        if (!active) { nd.progress = Math.max(0, nd.progress - dt * 0.4); continue; }
        var rate = (holders.length >= 2 ? B.HARVEST.bothMult : 1) / (B.HARVEST.hold * timeMult);
        nd.progress += dt * rate;
        nd.lastTick = (nd.lastTick || 0) + dt;
        if (nd.lastTick >= B.HARVEST.tickEvery) {
          nd.lastTick = 0;
          this.emit('harvestTick', { x: nd.x, y: nd.y });
        }
        if (nd.progress >= 1) this._completeHarvest(nd, holders, ch);
      }
    }
  };
  W.prototype._completeHarvest = function (nd, holders, ch) {
    nd.taken = true; nd.progress = 1;
    var cfg = this.seasonCfg(nd.x, nd.y), lootMult = 1, i;
    for (i = 0; i < nd.mods.length; i++) lootMult *= (B.HARVEST.modLoot[nd.mods[i]] || 1);
    var coal = Math.round(nd.coal * cfg.harvestMult * lootMult);
    var food = Math.round((nd.food || 0) * lootMult);
    var feed = nd.feed || 0;
    // Распределяем по рюкзакам державших (первый получает основное)
    var p = this.players[holders[0]];
    var capLogs = B.SURVIVAL.backpackLogs[p.kind], capFood = B.SURVIVAL.backpackFood[p.kind];
    p.backpack.coal = Math.min(capLogs, (p.backpack.coal || 0) + coal);
    p.backpack.food = Math.min(capFood, (p.backpack.food || 0) + food);
    p.backpack.feed = (p.backpack.feed || 0) + feed;
    p.backpack.feed = Math.max(0, p.backpack.feed);
    if (nd.material) p.backpack.mats[nd.material] = (p.backpack.mats[nd.material] || 0) + 1;
    this.stats.collected++; this.stats.harvests++;
    this._log('СБОР: +' + coal + ' угля' + (food ? ', +' + food + ' еды' : '') +
              (feed ? ', +' + feed + ' корма' : '') +
              (nd.mods.length ? ' [' + nd.mods.join('/') + ']' : '') +
              (holders.length > 1 ? ' · ВДВОЁМ' : ''), 'resource');
    this.emit('harvest', { coal: coal });
    this._floater(nd.x, nd.y, '+' + coal + ' ⛁', '#ffb347');
    // Шум сбора будит стоячих зверей (A4 v2)
    var beasts = this._nearbyBeasts(B.NOISE ? B.NOISE.harvestRadius : 10);
    for (i = 0; i < beasts.length; i++) if (beasts[i].kind === 'stationary') beasts[i].aggressive = true;
  };

  // ---- Бой: конус, комбо, блок, перекат, способности, звери -----------------
  W.prototype._combat = function (dt, I) {
    var h = this.hut, cfg = this.seasonCfg(h.x, h.y), i;
    for (i = 0; i < 2; i++) {
      var p = this.players[i], ip = I['p' + (i + 1)];
      p.attackCd = Math.max(0, p.attackCd - dt);
      p.blockCd = Math.max(0, p.blockCd - dt);
      p.dodgeCd = Math.max(0, p.dodgeCd - dt);
      p.abilityCd = Math.max(0, p.abilityCd - dt);
      p.blocking = Math.max(0, p.blocking - dt);
      p.iFrames = Math.max(0, p.iFrames - dt);
      if (p.inside || p.down) continue;
      // Направление взгляда — по последнему движению
      var mag = Math.sqrt(ip.mx * ip.mx + ip.my * ip.my);
      if (mag > 0.01) { p.facing.x = ip.mx / mag; p.facing.y = ip.my / mag; }
      // Блок (Дровосек) и перекат (Искра)
      if (this._edge('block' + i, ip.block) && i === 0 && p.blockCd <= 0) {
        p.blocking = B.COMBAT.blockTime; p.blockCd = B.COMBAT.blockCd;
        this._log('Дровосек: БЛОК (−70% урона 1.5 с)', 'combat'); this.emit('block', {});
      }
      if (this._edge('dodge' + i, ip.dodge) && i === 1 && p.dodgeCd <= 0) {
        p.x += p.facing.x * B.COMBAT.dodgeDist;
        p.y += p.facing.y * B.COMBAT.dodgeDist;
        p.iFrames = B.COMBAT.dodgeIFrames; p.dodgeCd = B.COMBAT.dodgeCd;
        this._log('Искра: ПЕРЕКАТ (неуязвимость 0.35 с)', 'combat'); this.emit('dodge', {});
      }
      // Способности
      if (this._edge('ability' + i, ip.ability) && p.abilityCd <= 0) {
        if (i === 0) {   // Расчистка
          var bs = this._nearbyBeasts(B.COMBAT.clearRadius);
          for (var z = 0; z < bs.length; z++) this._damageBeast(bs[z], B.COMBAT.clearDamage, i, true);
          p.abilityCd = B.COMBAT.abilityCdClear;
          this._log('РАСЧИСТКА: ' + bs.length + ' зверей, ' + B.COMBAT.clearDamage + ' урона', 'combat');
          this.emit('ability', { who: i }); this._floater(p.x, p.y, '✦40', '#ffd27a');
        } else {         // Вспышка
          for (var q = 0; q < 2; q++)
            this.players[q].warmth = Math.min(B.HUT.warmthMax,
              this.players[q].warmth + B.COMBAT.flashWarmth);
          var near2 = this._nearbyBeasts(B.COMBAT.flashRadius);
          for (var z2 = 0; z2 < near2.length; z2++) near2[z2].blind = B.COMBAT.flashFear;
          p.abilityCd = B.COMBAT.abilityCdFlash;
          this._log('ВСПЫШКА: +' + B.COMBAT.flashWarmth + ' тепла, звери ослеплены', 'combat');
          this.emit('ability', { who: i }); this._floater(p.x, p.y, '✺', '#9fe8ff');
        }
      }
      // Удар в конусе 90°
      if (ip.attack && p.attackCd <= 0) {
        p.attackCd = B.COMBAT.swing[p.kind];
        var targets = this._nearbyBeasts(B.COMBAT.reach + 1), hit = 0;
        for (var t = 0; t < targets.length; t++) {
          var e = targets[t];
          if (!coneHit(p, e, p.facing, B.COMBAT.cone, B.COMBAT.reach)) continue;
          this._damageBeast(e, B.COMBAT.damage[p.kind], i, false);
          if (i === 1) e.burn = B.COMBAT.burnDuration;   // поджог Искры
          hit++;
        }
        this.emit('attack', { who: i, hit: hit });
      }
    }
    // Звери: урон игрокам, страх света, горение, элиты
    var beasts = this._nearbyBeasts(30);
    for (i = 0; i < beasts.length; i++) {
      var b = beasts[i];
      b.cd = Math.max(0, (b.cd || 0) - dt);
      b.fear = Math.max(0, (b.fear || 0) - dt);
      b.blind = Math.max(0, (b.blind || 0) - dt);
      if (b.burn > 0) {
        b.burn -= dt; b.hp -= B.COMBAT.burnDps * dt;
        if (b.hp <= 0) { this._killBeast(b, 1); continue; }
      }
      if (b.fear > 0 || b.blind > 0) continue;
      // Урон ближайшему игроку снаружи
      var victim = null, bd = 1e9;
      for (var pi = 0; pi < 2; pi++) {
        var pl = this.players[pi];
        if (pl.inside || pl.down) continue;
        var d = u.dist(pl, b); if (d < 1.5 && d < bd) { bd = d; victim = pl; }
      }
      if (victim && b.cd <= 0) {
        b.cd = B.COMBAT.beastAttackCd;
        var dmg = B.COMBAT.beastDamage * cfg.beastMult *
                  (b.elite ? B.COMBAT.eliteDamageMult : 1) *
                  (b.affix === 'berserk' && b.hp < b.maxHp * 0.3 ? 1.5 : 1);
        if (victim.iFrames > 0) dmg = 0;
        else if (victim.blocking > 0) dmg *= (1 - B.COMBAT.blockReduction);
        victim.hp = Math.max(0, victim.hp - dmg);
        victim.lastDamageAt = this.time;
        this.stats.damageTaken += dmg;
        this._floater(victim.x, victim.y, '−' + Math.round(dmg), '#ff8a7a');
        this.emit('hurt', { who: victim.id });
      }
    }
  };
  W.prototype._damageBeast = function (e, dmg, by, isAbility) {
    if (e.affix === 'ice' && !isAbility && this.players[by].kind === 'lumberjack') dmg *= 0.75;
    e.hp -= dmg; e.aggressive = true;
    this.stats.damageDealt += dmg;
    // Комбо: оба игрока попали по одному зверю в окне 1 с
    var now = this.time;
    if (e.lastHitAt !== undefined && now - e.lastHitAt <= B.COMBAT.comboWindow &&
        e.lastHitBy !== undefined && e.lastHitBy !== by && (e.comboCd || 0) <= 0) {
      e.hp -= B.COMBAT.comboBonus; e.comboCd = B.COMBAT.comboCd;
      // Отброс 2 м — только на комбо (как в ГДД §9), чтобы второй удар успел попасть
      var kdx = e.x - this.hut.x, kdy = e.y - this.hut.y;
      var kd = Math.sqrt(kdx * kdx + kdy * kdy) || 1;
      e.x += kdx / kd * B.COMBAT.knockback; e.y += kdy / kd * B.COMBAT.knockback;
      this.stats.combos++;
      this._log('КОМБО +' + B.COMBAT.comboBonus + ' урона и отброс', 'combat');
      this.emit('combo', {}); this._floater(e.x, e.y, '✦+' + B.COMBAT.comboBonus, '#ffe08a');
    }
    e.lastHitAt = now; e.lastHitBy = by;
    this._floater(e.x, e.y, '−' + Math.round(dmg), '#ffd9a0');
    if (e.hp <= 0) this._killBeast(e, by);
  };
  W.prototype._killBeast = function (e, by) {
    if (!e.alive) return;
    e.alive = false; this.stats.kills++;
    this.addCodex('beasts', e.name || B.BEAST_NAMES[e.tier || 0]);
    this._log('Зверь (' + (e.name || '?') + ')' + (e.elite ? ' · ЭЛИТА' : '') + ' повержен', 'combat');
    this.emit('kill', { elite: !!e.elite });
    // Дроп (B2.5 «падальщик» гарантирует)
    if (e.affix === 'scavenger' || this.fxRng.next() < B.COMBAT.lootChance) {
      var p = this.players[by] || this.players[0];
      p.backpack.coal = Math.min(B.SURVIVAL.backpackLogs[p.kind],
        (p.backpack.coal || 0) + B.COMBAT.lootCoal);
      this._floater(e.x, e.y, '+' + B.COMBAT.lootCoal + ' ⛁', '#ffb347');
      this._log('Дроп: +' + B.COMBAT.lootCoal + ' угля в рюкзак', 'resource');
    }
  };

  // ---- Свет как территория + мини-костри ------------------------------------
  W.prototype._lightTerritory = function (dt, I) {
    var h = this.hut;
    var lantern = (h.stationCd.lantern || 0) > 0 ? B.LIGHT.lanternBonus : 0;
    var gl = this._gestureLight ? this._gestureLight() : { add: 0, mult: 1 };   // v3.5 жесты печи
    h.lightRadius = cap((B.LIGHT.base + h.heat * B.LIGHT.perHeat + lantern + h.revealBonus * 0.1) * gl.mult + gl.add,
                        B.LIGHT.min, 16);
    var beasts = this._nearbyBeasts(30), i;
    for (i = 0; i < beasts.length; i++) {
      var b = beasts[i];
      if (near(b, h, h.lightRadius + B.LIGHT.fearRadius)) b.fear = Math.max(b.fear, B.COMBAT.fearTime);
      for (var m = 0; m < this.miniFires.length; m++) {
        var mf = this.miniFires[m];
        if (near(b, mf, B.MINI_FIRE.radius)) b.fear = Math.max(b.fear, B.COMBAT.fearTime);
      }
    }
    // Постройка мини-костра (как v2: 2 угля, удержание)
    var anyOutside = this.players.some(function (p) { return !p.inside && !p.down; });
    if (I.miniFire && anyOutside) {
      this._miniBuild = (this._miniBuild || 0) + dt;
      if (this._miniBuild >= B.MINI_FIRE.buildHold && h.coal >= B.MINI_FIRE.coal) {
        h.coal -= B.MINI_FIRE.coal;
        var p0 = this.players.find(function (p) { return !p.inside; }) || this.players[0];
        this.miniFires.push({ x: p0.x, y: p0.y, life: B.MINI_FIRE.duration,
                              max: B.MINI_FIRE.duration });
        this.stats.miniFires++;
        this._log('МИНИ-КОСТЁР: −' + B.MINI_FIRE.coal + ' угля, греет ' +
                  B.MINI_FIRE.duration + ' с', 'resource');
        this.emit('miniFire', {}); this._miniBuild = 0;
      }
    } else this._miniBuild = 0;
    for (i = this.miniFires.length - 1; i >= 0; i--) {
      var f = this.miniFires[i];
      f.life -= dt;
      for (var pi = 0; pi < 2; pi++) {
        var pl = this.players[pi];
        if (!pl.inside && !pl.down && near(pl, f, B.MINI_FIRE.radius))
          pl.warmth = Math.min(B.HUT.warmthMax, pl.warmth + B.MINI_FIRE.warm * dt);
      }
      if (f.life <= 0) this.miniFires.splice(i, 1);
    }
  };

  // ---- Цепочки событий, репутация, скидка -----------------------------------
  W.prototype._buyItem = function (item) {
    var h = this.hut;
    if (!this._nearVillage()) { this._log('Магазин только в деревушке', 'trade'); return false; }
    var price = Math.max(1, Math.round(item.price *
      (this.quests.reputation >= B.QUESTS.reputationDeals ? B.QUESTS.discount : 1)));
    if (h.sparks < price) { this._log('Не хватает Искр на «' + item.name + '» (нужно ' + price + ')', 'trade'); return false; }
    h.sparks -= price;
    this._applyEffect(item.e, 'магазин');
    this.stats.buys++; this.quests.reputation++;
    if (this.quests.reputation === B.QUESTS.reputationDeals)
      this._log('РЕПУТАЦИЯ: товары в деревушках теперь вдвое дешевле', 'quest');
    this._log('Куплено: ' + item.name + ' (−' + price + ' Искр)', 'trade');
    this.emit('buy', { id: item.id });
    return true;
  };
  W.prototype._barter = function (deal) {
    var h = this.hut, k, ok = W.prototype.__barterCheck.call(this, deal);
    if (!ok) return false;
    this.stats.barters++; this.quests.reputation++;
    if (this.quests.reputation === B.QUESTS.reputationDeals)
      this._log('РЕПУТАЦИЯ: скидка в деревушках', 'quest');
    this._log('Бартер: ' + deal.name, 'trade');
    this.emit('barter', {});
    return true;
  };
  // Сохраняем оригинальную проверку/списание бартера под новым именем
  W.prototype.__barterCheck = function (deal) {
    var h = this.hut, k;
    for (k in deal.give) {
      var need = deal.give[k];
      if (k === 'coal') { if (h.coal < need) { this._log('Не хватает угля для обмена', 'trade'); return false; } }
      else if (k === 'feed') { if (h.feed < need) { this._log('Не хватает корма для обмена', 'trade'); return false; } }
      else if ((h.materials[k] || 0) < need) { this._log('Не хватает ' + k + ' для обмена', 'trade'); return false; }
    }
    for (k in deal.give) {
      if (k === 'coal') h.coal -= deal.give[k];
      else if (k === 'feed') h.feed -= deal.give[k];
      else h.materials[k] -= deal.give[k];
    }
    this._applyEffect(deal.get, 'бартер');
    return true;
  };
  W.prototype._questChains = function () {
    // После разрешённой встречи с шансом порождаем следующую в соседнем чанке
    if (!this._lastResolvedEvent) return;
    var id = this._lastResolvedEvent; this._lastResolvedEvent = null;
    if (this.fxRng.next() >= B.QUESTS.chainChance) return;
    var next = { wagon: 'frozen_fire', frozen_fire: 'lost_dog', lost_dog: 'crow_nest',
                 crow_nest: 'poacher_trap', poacher_trap: 'shrine', shrine: 'trader',
                 trader: 'lair', lair: 'wagon' }[id];
    if (!next) return;
    var ch = this._chunkAt(this.hut.x + 8, this.hut.y + 8);
    ch.events.push({ x: ch.cx * B.CHUNK + 12, y: ch.cy * B.CHUNK + 12,
                     id: next, resolved: false, chained: true });
    this.quests.chains.push(next);
    this._log('ЦЕПОЧКА: впереди новая встреча «' + LCF3.eventById(next).name + '»', 'quest');
  };

  // ---- Оверлеи: карта / рюкзак / помощь / пауза по обоим --------------------
  W.prototype._overlays = function (I) {
    if (this._edge('openMap', I.openMap)) this.overlay = this.overlay === 'map' ? null : 'map';
    if (this._edge('openInventory', I.openInventory)) this.overlay = this.overlay === 'inventory' ? null : 'inventory';
    if (this._edge('openHelp', I.openHelp)) this.overlay = this.overlay === 'help' ? null : 'help';
    // Esc в одиночку закрывает оверлей; пауза включается в step() по обоим.
    if (this._edge('pause1', I.pause1) && this.overlay) {
      this.overlay = null; this.pending = null;
    }
  };

  // ---- Контекстная подсказка и обучение -------------------------------------
  W.prototype._contextHint = function () {
    var s = [], i;
    if (this.hut.stopped) s.push('⚠ ИЗБА ВСТАЛА · чините ВДВОЁМ [G]+[K]');
    for (i = 0; i < 2; i++) {
      var p = this.players[i];
      if (p.down) s.push('✚ ' + (i === 0 ? 'ДРОВОСЕК' : 'ИСКРА') + ' ЛЕЖИТ · держите [N] рядом');
      if (p.satiety < 25) s.push('🍞 голод · [P]/[I] съесть');
    }
    var active = null;
    for (var k in this.chunks) {
      var ch = this.chunks[k];
      for (var j = 0; j < ch.nodes.length; j++) {
        var nd = ch.nodes[j];
        if (nd.taken || nd.tier > this.hut.tier) continue;
        for (i = 0; i < 2; i++) {
          var pl = this.players[i];
          if (!pl.inside && near(pl, nd, B.PLAYERS.pickupRadius + 0.4)) {
            active = { nd: nd, p: pl }; break;
          }
        }
        if (active) break;
      }
      if (active) break;
    }
    if (active) {
      var st = this.nodeInteractState(active.nd, active.p);
      s.push('📍 ' + st.name + ' · ' + st.region + ' · ДЕРЖАТЬ ' + st.time + 'с · ' +
             Math.round(st.progress * 100) + '%' +
             (st.needBoth ? ' · 👥 ОБА' : '') + (st.needSpark ? ' · 🔥 ИСКРА' : '') +
             (st.blocked ? ' · ' + st.blocked : ''));
    }
    this.contextHint = s.join('   |   ') || (this.tutorialMsg || '');
  };
  W.prototype._tutorial = function (dt) {
    var T = B.TUTORIAL;
    if (this.tutorialStep >= T.length) return;
    if (this.time >= T[this.tutorialStep].t) {
      this.tutorialMsg = T[this.tutorialStep].msg;
      this._log('ОБУЧЕНИЕ: ' + T[this.tutorialStep].msg, 'tutorial');
      this.emit('tutorial', { key: T[this.tutorialStep].key });
      this.tutorialStep++;
    }
  };
  W.prototype._floater = function (x, y, text, color) {
    this.floaters.push({ x: x, y: y, text: text, color: color || '#fff', life: 1.2, max: 1.2 });
    if (this.floaters.length > 40) this.floaters.shift();
  };
  W.prototype._floatersStep = function (dt) {
    for (var i = this.floaters.length - 1; i >= 0; i--) {
      this.floaters[i].life -= dt;
      if (this.floaters[i].life <= 0) this.floaters.splice(i, 1);
    }
  };

  // ---- Единая точка вызова из step() ----------------------------------------
  W.prototype._gameplayStep = function (dt, I) {
    if (this.paused) return;                 // пауза по обоим останавливает симуляцию
    this._survival(dt, I);
    this._backpack(dt);
    this._harvestStep(dt, I);
    this._combat(dt, I);
    this._lightTerritory(dt, I);
    this._questChains();
    this._overlays(I);
    this._tutorial(dt);
    this._contextHint();
    this._floatersStep(dt);
  };

  // ---- Игроки: вес рюкзака, сытость, холод, мини-костри (перекрываем) -------
  W.prototype._players = function (dt, I) {
    var h = this.hut, cfg = this.seasonCfg(h.x, h.y);
    for (var i = 0; i < 2; i++) {
      var p = this.players[i], ip = I['p' + (i + 1)];
      if (this._edge('disembark' + i, ip.disembark)) {
        p.inside = !p.inside;
        this._log((i === 0 ? 'Дровосек' : 'Искра') + (p.inside ? ' зашёл(ла) в избу' : ' вышел(ла) наружу'), 'move');
      }
      if (p.inside) {
        p.x = h.x + (i === 0 ? -1 : 1); p.y = h.y;
        p.leftBehind = false;
      } else {
        var mag = Math.sqrt(ip.mx * ip.mx + ip.my * ip.my) || 1;
        var spd = B.PLAYERS.speed * this._speedMult(p);
        p.x += ip.mx / mag * spd * dt;
        p.y += ip.my / mag * spd * dt;
        var sev = this.climateAt(p.x, p.y), sc = this.seasonCfg(p.x, p.y);
        var cold = B.HUT.coldPerSecOutside * (1 + sev * 1.5) * sc.coldMult;
        // Свет избы/мини-костра рядом замедляет холод
        if (near(p, h, h.lightRadius)) cold *= 0.55;
        for (var mi = 0; mi < this.miniFires.length; mi++)
          if (near(p, this.miniFires[mi], B.MINI_FIRE.radius)) cold *= 0.4;
        p.warmth = Math.max(0, p.warmth - cold * dt);
        if (p.warmth <= 0) p.hp = Math.max(0, p.hp - B.HUT.coldHpPerSec * dt);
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

  // ---- Хук цепочки событий после выбора ------------------------------------
  var origResolve = W.prototype._resolvePending;
  W.prototype._resolvePending = function (I) {
    var had = this.pending && this.pending.type === 'event' ? this.pending.id : null;
    origResolve.call(this, I);
    if (had && this.pending === null) this._lastResolvedEvent = had;
  };

  LCF3.Gameplay3 = { installed: true };
  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
