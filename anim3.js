/* =============================================================================
 * v3/src/anim3.js — детерминированная анимация избы (без DOM и без ГПСЧ).
 * Одинаково работает в браузере и в Node-оракуле: позы зависят только от
 * игрового времени, состояния избы и сезона.
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});
  var u = LCF3.u;

  var Anim3 = {
    frame: function (world) {
      var t = world.time, h = world.hut;
      var cfg = world.seasonCfg ? world.seasonCfg(h.x, h.y) : { dark: false };
      var moving = !!h.moving && !h.stopped;
      // Походка курьих ножек: фаза растёт только когда изба идёт.
      var gait = moving ? t * 2.4 : 0;
      var legL = Math.sin(gait), legR = Math.sin(gait + Math.PI);
      // Пламя печи «дышит» по Жару и времени.
      var heatK = u.clamp(h.heat / (h.heatMax || 1), 0, 1);
      var flame = (0.55 + 0.45 * Math.sin(t * 5.2)) * (0.35 + 0.65 * heatK);
      // Покачивание избы на шагах.
      var sway = moving ? Math.sin(gait) * 1.6 : Math.sin(t * 0.8) * 0.4;
      // Снег: сильнее в метель/длинную ночь.
      var snow = (cfg.name === 'Метель' ? 3 : 1) * (cfg.dark ? 1.5 : 1);
      // Пепел/искры при «встала».
      var sputter = h.stopped ? (0.5 + 0.5 * Math.sin(t * 11)) : 0;
      // Состояния моделей из v2/src/anim.js (детерминированно по состоянию симуляции)
      var states = [];
      for (var pi = 0; pi < 2; pi++) {
        var p = world.players[pi], st = 'idle';
        if (p.down) st = (p.reviveHold || 0) > 0 ? 'revive' : 'down';
        else if ((p.iFrames || 0) > 0) st = 'dodge';
        else if ((p.blocking || 0) > 0) st = 'block';
        else if ((p.attackCd || 0) > 0.25) st = 'attack';
        else if ((p.abilityCd || 0) > 0) st = 'ability';
        else if (p.inside) st = 'idle';
        else if (moving) st = 'harvest';
        else st = 'walk';
        states.push({ state: st, bob: moving ? Math.abs(Math.sin(gait)) * 0.06 : 0,
                      swing: st === 'attack' ? Math.sin(t * 9) : 0,
                      hurt: (world.time - (p.lastDamageAt || -99)) < 0.22 ? 1 : 0 });
      }
      return {
        playerStates: states,
        gait: gait, legL: legL, legR: legR, flame: u.clamp(flame, 0, 1.2),
        sway: sway, snow: snow, dark: !!cfg.dark, sputter: sputter,
        stomp: h.stompCd > 0 ? u.clamp(1 - h.stompCd / 25, 0, 1) : 0,
        // Позы для слоёных спрайтов art3.js (детерминированные).
        blink: Math.max(0, Math.sin(t * 0.9) - 0.93) / 0.07,
        breath: 1 + Math.sin(t * 1.6) * 0.02,
        bob: moving ? Math.abs(Math.sin(gait)) * 0.06 : Math.sin(t * 1.2) * 0.01
      };
    }
  };

  LCF3.Anim3 = Anim3;
  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
