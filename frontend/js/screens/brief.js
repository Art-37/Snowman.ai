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

  function updatePresetHighlight(value) {
    document.querySelectorAll('#screen-brief .preset-btn').forEach((btn) => {
      const active = parseAmount(btn.getAttribute('data-preset')) === value;
      btn.className = active
        ? 'preset-btn px-md py-xs rounded-full border border-secondary bg-secondary text-on-secondary font-mono text-mono-sm transition-colors duration-state-change'
        : 'preset-btn px-md py-xs rounded-full border border-divider font-mono text-mono-sm text-sage hover:border-sage transition-colors duration-state-change';
    });
  }

  function setBudget(val) {
    const amount = typeof val === 'number' ? val : parseAmount(val);
    if (!Number.isSafeInteger(amount) || amount <= 0) return;
    if (SIR.state.get('budget') !== amount) {
      SIR.state.set('plan', null);
      SIR.state.set('planBrief', null);
      SIR.state.set('previousBudget', null);
      SIR.state.set('isApproved', false);
    }
    budgetInput.value = amount.toLocaleString('en-IN');
    SIR.state.set('budget', amount);
    updatePresetHighlight(amount);
  }

  function setBrief(value, source = 'custom') {
    if (SIR.state.get('brief') !== value) {
      SIR.state.set('plan', null);
      SIR.state.set('planBrief', null);
      SIR.state.set('previousBudget', null);
      SIR.state.set('isApproved', false);
    }
    SIR.state.set('brief', value);
    SIR.state.set('briefSource', source);
  }

  function init() {
    budgetInput = document.getElementById('budget-input');
    briefTextarea = document.getElementById('brief-textarea');
    const briefError = document.getElementById('brief-error');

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
      setBrief(briefTextarea.value);
      briefError.hidden = Boolean(briefTextarea.value.trim());
      briefTextarea.setAttribute('aria-invalid', String(!briefError.hidden));
    });

    document.getElementById('load-example-btn').addEventListener('click', () => {
      briefTextarea.value = SIR.data.exampleBrief;
      setBrief(SIR.data.exampleBrief, 'example');
      setBudget(SIR.data.defaultBudget);
      briefError.hidden = true;
      briefTextarea.setAttribute('aria-invalid', 'false');
    });

    document.querySelectorAll('#screen-brief .preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setBudget(btn.getAttribute('data-preset'));
      });
    });

    document.getElementById('build-plan-btn').addEventListener('click', (e) => {
      e.preventDefault();
      if (!briefTextarea.value.trim()) {
        briefError.hidden = false;
        briefTextarea.setAttribute('aria-invalid', 'true');
        briefTextarea.focus();
        return;
      }
      briefError.hidden = true;
      briefTextarea.setAttribute('aria-invalid', 'false');
      SIR.state.set('autoRunBuilding', true);
      SIR.router.go('building');
    });
  }

  return { init, setBudget };
})();
