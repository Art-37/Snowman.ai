/* =========================================================
   Screen 1 Controller — Brief Desktop
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.brief = (function () {
  let budgetInput;
  let briefTextarea;

  function parseAmount(str) {
    const digits = String(str).replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : null;
  }

  function updatePresetHighlight(valStr) {
    document.querySelectorAll('#screen-brief .preset-btn').forEach((btn) => {
      const active = btn.getAttribute('data-preset') === valStr;
      btn.className = active
        ? 'preset-btn px-md py-xs rounded-full border border-secondary bg-secondary text-on-secondary font-mono text-mono-sm transition-colors duration-state-change'
        : 'preset-btn px-md py-xs rounded-full border border-divider font-mono text-mono-sm text-sage hover:border-sage transition-colors duration-state-change';
    });
  }

  function setBudget(val) {
    budgetInput.value = val;
    SIR.state.set('budget', val);
    updatePresetHighlight(val);
  }

  function init() {
    budgetInput = document.getElementById('budget-input');
    briefTextarea = document.getElementById('brief-textarea');

    // Hydrate from persisted state
    const savedBudget = SIR.state.get('budget');
    const savedBrief = SIR.state.get('brief');
    if (savedBudget) setBudget(savedBudget);
    if (savedBrief) briefTextarea.value = savedBrief;

    budgetInput.addEventListener('focus', () => {
      const raw = parseAmount(budgetInput.value);
      budgetInput.value = raw !== null ? String(raw) : '';
    });

    budgetInput.addEventListener('blur', () => {
      const raw = parseAmount(budgetInput.value);
      if (raw !== null && raw > 0) {
        setBudget(raw.toLocaleString('en-IN'));
      }
    });

    briefTextarea.addEventListener('input', () => {
      SIR.state.set('brief', briefTextarea.value);
    });

    document.getElementById('load-example-btn').addEventListener('click', () => {
      briefTextarea.value = SIR.data.defaultBrief;
      SIR.state.set('brief', SIR.data.defaultBrief);
      setBudget(SIR.data.defaultBudget);
    });

    document.querySelectorAll('#screen-brief .preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setBudget(btn.getAttribute('data-preset'));
      });
    });

    document.getElementById('build-plan-btn').addEventListener('click', (e) => {
      e.preventDefault();
      SIR.state.set('autoRunBuilding', true);
      SIR.router.go('building');
    });
  }

  return { init, setBudget };
})();
