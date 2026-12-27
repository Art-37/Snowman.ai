/* =========================================================
   Snowman.ai — Application Entry Point
   Detects the active screen page and initializes its module.
   ========================================================= */

document.addEventListener('DOMContentLoaded', () => {
  const screenEl = document.querySelector('[data-screen]');
  if (!screenEl) return;

  const screenName = screenEl.getAttribute('data-screen');

  // Initialize only the controller for the current HTML page
  if (screenName === 'brief' && SIR.screens.brief) {
    SIR.screens.brief.init();
  } else if (screenName === 'building' && SIR.screens.building) {
    SIR.screens.building.init();
    SIR.screens.building.onEnter();
  } else if (screenName === 'plan' && SIR.screens.plan) {
    SIR.screens.plan.init();
  } else if (screenName === 'approval' && SIR.screens.approval) {
    SIR.screens.approval.init();
  } else if (screenName === 'states' && SIR.screens.states) {
    SIR.screens.states.init();
  }

  SIR.router.init(screenEl);
});
