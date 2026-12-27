/* =========================================================
   Screen 4 Controller — Approval Desktop
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.approval = (function () {
  const HOLD_MS = 1500;
  const STEP_MS = 30;
  let holdBtn;
  let fill;
  let label;
  let holdSection;
  let approvedSection;
  let holdTimer = null;
  let progress = 0;

  function renderApprovedState() {
    const approved = SIR.state.get('isApproved');
    holdSection.hidden = approved;
    approvedSection.hidden = !approved;
  }

  function startHold() {
    if (holdTimer) return;
    label.textContent = 'Holding to approve...';
    holdTimer = setInterval(() => {
      progress += (STEP_MS / HOLD_MS) * 100;
      fill.style.width = Math.min(progress, 100) + '%';
      if (progress >= 100) {
        clearInterval(holdTimer);
        holdTimer = null;
        SIR.state.set('isApproved', true);
        renderApprovedState();
      }
    }, STEP_MS);
  }

  function cancelHold() {
    if (holdTimer) {
      clearInterval(holdTimer);
      holdTimer = null;
    }
    progress = 0;
    fill.style.width = '0%';
    label.textContent = 'Hold to approve';
  }

  function init() {
    holdBtn = document.getElementById('approve-hold-btn');
    fill = document.getElementById('hold-progress-fill');
    label = document.getElementById('approve-btn-label');
    holdSection = document.getElementById('hold-section');
    approvedSection = document.getElementById('approved-state');

    holdBtn.addEventListener('mousedown', startHold);
    holdBtn.addEventListener('mouseup', cancelHold);
    holdBtn.addEventListener('mouseleave', cancelHold);
    holdBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      startHold();
    });
    holdBtn.addEventListener('touchend', cancelHold);
    holdBtn.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        startHold();
      }
    });
    holdBtn.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        cancelHold();
      }
    });

    document.getElementById('reset-approval-btn').addEventListener('click', () => {
      cancelHold();
      SIR.state.set('isApproved', false);
      renderApprovedState();
    });

    renderApprovedState();
  }

  return { init };
})();
