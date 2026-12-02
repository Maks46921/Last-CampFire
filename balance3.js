/* =============================================================================
 * v3/src/balance3.js — единственный источник чисел прототипа ИЗБУШКА v3.1.
 * Чистый JS без DOM и внешних зависимостей; работает и в браузере, и в Node (vm).
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});

  var u = {
    clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    dist: function (a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); },
    round1: function (v) { return Math.round(v * 10) / 10; },
    fmt: function (s) {
      s = Math.max(0, Math.ceil(s));
      var m = Math.floor(s / 60), r = s % 60;
      return m + ':' + (r < 10 ? '0' : '') + r;
    }
  };

  // Детерминированный ГПСЧ (xorshift32) — тот же подход, что в balance.js v2.
  function RNG(seed) { this.s = (seed >>> 0) || 0x9e3779b9; }
  RNG.prototype.next = function () {
    var x = this.s;
    x ^= x << 13; x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5; x >>>= 0;
    this.s = x >>> 0;
    return this.s / 4294967296;
  };
  RNG.prototype.range = function (a, b) { return a + (b - a) * this.next(); };
  RNG.prototype.int = function (a, b) { return Math.floor(this.range(a, b + 1)); };
  RNG.prototype.pick = function (arr) { return arr[Math.floor(this.next() * arr.length)]; };

  // Сид чанка: детерминированная генерация бесконечной карты.
  function hashChunk(seed, cx, cy) {
    var h = (seed >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (cx | 0), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (cy | 0), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16; h >>>= 0;
    return h >>> 0;
  }
  function chunkRng(seed, cx, cy) { return new RNG(hashChunk(seed, cx, cy)); }

  // ---- Редкие находки для крафта постоянных кормов -------------------------
  var MATERIALS = [
    { id: 'resin', name: 'Смола', icon: '✿' },
    { id: 'grain', name: 'Зерно', icon: '✦' },
    { id: 'ember', name: 'Живой уголь', icon: '◆' },
    { id: 'fur', name: 'Шкура', icon: '▤' }
  ];

  // ---- Постоянные корма (крафт на верстаке), tier = порог открытия ----------
  var RECIPES = [
    { id: 'warm_lining', name: 'Тёплая подкладка', tier: 0,
      cost: { resin: 2, coal: 6 }, desc: 'Печь тратит −10% угля', e: { burnMult: 0.90 } },
    { id: 'iron_legs', name: 'Железные ножки', tier: 0,
      cost: { fur: 2, coal: 8 }, desc: '+30 HP ножек, −1 урона зверей', e: { legsHpMax: 30, legArmor: 1 } },
    { id: 'long_feed', name: 'Длинный корм', tier: 1,
      cost: { grain: 2, coal: 5 }, desc: 'КД лягания −20%', e: { stompCdMult: 0.80 } },
    { id: 'bright_stove', name: 'Яркая печь', tier: 1,
      cost: { ember: 2, coal: 6 }, desc: '+8 м к открытию карты', e: { revealBonus: 8 } },
    { id: 'coal_bin', name: 'Угольный ларь', tier: 2,
      cost: { fur: 1, resin: 1, coal: 10 }, desc: '+30 к запасу угля', e: { coalMax: 30 } },
    { id: 'bellows', name: 'Мехи', tier: 2,
      cost: { resin: 1, grain: 1, coal: 4 }, desc: 'Починка на 30% быстрее', e: { repairMult: 0.70 } }
  ];

  // ---- Ассортимент деревушки (только Искры) --------------------------------
  var SHOP = [
    { id: 'coal', name: 'Уголь +20', price: 3, e: { coal: 20 } },
    { id: 'feed', name: 'Корм для ножек +2', price: 4, e: { feed: 2 } },
    { id: 'fragment', name: 'Фрагмент исследования', price: 5, e: { fragment: 1 } },
    { id: 'material', name: 'Редкий материал', price: 4, e: { material: 1 } },
    { id: 'recipe', name: 'Разовый рецепт', price: 6, e: { recipe: 1 } },
    { id: 'radio', name: 'Радиочастица', price: 3, e: { radio: 1 } }
  ];

  // ---- Бартер у странствующих торговцев (без Искр) -------------------------
  var BARTER = [
    { give: { coal: 6 }, get: { feed: 1 }, name: '6 угля → 1 корм для ножек' },
    { give: { grain: 1 }, get: { resin: 1 }, name: '1 зерно → 1 смола' },
    { give: { coal: 8 }, get: { material: 1 }, name: '8 угля → редкий материал' },
    { give: { feed: 1 }, get: { coal: 10 }, name: '1 корм → 10 угля' }
  ];

  // ---- 8 интерактивных встреч (POI чанков) --------------------------------
  var EVENTS = [
    { id: 'wagon', name: 'Застрявший обоз', icon: '▤', options: [
      { label: 'Вытянуть вдвоём (+12 угля)', e: { coal: 12 } },
      { label: 'Забрать припасы (+2 корма, материал)', e: { feed: 2, material: 1 } },
      { label: 'Оставить, пометить пингом', e: { log: 1 } } ] },
    { id: 'frozen_fire', name: 'Замёрзший костёр', icon: '✳', options: [
      { label: 'Разжечь (+25 Жара, −5 угля)', e: { heat: 25, coal: -5 } },
      { label: 'Собрать головешки (+8 угля)', e: { coal: 8 } },
      { label: 'Пройти мимо', e: {} } ] },
    { id: 'lost_dog', name: 'Заблудившийся пёс', icon: '✦', options: [
      { label: 'Прикормить (+1 радиочастица)', e: { radio: 1 } },
      { label: 'Прогнать (+1 материал, зверь озлился)', e: { material: 1, spawnBeast: 1 } },
      { label: 'Не трогать', e: {} } ] },
    { id: 'crow_nest', name: 'Воронье гнездо', icon: '◆', options: [
      { label: 'Сбить (+2 Искры, +1 ворона)', e: { sparks: 2, spawnBeast: 1 } },
      { label: 'Обойти тихо (+фрагмент карты)', e: { fragment: 1 } } ] },
    { id: 'poacher_trap', name: 'Капкан браконьера', icon: '⊗', options: [
      { label: 'Искра снимает (+1 материал)', e: { material: 1 } },
      { label: 'Дровосек лезет (+6 угля, −8 HP ножек)', e: { coal: 6, legsDamage: 8 } } ] },
    { id: 'shrine', name: 'Святилище', icon: '✧', options: [
      { label: 'Помолиться (+20 Жара)', e: { heat: 20 } },
      { label: 'Оставить дар (+1 Искра, −4 угля)', e: { sparks: 1, coal: -4 } } ] },
    { id: 'trader', name: 'Странствующий торговец', icon: '☼', options: [
      { label: 'Обменять (открыть бартер)', e: { barter: 1 } },
      { label: 'Купить фрагмент (−5 Искр)', e: { sparks: -5, fragment: 1 } } ] },
    { id: 'lair', name: 'Волчье логово', icon: '✖', options: [
      { label: 'Обойти (+фрагмент карты)', e: { fragment: 1 } },
      { label: 'Разорить (+10 угля, 2 зверя)', e: { coal: 10, spawnBeast: 2 } } ] }
  ];

  // ---- Активные станции внутри избы ----------------------------------------
  var STATIONS = [
    { id: 'stove', name: 'Печь', cd: 20, cost: { coal: 3 }, desc: '+25 Жара' },
    { id: 'bench', name: 'Верстак', cd: 0, desc: 'Открыть крафт постоянных кормов' },
    { id: 'shutter', name: 'Заслонка', cd: 25, desc: '−50% урона ножкам на 10 с' },
    { id: 'lantern', name: 'Фонарь-окно', cd: 30, desc: 'Открыть карту вокруг избы' },
    { id: 'chest', name: 'Сундук', cd: 15, desc: '+1 редкий материал из запасов' },
    { id: 'bed', name: 'Лавка', cd: 20, desc: 'Вылечить обоих +30 HP/тепла' }
  ];

  // ---- Сезоны: теперь с механикой ------------------------------------------
  var SEASONS = [
    { id: 'thaw', name: 'Оттепель', burnMult: 1.00, coldMult: 1.00, beastMult: 1.00,
      harvestMult: 1.00, dark: false },
    { id: 'powder', name: 'Пороша', burnMult: 1.10, coldMult: 1.10, beastMult: 1.00,
      harvestMult: 1.10, dark: false },
    { id: 'blizzard', name: 'Метель', burnMult: 1.30, coldMult: 1.50, beastMult: 1.25,
      harvestMult: 0.90, dark: false },
    { id: 'longnight', name: 'Длинная ночь', burnMult: 1.20, coldMult: 1.30, beastMult: 1.50,
      harvestMult: 0.80, dark: true }
  ];

  // ---- Открытия как контент (по вёрстам) -----------------------------------
  var DISCOVERY = [
    { dist: 0, tier: 0, name: 'Бор', desc: 'Волки, уголь и смола' },
    { dist: 150, tier: 1, name: 'Гарь', desc: 'Кострища и корм для ножек' },
    { dist: 400, tier: 2, name: 'Болото', desc: 'Духи и живой уголь' },
    { dist: 900, tier: 3, name: 'Глушь', desc: 'Лоси и редкая шкура' }
  ];

  var LORE = [
    '…здесь раньше был маяк, а не печь…',
    '…ножки помнят дорогу лучше нас…',
    '…если корм кончился, не лягайся, просто иди…',
    '…деревушки ставят там, где стужа отдыхает…',
    '… fragment: брат-лесник всё ещё ждёт сигнал…',
    '…летопись пишет изба, а не мы…'
  ];

  var B3 = {
    VERSION: '3.5-v2-port',
    TITLE: 'ИЗБУШКА',

    // ---- Бесконечная карта ----
    CHUNK: 24, GEN_RADIUS: 2, GEN_AHEAD: 2,
    FOG_START: 20, FRAGMENT_RADIUS: 18, FRAGMENT_COST: 5,

    // ---- Изба ----
    HUT: {
      speed: 2.2, coalMax: 100, coalStart: 40,
      burnPerSec: 0.35, stepCostPerSec: 0.25,
      heatMax: 100, heatStart: 100, heatDecayStarving: 2.0,
      legsHpMax: 120, legsHpStart: 120,
      repairHold: 2.0, repairCoal: 4, repairHeat: 60,
      rollbackAfter: 45, cargoLoss: 0.30,
      stompCd: 25, stompDamage: 40, stompRadius: 4, stompKnockback: 2, stompFeed: 1,
      coldPerSecOutside: 2.0, warmthMax: 100, hpMax: 100, coldHpPerSec: 1.0,
      tether: 26, feedStart: 2
    },
    PLAYERS: { speed: 3.4, pickupRadius: 1.8, villageRadius: 3.0, traderRadius: 4.0 },

    WORLD: {
      dayLength: 120, seasonDays: 1,
      nodeCoal: 3, coalNodeBonus: 8, coalNodeFeed: 2, villageSparks: 2,
      materialChance: 0.35, radioChance: 0.10, eventChance: 0.25,
      traderChance: 0.10, traderWander: 6
    },

    CLIMATE: { trendPer100m: 0.15, harshBonus: 0.30, manyBonus: 0.45,
               patchJitter: 0.08, permanentSeasonChance: 0.10 },
    BEASTS: { hp: 20, stationarySense: 5, roamWander: 0.12,
              attackCd: 2.0, legsDamage: 6, attackRange: 2.6, aggroRange: 8 },

    MATERIALS: MATERIALS, RECIPES: RECIPES, SHOP: SHOP, BARTER: BARTER,
    EVENTS: EVENTS, STATIONS: STATIONS, SEASONS: SEASONS,
    DISCOVERY: DISCOVERY, LORE: LORE,
    BEAST_NAMES: ['Волк', 'Дух', 'Лось', 'Ворона'],
    NODE_KINDS: ['normal', 'coal'], BEAST_KINDS: ['stationary', 'roaming'],

    // ---- v3.3: геймплей, перенесённый из v2 ---------------------------------
    SURVIVAL: {
      satietyMax: 100, satietyDrain: 0.28, foodRestore: 40, foodWarmth: 10,
      hungerHpDrain: 1.0, hpRegenInside: 4, warmthRegenInside: 8,
      reviveHold: 3, reviveHp: 30, eatCd: 1.0,
      backpackLogs: { lumberjack: 5, spark: 2 },
      backpackFood: { lumberjack: 2, spark: 4 },
      backpackMats: 6, freeLogs: 2, weightPenaltyPerLog: 0.06,
      depositRadius: 3.5, foodStart: 6, foodMax: 40
    },
    COMBAT: {
      cone: Math.PI / 2, reach: 2.4,
      damage: { lumberjack: 25, spark: 12 }, swing: { lumberjack: 0.9, spark: 0.55 },
      burnDps: 3, burnDuration: 3,
      comboWindow: 1.0, comboBonus: 15, comboCd: 2, knockback: 2,
      blockTime: 1.5, blockCd: 6, blockReduction: 0.70,
      dodgeDist: 2.5, dodgeIFrames: 0.35, dodgeCd: 5,
      abilityCdClear: 25, abilityCdFlash: 30,
      clearDamage: 40, clearRadius: 3,
      flashWarmth: 30, flashRadius: 5, flashFear: 3,
      beastDamage: 8, beastAttackCd: 2, fearTime: 3,
      eliteChance: 0.15, eliteHpMult: 1.5, eliteDamageMult: 1.3,
      lootChance: 0.35, lootCoal: 2, lootFood: 1
    },
    HARVEST: {
      hold: 2.5, syncCountdown: 3, syncWindow: 0.4, bothMult: 1.5,
      modChance: 0.45, maxMods: 2,
      modTime: { snow: 1.8, ice: 1.4, collapse: 1.3, tracks: 1.0, rich: 1.0 },
      modLoot: { snow: 1, ice: 1, collapse: 1.3, tracks: 1, rich: 1.5 },
      syncNodeChance: 0.18, sparkNodeChance: 0.15,
      tickEvery: 0.5
    },
    MINI_FIRE: { coal: 2, buildHold: 2, duration: 40, radius: 3, warm: 10 },
    LIGHT: { base: 6, perHeat: 0.06, min: 3, fearRadius: 6, lanternBonus: 4 },
    QUESTS: { wandererFood: 2, reputationDeals: 3, discount: 0.5,
              dogFeed: 1, chainChance: 0.25 },
    TUTORIAL: [
      { t: 2, msg: 'ДЕРЖИТЕ [N] у узла — соберите уголь. Карта открывается ногами или фрагментами.', key: 'N' },
      { t: 12, msg: 'Сытость падает. [P] съесть еду; еда и уголь сначала идут в рюкзак.', key: 'P' },
      { t: 24, msg: 'Звери у ножек: [Shift] удар, [Z] блок, [7] Расчистка, [8] Вспышка.', key: 'Shift' },
      { t: 38, msg: '[0] разведите мини-костёр в поле — он греет и отпугивает зверей.', key: '0' },
      { t: 55, msg: '[M] карта · [Tab] рюкзак · [F1] помощь · [Esc]+[Backspace] пауза.', key: 'M' },
      { t: 75, msg: 'Изба «встала» — чините ВДВОЁМ [G]+[K]. Поломка даёт разовый рецепт.', key: 'G' }
    ],

    // ---- v3.4: осознанное движение и прогулка по избе ------------------------
    MOVE: {
      speed: 2.2, maxLeg: 40, restSeconds: 2, minCoal: 2,
      deckRadius: 2.4, roomHalfW: 5.2, roomHalfH: 2.1,
      coldDayMult: 1, coldNightMult: 1.35,
      reasonWait: 'ЖДЁМ ИГРОКОВ', reasonCoal: 'НЕТ УГЛЯ',
      reasonRest: 'ПРИВАЛ', reasonGo: 'В ПУТИ'
    },

    // ---- v3.4: закрываем §11 и оставшиеся пробелы концепции -------------------
    CALIBRATION: {
      // Документированные ориентиры (проверяются разделом 32 оракула).
      satietySeconds: 360, burnPerSec: 0.35, stepPerSec: 0.25,
      stompCd: 25, stompDamage: 40, legsHp: 120, fragmentRadius: 18,
      dayLength: 120, seasonCount: 4, chapterVersts: 25,
      note: 'Числа согласованы с v2 §17: сытость 100 за 360 с, сутки 120 с, год 4 сезона = 480 с.'
    },
    DAYNIGHT: {
      cycle: 120, nightFrom: 0.62,
      coldNightMult: 1.35, beastNightMult: 1.25, lightNightMult: 0.72,
      darkAlpha: 0.28, revealNightMult: 0.85
    },
    CHAPTERS: [
      { name: 'Боровая тропа', hint: 'Соберите уголь и разведите костёр', goal: 'harvest', n: 3,
        mod: { coal: 1.1, beasts: 1.0 }, reward: { sparks: 3, fragment: 1 } },
      { name: 'Метельный перегон', hint: 'Переживите стужу и отбейте зверей', goal: 'kill', n: 3,
        mod: { coal: 0.9, beasts: 1.3 }, reward: { sparks: 4, korma: 1 } },
      { name: 'Гаревые кострища', hint: 'Добудьте корм для ножек', goal: 'harvest', n: 4,
        mod: { coal: 1.2, beasts: 1.1 }, reward: { sparks: 5, recipe: 1 } },
      { name: 'Тихая заводь', hint: 'Встретьте путника и торговца', goal: 'event', n: 3,
        mod: { coal: 1.0, beasts: 0.8 }, reward: { sparks: 4, fragment: 1 } },
      { name: 'Длинная ночь', hint: 'Не дайте избе встать', goal: 'chapter', n: 1,
        mod: { coal: 0.85, beasts: 1.4 }, reward: { sparks: 6, korma: 1 } }
    ],
    FURNITURE: [
      { id: 'stove', name: 'Печь', desc: '+Жар по кнопке [1]', cost: { coal: 3 }, station: true },
      { id: 'bench', name: 'Верстак', desc: 'Крафт постоянных кормов [2]', cost: { coal: 3, resin: 1 }, station: true },
      { id: 'shutter', name: 'Заслонка', desc: '−50% урона ножкам [3]', cost: { coal: 2, fur: 1 }, station: true },
      { id: 'lantern', name: 'Фонарь-окно', desc: 'Открыть карту [4]', cost: { coal: 2, ember: 1 }, station: true },
      { id: 'chest', name: 'Сундук', desc: '+1 материал [5]', cost: { coal: 2, resin: 1 }, station: true },
      { id: 'bed', name: 'Лавка', desc: 'Лечит обоих [6]', cost: { coal: 2, grain: 1 }, station: true },
      { id: 'samovar', name: 'Самовар', desc: '+2 тепла/с внутри', cost: { coal: 4, ember: 1 }, e: { warmthRegen: 2 } },
      { id: 'shelf', name: 'Полка', desc: '+10 к запасу еды', cost: { coal: 3, resin: 1 }, e: { foodMax: 10 } },
      { id: 'closet', name: 'Чулан', desc: '+15 к запасу угля', cost: { coal: 4, fur: 1 }, e: { coalMax: 15 } },
      { id: 'icon', name: 'Оберег', desc: '+3 м к свету избы', cost: { coal: 3, grain: 1 }, e: { lightBonus: 3 } },
      { id: 'rug', name: 'Половик', desc: '−15% холода снаружи рядом', cost: { coal: 2, fur: 1 }, e: { coldMult: 0.85 } },
      { id: 'bell', name: 'Колокольчик', desc: '+2 м к страху зверей', cost: { coal: 2, ember: 1 }, e: { fearBonus: 2 } }
    ],
    ROLE_INFO: {
      spark: { title: '🔦 ИСКРА · разведка', keys: ['node', 'beast', 'fragment', 'radio', 'trader'] },
      lumberjack: { title: '🪓 ДРОВОСЕК · изба и бой', keys: ['hp', 'heat', 'legs', 'station', 'elite'] }
    },
    HUT_VOICE: {
      sing: '…печь поёт, ножки сами просятся в дорогу…',
      content: '…тепло держится, идём дальше…',
      ask: '…подбрось угольку, а то остыну…',
      groan: '…ножки грызут, почините меня…',
      silent: '…изба молчит и смотрит в окно…'
    },
    TEMP_KORMA: [
      { id: 'ash', name: 'Горячая зола', desc: '−20% расхода угля 60 с', dur: 60, e: { burnMult: 0.8 } },
      { id: 'iron', name: 'Крепкие ножки', desc: '−50% урона ножкам 60 с', dur: 60, e: { legArmor: 4 } },
      { id: 'eye', name: 'Ясный глаз', desc: '+4 м света 60 с', dur: 60, e: { lightBonus: 4 } },
      { id: 'warm', name: 'Тёплый корм', desc: '−25% холода снаружи 60 с', dur: 60, e: { coldMult: 0.75 } },
      { id: 'axe', name: 'Острый топор', desc: '+30% урона 60 с', dur: 60, e: { dmgMult: 1.3 } }
    ],
    ACHIEVEMENTS: [
      { id: 'first_coal', name: 'Первый уголь', cond: 'harvests>=1' },
      { id: 'first_kill', name: 'Первая победа', cond: 'kills>=1' },
      { id: 'combo', name: 'Сыгранность', cond: 'combos>=1' },
      { id: 'revive', name: 'Не бросаем своих', cond: 'revives>=1' },
      { id: 'chapter', name: 'Новая глава', cond: 'chapters>=1' },
      { id: 'furniture', name: 'Хозяйство', cond: 'furnitureMoves>=1' },
      { id: 'korma', name: 'Знахарь', cond: 'kormaUsed>=1' },
      { id: 'mini', name: 'Свой огонёк', cond: 'miniFires>=1' },
      { id: 'expedition', name: 'Дальний поход', cond: 'expeditions>=2' },
      { id: 'discover', name: 'До Глуши', cond: 'tier>=3' },
      { id: 'reputation', name: 'Свой человек', cond: 'reputation>=3' },
      { id: 'radio', name: 'Голоса в эфире', cond: 'radio>=3' }
    ],
    LOG_FILTERS: ['все', 'ресурсы', 'бой', 'события', 'ремесло', 'изба', 'обучение'],
    SHOP_RESTOCK: { seconds: 90, qty: 3 },
    EXPEDITION: { minVersts: 8, maxEntries: 12 },

    // ---- v3.5: работающие механики v2, совместимые с идеей v3 -------------------
    V2PORT: {
      // A4 v2 «стелс»: красться медленно, стоячие звери чуют только вплотную
      sneak: { speedMult: 0.45, senseRadius: 1.5 },
      // B2.2 v2 «жесты костра» → жесты печи (оператор внутри избы)
      fan:     { coal: 2, heat: 15, light: 4, burnMult: 1.5, dur: 12, cd: 20 },
      chimney: { heatCost: 15, minHeat: 20, radius: 5, damage: 8, cd: 20 },
      cover:   { burnMult: 0.5, lightMult: 0.5 },
      // B3.4 v2 «перекрёстный рывок»: обе способности в окне 0.5 с
      cross: { window: 0.5, pairDist: 8, radius: 6, damage: 60, fear: 5, cd: 40 },
      // B5.1 v2 «стрелки-маркеры за краем экрана»
      markers: { margin: 1 }
    }
  };

  function blankInput() {
    function player() {
      return { mx: 0, my: 0, disembark: false, collect: false,
               repair: false, stomp: false, craft: false, ping: false,
               // --- v3.3: бой, выживание, явный сбор ---
               attack: false, block: false, dodge: false, ability: false,
               eat: false, revive: false,
               // --- v3.5 ---
               sneak: false };
    }
    return {
      p1: player(), p2: player(),
      course: null, toggleMove: false,
      buyFragment: false, returnToVillage: false,
      // --- v3.1 ---
      openShop: false, openBarter: false, openCraft: false,
      closeOverlay: false, toggleChronicle: false,
      choice: 0, station: 0,
      // --- v3.3 ---
      openMap: false, openInventory: false, openHelp: false,
      pause1: false, pause2: false, miniFire: false,
      // --- v3.4 ---
      openFurniture: false, openHistory: false, logFilter: 0,
      slot: 0, korma: 0, voice: false,
      go: false, deckAll: false,
      // --- v3.5: жесты печи ---
      fan: false, chimney: false, cover: false
    };
  }

  LCF3.B = B3;
  LCF3.u = u;
  LCF3.RNG = RNG;
  LCF3.hashChunk = hashChunk;
  LCF3.chunkRng = chunkRng;
  LCF3.blankInput = blankInput;
  LCF3.eventById = function (id) {
    for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i].id === id) return EVENTS[i];
    return null;
  };
  LCF3.recipeById = function (id) {
    for (var i = 0; i < RECIPES.length; i++) if (RECIPES[i].id === id) return RECIPES[i];
    return null;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
