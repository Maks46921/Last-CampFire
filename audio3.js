/* =============================================================================
 * v3/src/audio3.js — процедурный WebAudio без аудиофайлов.
 * Если AudioContext недоступен (Node / оракул), становится беззвучным счётчиком:
 * симуляция и тесты от этого не зависят.
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});

  var TONES = {
    collect:   [440, 0.08, 'sine', 0.10],
    fragment:  [660, 0.12, 'triangle', 0.10],
    stomp:     [110, 0.22, 'sawtooth', 0.16],
    breakdown: [150, 0.35, 'square', 0.12],
    repair:    [330, 0.18, 'sine', 0.10],
    craft:     [520, 0.20, 'triangle', 0.12],
    buy:       [780, 0.10, 'sine', 0.09],
    barter:    [600, 0.12, 'triangle', 0.09],
    event:     [390, 0.22, 'sine', 0.10],
    eventChoice: [470, 0.14, 'sine', 0.10],
    season:    [260, 0.45, 'sine', 0.08],
    discovery: [880, 0.30, 'triangle', 0.11],
    rollback:  [200, 0.30, 'sine', 0.12],
    ping:      [990, 0.06, 'sine', 0.07],
    station:   [350, 0.12, 'triangle', 0.09],
    lore:      [700, 0.25, 'sine', 0.07],
    // v3.5: механики из v2
    fan:       [300, 0.20, 'triangle', 0.10],
    chimney:   [520, 0.18, 'sawtooth', 0.09],
    cover:     [180, 0.20, 'sine', 0.07],
    crossDash: [880, 0.35, 'square', 0.12]
  };

  function Audio3() {
    this.ctx = null;
    this.played = [];
    this.enabled = true;
    try {
      var AC = (typeof root.AudioContext !== 'undefined') ? root.AudioContext :
               (typeof root.webkitAudioContext !== 'undefined') ? root.webkitAudioContext : null;
      if (AC) this.ctx = new AC();
    } catch (e) { this.ctx = null; }
  }

  Audio3.prototype.play = function (kind) {
    if (!this.enabled) return;
    this.played.push(kind);
    if (this.played.length > 200) this.played.shift();
    var tone = TONES[kind];
    if (!this.ctx || !tone) return;
    try {
      var c = this.ctx, now = c.currentTime || 0;
      var osc = c.createOscillator(), gain = c.createGain();
      osc.type = tone[2];
      osc.frequency.setValueAtTime(tone[0], now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, tone[0] * 0.7), now + tone[1]);
      gain.gain.setValueAtTime(tone[3], now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone[1]);
      osc.connect(gain); gain.connect(c.destination);
      osc.start(now); osc.stop(now + tone[1] + 0.02);
    } catch (e) { /* без звука, но без исключения */ }
  };

  // v3.4: звуковые слои погоды/времени суток (из v2 §13). Слои детерминированы
  // и не требуют реального AudioContext — в оракуле проверяется состав слоёв.
  Audio3.prototype.setMood = function (seasonName, isNight, danger, blizzard) {
    var layers = [];
    if (blizzard || seasonName === 'Метель') layers.push('wind');
    if (isNight) layers.push('night');
    if (seasonName === 'Длинная ночь') layers.push('longnight');
    if (danger) layers.push('danger');
    if (seasonName === 'Оттепель' && !isNight) layers.push('thaw');
    if (!layers.length) layers.push('calm');
    this.ambient = layers;
    this.moodKey = layers.join('+');
    return layers;
  };
  Audio3.prototype.ambientTick = function (world) {
    var s = world.snapshot();
    var danger = world._nearbyBeasts ? world._nearbyBeasts(12).some(function (b) { return b.aggressive; }) : false;
    var layers = this.setMood(s.seasonName, !!(s.env && s.env.isNight), danger, false);
    this.played.push('ambient:' + this.moodKey);
    if (this.played.length > 200) this.played.shift();
    return layers;
  };
  Audio3.prototype.toggle = function () { this.enabled = !this.enabled; return this.enabled; };
  Audio3.prototype.drain = function (world) {
    var evs = world.drainEvents ? world.drainEvents() : [];
    for (var i = 0; i < evs.length; i++) this.play(evs[i].kind);
    return evs.length;
  };

  LCF3.Audio3 = Audio3;
  if (typeof module !== 'undefined' && module.exports) module.exports = LCF3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
