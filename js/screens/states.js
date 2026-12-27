/* =========================================================
   Screen 5 Controller — Plan States (Loading / Error / No fit)
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.states = (function () {
  let panels;
  let btns;

  function showState(target) {
    SIR.state.set('previewState', target);
    btns.forEach((btn) => {
      const active = btn.getAttribute('data-state') === target;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.className = active
        ? 'state-btn px-md py-xs border-b-2 border-clay font-label text-label-md text-on-surface transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-clay'
        : 'state-btn px-md py-xs font-label text-label-md text-muted hover:text-on-surface transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-clay';
    });
    Object.keys(panels).forEach((key) => {
      panels[key].hidden = key !== target;
    });
  }

  function init() {
    panels = {
      loading: document.getElementById('panel-loading'),
      error: document.getElementById('panel-error'),
      'no-fit': document.getElementById('panel-no-fit'),
    };
    btns = document.querySelectorAll('#screen-states .state-btn');

    btns.forEach((btn) => {
      btn.addEventListener('click', () => showState(btn.getAttribute('data-state')));
    });

    document.getElementById('states-try-again-btn').addEventListener('click', (e) => {
      e.preventDefault();
      SIR.state.set('autoRunBuilding', true);
      SIR.router.go('building');
    });

    document.getElementById('raise-budget-btn').addEventListener('click', (e) => {
      e.preventDefault();
      SIR.state.set('budget', '36,000');
      SIR.router.go('brief');
    });

    document.getElementById('return-10l-btn').addEventListener('click', (e) => {
      e.preventDefault();
      SIR.state.set('isCutMode', false);
      SIR.router.go('plan');
    });

    showState(SIR.state.get('previewState') || 'loading');
  }

  return { init, showState };
})();
