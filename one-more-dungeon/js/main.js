/* ONE MORE DUNGEON — bootstrap & main loop */
(function () {
  'use strict';
  window.OMD = window.OMD || {};
  var OMD = window.OMD;

  var state = OMD.save.loadState();
  var didReset = OMD.save.checkResets(state);

  OMD.game = {
    state: state,
    save: function () { OMD.save.saveState(OMD.game.state, true); },
    refresh: function () { OMD.ui.refreshAll(); }
  };
  OMD.onSaved = function () { OMD.ui.flashSaved(); };

  function applySettings() {
    var st = OMD.game.state;
    OMD.audio.setSfx(st.settings.sfx !== false);
    OMD.audio.setMusic(st.settings.music !== false);
    if (!st.settings.music) OMD.audio.stopMusic();
  }

  function boot() {
    OMD.ui.init();
    OMD.battle.init();
    applySettings();
    OMD.ui.refreshAll();
    if (OMD.i18n) OMD.i18n.init(state);
    if (OMD.ui.syncLangButtons) OMD.ui.syncLangButtons();
    if (didReset) OMD.save.saveState(state, true);
    if (!state.tutorialDone) OMD.ui.showTutorial();

    var last = performance.now();
    function loop(now) {
      var dt = Math.min(0.06, Math.max(0, (now - last) / 1000));
      last = now;
      try {
        if (OMD.battle.isActive()) {
          OMD.battle.update(dt);
          OMD.battle.render();
          OMD.battle.syncHud();
        } else {
          OMD.ui.tick(now);
        }
      } catch (e) {
        if (!OMD._loopErr) { OMD._loopErr = e; console.error('loop error', e); }
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
