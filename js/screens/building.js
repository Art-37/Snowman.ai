/* =========================================================
   Screen 2 Controller — Building Your Plan
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.building = (function () {
  let stateBtns;
  let failedBanner;
  let disagreementBox;
  let laneIntel;
  let laneAuditor;
  let plannerTotal;
  let viewPlanBtn;
  let footerMeta;
  let timers = [];

  function clearTimers() {
    timers.forEach((t) => clearTimeout(t));
    timers = [];
  }

  function setBadge(el, state) {
    const configs = {
      waiting: { text: '○ Waiting', textCls: 'text-muted' },
      working: { text: '◐ Working', textCls: 'text-clay' },
      done:    { text: '● Done',    textCls: 'text-sage' },
      failed:  { text: '▲ Failed',  textCls: 'text-brick' },
    };
    const cfg = configs[state] || configs.done;
    el.className = `font-mono text-mono-sm ${cfg.textCls} whitespace-nowrap`;
    el.textContent = cfg.text;
  }

  function resetItemsToWaiting(isWaiting) {
    document
      .querySelectorAll(
        '#screen-building .lane-row, #screen-building .trend-line, #screen-building .range-fill, #screen-building .budget-seg'
      )
      .forEach((el) => {
        el.classList.toggle('is-waiting', isWaiting);
      });
  }

  function highlightDisagreement(active) {
    laneIntel.classList.toggle('bg-raised', active);
    laneAuditor.classList.toggle('bg-raised', active);
    document.getElementById('intel-disagree-row').classList.toggle('bg-raised', active);
    document.getElementById('auditor-disagree-row').classList.toggle('bg-raised', active);
    disagreementBox.hidden = !active;
  }

  function applyState(mode) {
    clearTimers();
    stateBtns.forEach((btn) => {
      const active = btn.getAttribute('data-state-btn') === mode;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.className = active
        ? 'state-btn px-sm py-xs border-b-2 border-clay font-label text-label-sm text-on-surface transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-clay'
        : 'state-btn px-sm py-xs font-label text-label-sm text-muted hover:text-on-surface transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-clay';
    });

    failedBanner.hidden = mode !== 'failed';

    if (mode === 'waiting') {
      setBadge(document.getElementById('status-trend'), 'waiting');
      setBadge(document.getElementById('status-intel'), 'waiting');
      setBadge(document.getElementById('status-auditor'), 'waiting');
      setBadge(document.getElementById('status-planner'), 'waiting');
      resetItemsToWaiting(true);
      highlightDisagreement(false);
      plannerTotal.innerHTML =
        '₹0 of ₹10,00,000 planned <span class="text-body-sm font-body text-muted ml-sm">Waiting to start</span>';
      viewPlanBtn.classList.add('opacity-45', 'pointer-events-none');
      footerMeta.textContent = 'Sample data · Waiting to run';
      return;
    }

    if (mode === 'failed') {
      resetItemsToWaiting(false);
      setBadge(document.getElementById('status-trend'), 'done');
      setBadge(document.getElementById('status-intel'), 'done');
      setBadge(document.getElementById('status-auditor'), 'failed');
      setBadge(document.getElementById('status-planner'), 'waiting');
      document
        .querySelectorAll('#screen-building .budget-seg')
        .forEach((el) => el.classList.add('is-waiting'));
      highlightDisagreement(false);
      plannerTotal.innerHTML =
        'Paused before allocation <span class="text-body-sm font-body text-muted ml-sm">Retry audit to continue</span>';
      viewPlanBtn.classList.add('opacity-45', 'pointer-events-none');
      footerMeta.textContent = 'Sample data · Paused on audit error';
      return;
    }

    if (mode === 'done') {
      resetItemsToWaiting(false);
      setBadge(document.getElementById('status-trend'), 'done');
      setBadge(document.getElementById('status-intel'), 'done');
      setBadge(document.getElementById('status-auditor'), 'done');
      setBadge(document.getElementById('status-planner'), 'done');
      highlightDisagreement(true);
      plannerTotal.innerHTML =
        '₹9,72,000 of ₹10,00,000 planned <span class="text-body-sm font-body text-muted ml-sm">₹28,000 unspent</span>';
      viewPlanBtn.classList.remove('opacity-45', 'pointer-events-none');
      footerMeta.textContent = 'Sample data · Plan built in 3.8s · AI cost ₹1.80';
      return;
    }

    if (mode === 'working') {
      resetItemsToWaiting(true);
      highlightDisagreement(false);
      setBadge(document.getElementById('status-trend'), 'working');
      setBadge(document.getElementById('status-intel'), 'working');
      setBadge(document.getElementById('status-auditor'), 'working');
      setBadge(document.getElementById('status-planner'), 'waiting');
      plannerTotal.innerHTML = 'Waiting for checks…';
      viewPlanBtn.classList.add('opacity-45', 'pointer-events-none');
      footerMeta.textContent = 'Sample data · Running checks…';

      const stepDelays = [250, 750, 1300, 1850, 2350];
      stepDelays.forEach((delay, idx) => {
        timers.push(
          setTimeout(() => {
            const stepNum = idx + 1;
            document
              .querySelectorAll(`#screen-building [data-step="${stepNum}"]`)
              .forEach((row) => {
                row.classList.remove('is-waiting');
                row
                  .querySelectorAll('.trend-line, .range-fill')
                  .forEach((el) => el.classList.remove('is-waiting'));
              });
            if (stepNum === 4) {
              highlightDisagreement(true);
            }
          }, delay)
        );
      });

      timers.push(
        setTimeout(() => {
          setBadge(document.getElementById('status-trend'), 'done');
          setBadge(document.getElementById('status-intel'), 'done');
          setBadge(document.getElementById('status-auditor'), 'done');
          setBadge(document.getElementById('status-planner'), 'working');
          plannerTotal.innerHTML = 'Allocating ₹10,00,000 budget…';
        }, 2100)
      );

      const segTotals = SIR.data.buildingSegTotals;
      for (let s = 1; s <= segTotals.length; s++) {
        timers.push(
          setTimeout(() => {
            const seg = document.querySelector(`#screen-building [data-seg="${s}"]`);
            if (seg) seg.classList.remove('is-waiting');
            plannerTotal.innerHTML = `${segTotals[s - 1]} of ₹10,00,000 planned <span class="text-body-sm font-body text-muted ml-sm">${s === 8 ? '₹28,000 unspent' : 'allocating…'}</span>`;
          }, 2200 + s * 180)
        );
      }

      timers.push(setTimeout(() => applyState('done'), 3800));
    }
  }

  function onEnter() {
    if (SIR.state.get('autoRunBuilding')) {
      SIR.state.set('autoRunBuilding', false);
      applyState('working');
    }
  }

  function init() {
    stateBtns = document.querySelectorAll('#screen-building .state-btn');
    failedBanner = document.getElementById('failed-banner');
    disagreementBox = document.getElementById('disagreement-box');
    laneIntel = document.getElementById('lane-intel');
    laneAuditor = document.getElementById('lane-auditor');
    plannerTotal = document.getElementById('planner-total');
    viewPlanBtn = document.getElementById('view-plan-btn');
    footerMeta = document.getElementById('footer-meta');

    stateBtns.forEach((btn) => {
      btn.addEventListener('click', () => applyState(btn.getAttribute('data-state-btn')));
    });

    document.getElementById('retry-btn').addEventListener('click', () => applyState('working'));
  }

  return { init, onEnter, applyState };
})();
