/* =========================================================
   Screen 4 Controller — Approval Desktop
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.approval = (function () {
  const HOLD_MS = 1500;
  let holdBtn;
  let fill;
  let label;
  let holdSection;
  let approvedSection;
  let holdTimer = null;
  let isHolding = false;
  let progress = { value: 0 };
  let progressTween = null;

  if (window.gsap && window.DrawSVGPlugin) {
    window.gsap.registerPlugin(window.DrawSVGPlugin);
  }

  function prefersReducedMotion() {
    return !SIR.motion.enabled();
  }

  function animateApproval() {
    if (!window.gsap || prefersReducedMotion()) return;
    const checkmark = document.getElementById('approved-checkmark');
    const timeline = window.gsap.timeline({
      defaults: { ease: 'power2.out' },
    });
    timeline.fromTo(
      approvedSection,
      { autoAlpha: 0, y: 8 },
      { autoAlpha: 1, y: 0, duration: 0.28 }
    );
    if (window.DrawSVGPlugin) {
      timeline.fromTo(
        checkmark,
        { drawSVG: '0%' },
        { drawSVG: '100%', duration: 0.34 },
        '-=0.08'
      );
    } else {
      const length = checkmark.getTotalLength();
      window.gsap.set(checkmark, {
        strokeDasharray: length,
        strokeDashoffset: length,
      });
      timeline.to(
        checkmark,
        { strokeDashoffset: 0, duration: 0.34 },
        '-=0.08'
      );
    }
  }

  function renderApprovedState(shouldAnimate) {
    const approved = SIR.state.get('isApproved');
    holdSection.hidden = approved;
    approvedSection.hidden = !approved;
    if (approved && shouldAnimate) animateApproval();
  }

  function completeHold() {
    holdTimer = null;
    isHolding = false;
    SIR.state.set('isApproved', true);
    renderApprovedState(true);
  }

  function startHold() {
    if (isHolding || SIR.state.get('isApproved')) return;
    isHolding = true;
    label.textContent = 'Holding to approve...';

    if (prefersReducedMotion()) {
      fill.style.width = '100%';
      holdTimer = window.setTimeout(completeHold, HOLD_MS);
      return;
    }

    if (progressTween) {
      progressTween.play();
    } else {
      fill.style.width = '100%';
      holdTimer = window.setTimeout(completeHold, HOLD_MS);
    }
  }

  function cancelHold() {
    if (!isHolding) return;
    isHolding = false;
    if (holdTimer) {
      window.clearTimeout(holdTimer);
      holdTimer = null;
    }
    label.textContent = 'Hold to approve';

    if (prefersReducedMotion() || !progressTween) {
      progress.value = 0;
      fill.style.width = '0%';
    } else {
      progressTween.reverse();
    }
  }

  function resetApproval() {
    cancelHold();
    if (progressTween) progressTween.pause(0);
    progress.value = 0;
    fill.style.width = '0%';
    label.textContent = 'Hold to approve';
    SIR.state.set('isApproved', false);
    renderApprovedState(false);
  }

  function init() {
    holdBtn = document.getElementById('approve-hold-btn');
    fill = document.getElementById('hold-progress-fill');
    label = document.getElementById('approve-btn-label');
    holdSection = document.getElementById('hold-section');
    approvedSection = document.getElementById('approved-state');

    if (window.gsap) {
      progressTween = window.gsap.to(progress, {
        value: 100,
        duration: HOLD_MS / 1000,
        ease: 'none',
        paused: true,
        onUpdate: () => {
          fill.style.width = `${progress.value}%`;
        },
        onComplete: completeHold,
        onReverseComplete: () => {
          progress.value = 0;
          fill.style.width = '0%';
        },
      });
    }

    holdBtn.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (holdBtn.setPointerCapture) {
        holdBtn.setPointerCapture(event.pointerId);
      }
      startHold();
    });
    holdBtn.addEventListener('pointerup', cancelHold);
    holdBtn.addEventListener('pointercancel', cancelHold);
    holdBtn.addEventListener('lostpointercapture', cancelHold);
    holdBtn.addEventListener('keydown', (event) => {
      if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
        event.preventDefault();
        startHold();
      }
    });
    holdBtn.addEventListener('keyup', (event) => {
      if (event.key === ' ' || event.key === 'Enter') cancelHold();
    });
    holdBtn.addEventListener('blur', cancelHold);

    document
      .getElementById('reset-approval-btn')
      .addEventListener('click', resetApproval);

    renderApprovedState(false);
  }

  return { init };
})();
