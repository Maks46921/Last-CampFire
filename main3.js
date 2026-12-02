/* =============================================================================
 * v3/src/main3.js — ввод (клавиатура + мышь + геймпад), цикл, звук v3.1.
 * Курс меняет ЛЮБОЙ игрок в ЛЮБОЙ момент; симуляция не проверяет согласия.
 * ========================================================================== */
(function (root) {
  'use strict';
  var LCF3 = root.LCF3 || (root.LCF3 = {});

  function Main3(canvas) {
    this.canvas = canvas;
    this.world = new LCF3.World3({ seed: 20261201 });
    this.renderer = new LCF3.Renderer3(canvas);
    this.audio = LCF3.Audio3 ? new LCF3.Audio3() : null;
    this.keys = {};
    this.pressed = {};
    this.course = 0;
    this.speed = 1;
    this.last = 0;
    this.bind();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  Main3.prototype.bind = function () {
    var self = this;
    var win = (typeof window !== 'undefined') ? window : null;
    if (win) {
      win.addEventListener('keydown', function (e) {
        if (!self.keys[e.code]) self.pressed[e.code] = true;
        self.keys[e.code] = true;
        if (e.code === 'Space' || e.code.indexOf('Arrow') === 0 || e.code === 'Escape' ||
            e.code === 'Tab' || e.code === 'F1' || e.code === 'F2' || e.code === 'F3' ||
            e.code === 'F4' || e.code === 'Quote' || e.code === 'Slash') e.preventDefault();
        if (e.code === 'KeyU' && self.audio) self.audio.toggle();
        if (e.code === 'BracketLeft') self.speed = Math.max(1, self.speed - 1);
        if (e.code === 'BracketRight') self.speed = Math.min(8, self.speed + 1);
      });
      win.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
      win.addEventListener('blur', function () { self.keys = {}; self.pressed = {}; });
    }
    this.canvas.addEventListener('click', function (e) {
      var rect = self.canvas.getBoundingClientRect();
      var px = (e.clientX - rect.left) * (self.canvas.width / rect.width);
      var py = (e.clientY - rect.top) * (self.canvas.height / rect.height);
      var split = self.world.viewMode === 'split';
      var W = self.canvas.width, H = self.canvas.height;
      var extH = Math.floor(H * 0.62), ppm = 10;
      var cx = split ? W * 0.75 : W / 2, cy = split ? H / 2 : extH / 2;
      var cam = split && !self.world.players[0].inside ? self.world.players[0] :
                (split && !self.world.players[1].inside ? self.world.players[1] : self.world.hut);
      var wx = cam.x + (px - cx) / ppm, wy = cam.y + (py - cy) / ppm;
      self.course = Math.atan2(wy - self.world.hut.y, wx - self.world.hut.x);
    });
  };

  Main3.prototype.pollPad = function (I) {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
      var pads = navigator.getGamepads(); if (!pads) return;
      var pad = pads[0]; if (!pad) return;
      var ax = pad.axes || [], bt = pad.buttons || [];
      // Стик дополняет клавиатуру (раньше pollPad вызывался до клавиатуры и затирался)
      if (Math.abs(ax[0] || 0) > 0.15) I.p1.mx = ax[0];
      if (Math.abs(ax[1] || 0) > 0.15) I.p1.my = ax[1];
      if (bt[0] && bt[0].pressed) I.p1.disembark = true;
      if (bt[1] && bt[1].pressed) I.p1.collect = true;
      if (bt[2] && bt[2].pressed) I.p1.stomp = true;
      if (bt[3] && bt[3].pressed) I.p1.repair = true;
      if (Math.abs(ax[2] || 0) > 0.3) this.course += (ax[2] || 0) * 0.03;
    } catch (e) { /* геймпад необязателен */ }
  };

  Main3.prototype.buildInput = function () {
    var k = this.keys, I = LCF3.blankInput();
    if (k.KeyQ) this.course -= 0.02;
    if (k.KeyE) this.course += 0.02;
    // v3.4: изба идёт ТОЛЬКО пока держат Space (раньше шла сама)
    I.go = !!k.Space;
    I.toggleMove = false;
    I.deckAll = !!k.Backslash;
    I.openFurniture = !!k.F3;
    I.openHistory = !!k.F4;
    I.korma = !!k.Insert;
    I.logFilter = this.pressed['Period'] ? 1 : 0;
    if (this.pressed['Comma']) I.slot = ((this.world.hut.slotSel + 1) % 6) + 1;
    I.buyFragment = !!k.KeyB;
    I.returnToVillage = !!k.KeyV;
    I.openShop = !!k.KeyO;
    I.openBarter = !!k.KeyH;
    I.openCraft = !!k.KeyX;
    I.closeOverlay = !!k.Escape;
    I.toggleChronicle = !!k.Backquote;
    I.openMap = !!k.KeyM;
    I.openInventory = !!k.Tab;
    I.openHelp = !!k.F1 || !!k.Slash;
    I.pause1 = !!k.Escape;
    I.pause2 = !!k.Backspace;
    I.miniFire = !!k.Digit0 || !!k.Numpad0;
    // v3.5: жесты печи (делает тот, кто в комнате)
    I.fan = !!k.Minus || !!k.NumpadSubtract;
    I.chimney = !!k.Equal || !!k.NumpadAdd;
    I.cover = !!k.F2;

    // Цифры 1…6 — фронт нажатия: выбор в оверлее или активная станция избы.
    var digit = 0;
    for (var d = 1; d <= 8; d++) {
      if (this.pressed['Digit' + d] || this.pressed['Numpad' + d]) digit = d;
    }
    if (digit) {
      if (this.world.pending || this.world.overlay === 'furniture') I.choice = digit;
      else if (digit <= 6) I.station = digit;
    }
    this.pressed = {};

    // P1 — Дровосек
    I.p1.mx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    I.p1.my = (k.KeyS ? 1 : 0) - (k.KeyW ? 1 : 0);
    I.p1.disembark = !!k.KeyF; I.p1.collect = !!k.KeyN;
    I.p1.repair = !!k.KeyG; I.p1.stomp = !!k.KeyR;
    I.p1.craft = !!k.KeyC; I.p1.ping = !!k.KeyT;
    I.p1.attack = !!k.ShiftLeft; I.p1.block = !!k.KeyZ;
    I.p1.eat = !!k.KeyP; I.p1.ability = !!k.Digit7 || !!k.Numpad7;
    I.p1.sneak = !!k.CapsLock;   // v3.5 стелс

    // P2 — Искра
    I.p2.mx = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0);
    I.p2.my = (k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0);
    I.p2.disembark = !!k.KeyJ; I.p2.collect = !!k.Quote;
    I.p2.repair = !!k.KeyK; I.p2.stomp = !!k.KeyL;
    I.p2.craft = !!k.Semicolon; I.p2.ping = !!k.KeyY;
    I.p2.attack = !!k.ShiftRight; I.p2.dodge = !!k.Digit9 || !!k.Numpad9;
    I.p2.eat = !!k.KeyI; I.p2.ability = !!k.Digit8 || !!k.Numpad8;
    I.p2.sneak = !!k.End;        // v3.5 стелс

    this.pollPad(I);
    I.course = this.course;
    return I;
  };

  Main3.prototype.loop = function (now) {
    var dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0;
    this.last = now;
    for (var i = 0; i < this.speed; i++) this.world.step(dt, this.buildInput());
    if (this.audio) { this.audio.drain(this.world); this.audio.ambientTick(this.world); }
    this.renderer.draw(this.world);
    requestAnimationFrame(this.loop);
  };

  LCF3.Main3 = Main3;
  LCF3.start = function () {
    var canvas = (typeof document !== 'undefined') ? document.getElementById('game3') : null;
    if (!canvas) throw new Error('Нет canvas #game3');
    var main = new Main3(canvas);
    LCF3.main = main;   // удобная точка для отладки/браузерных проверок
    return main;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
