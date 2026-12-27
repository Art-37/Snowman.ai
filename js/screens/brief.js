/* =========================================================
   Screen 1 Controller — Brief Desktop
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.brief = (function () {
  const FLIP_STORAGE_KEY = 'sir:brief-tags-flip';
  let budgetInput;
  let briefTextarea;
  let briefSignals;
  let budgetTween = null;

  function prefersReducedMotion() {
    return !SIR.motion.enabled();
  }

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

  function setBudget(val, animateCount) {
    const targetAmount = parseAmount(val);
    const currentAmount = parseAmount(budgetInput.value);
    if (budgetTween) {
      budgetTween.kill();
      budgetTween = null;
    }

    if (
      animateCount &&
      window.gsap &&
      !prefersReducedMotion() &&
      currentAmount !== null &&
      targetAmount !== null &&
      currentAmount !== targetAmount
    ) {
      const counter = { value: currentAmount };
      budgetTween = window.gsap.to(counter, {
        value: targetAmount,
        duration: 0.45,
        ease: 'power2.out',
        snap: { value: 1 },
        onUpdate() {
          budgetInput.value = Math.round(counter.value).toLocaleString('en-IN');
        },
        onComplete() {
          budgetInput.value = targetAmount.toLocaleString('en-IN');
          budgetTween = null;
        },
      });
    } else {
      budgetInput.value = val;
    }
    SIR.state.set('budget', val);
    updatePresetHighlight(val);
  }

  function saveBriefTagsOrigin() {
    if (!window.gsap || prefersReducedMotion()) return;

    const rect = briefSignals.getBoundingClientRect();
    const origin = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };

    try {
      sessionStorage.setItem(FLIP_STORAGE_KEY, JSON.stringify(origin));
    } catch (error) {
      console.warn('Could not save the brief-to-tags transition state.', error);
    }
  }

  function init() {
    budgetInput = document.getElementById('budget-input');
    briefTextarea = document.getElementById('brief-textarea');
    briefSignals = document.getElementById('brief-signals');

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
      setBudget(SIR.data.defaultBudget, true);
    });

    document.querySelectorAll('#screen-brief .preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setBudget(btn.getAttribute('data-preset'), true);
      });
    });

    document.getElementById('build-plan-btn').addEventListener('click', (e) => {
      e.preventDefault();
      saveBriefTagsOrigin();
      SIR.state.set('autoRunBuilding', true);
      SIR.router.go('building');
    });

    if (window.gsap && !prefersReducedMotion()) {
      window.gsap.from(document.querySelectorAll('#screen-brief main > div'), {
        autoAlpha: 0,
        duration: 0.4,
        stagger: 0.08,
        ease: 'power2.out',
        clearProps: 'opacity,visibility',
      });
    }
  }

  return { init, setBudget };
})();
