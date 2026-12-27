/* =========================================================
   Snowman.ai — Multi-Page Router
   Uses native cross-document View Transitions when available
   to prevent double-animations and blank flashes, with a
   smooth CSS fade/glide fallback for older browsers.
   ========================================================= */

window.SIR = window.SIR || {};

(function () {
  const PAGE_MAP = {
    brief: 'brief.html',
    building: 'building.html',
    plan: 'plan.html',
    approval: 'approval.html',
    states: 'states.html',
  };
  const STEP_FLIP_KEY = 'sir:step-flip';

  let activeScreenEl = null;
  let navBarEl = null;
  let isNavigating = false;
  let navResetTimer = null;

  function prefersReducedMotion() {
    return !SIR.motion.enabled();
  }

  function supportsCrossDocVT() {
    return (
      typeof CSS !== 'undefined' &&
      CSS.supports &&
      CSS.supports('selector(::view-transition)') &&
      'onpagereveal' in window
    );
  }

  function ensureNavBar() {
    if (!navBarEl) {
      navBarEl = document.createElement('div');
      navBarEl.id = 'sir-nav-bar';
      document.body.appendChild(navBarEl);
    }
    return navBarEl;
  }

  function initStepIndicator() {
    const nav = document.querySelector('header nav[aria-label="Campaign steps"]');
    if (!nav) return;
    if (window.gsap && window.Flip) {
      window.gsap.registerPlugin(window.Flip);
    }

    nav.classList.add('sir-step-nav');
    const activeLink = nav.querySelector('a[aria-current="page"]');
    if (!activeLink) return;
    activeLink.classList.remove('border-b-2', 'border-clay');

    let indicator = nav.querySelector('.sir-step-indicator');
    if (!indicator) {
      indicator = document.createElement('span');
      indicator.className = 'sir-step-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      nav.appendChild(indicator);
    }

    const navRect = nav.getBoundingClientRect();
    const activeRect = activeLink.getBoundingClientRect();
    const targetX = activeRect.left - navRect.left;
    const targetWidth = activeRect.width;
    const currentFile = window.location.pathname.split('/').pop() || 'brief.html';
    const savedState = sessionStorage.getItem(STEP_FLIP_KEY);
    sessionStorage.removeItem(STEP_FLIP_KEY);

    if (savedState && window.gsap && window.Flip && !prefersReducedMotion()) {
      const state = JSON.parse(savedState);
      const sourceLink = Array.from(nav.querySelectorAll('a[href]')).find(
        (link) => link.getAttribute('href').split('/').pop() === state.from
      );
      if (state.to === currentFile && sourceLink) {
        const sourceRect = sourceLink.getBoundingClientRect();
        window.gsap.set(indicator, {
          x: sourceRect.left - navRect.left,
          width: sourceRect.width,
        });
        const flipState = window.Flip.getState(indicator);
        window.gsap.set(indicator, {
          x: targetX,
          width: targetWidth,
        });
        window.Flip.from(flipState, {
          duration: 0.38,
          ease: 'power2.out',
        });
        return;
      }
    }

    if (window.gsap) {
      window.gsap.set(indicator, { x: targetX, width: targetWidth });
    } else {
      indicator.style.left = `${targetX}px`;
      indicator.style.width = `${targetWidth}px`;
    }
  }

  function finishNavBar() {
    if (!navBarEl) return;
    if (navBarEl.classList.contains('is-running')) {
      navBarEl.classList.remove('is-running');
      navBarEl.classList.add('is-complete');
      setTimeout(() => {
        navBarEl.classList.remove('is-complete');
      }, 280);
    }
  }

  function revealScreen(skipEnterAnimation) {
    isNavigating = false;
    if (navResetTimer) {
      clearTimeout(navResetTimer);
      navResetTimer = null;
    }
    finishNavBar();
    if (!activeScreenEl) return;

    activeScreenEl.hidden = false;
    activeScreenEl.classList.remove('is-exiting');

    if (skipEnterAnimation || prefersReducedMotion()) {
      activeScreenEl.classList.remove('is-active');
      activeScreenEl.classList.add('is-settled');
      return;
    }

    activeScreenEl.classList.remove('is-settled');
    activeScreenEl.classList.remove('is-active');
    void activeScreenEl.offsetWidth;
    activeScreenEl.classList.add('is-active');
  }

  SIR.router = {
    init(screenEl) {
      activeScreenEl = screenEl;
      ensureNavBar();
      initStepIndicator();

      let usedVT = false;
      window.addEventListener('pagereveal', (e) => {
        if (e.viewTransition) {
          usedVT = true;
          revealScreen(true);
        }
      });

      revealScreen(supportsCrossDocVT() && !usedVT);

      // Ensure Browser Back/Forward (bfcache) never leaves screen faded out
      window.addEventListener('pageshow', (e) => {
        if (e.persisted) {
          revealScreen(true);
        }
      });

      // Intercept internal page links for smooth transitions + top bar
      document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href]');
        if (!link || link.defaultPrevented) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;

        const href = (link.getAttribute('href') || '').split('?')[0].split('#')[0];
        const fileName = href.split('/').pop();
        const route = Object.keys(PAGE_MAP).find((key) => PAGE_MAP[key] === fileName);
        if (!route) return;

        e.preventDefault();
        this.go(route);
      });
    },

    go(route) {
      if (isNavigating) return;

      const targetUrl = PAGE_MAP[route] || PAGE_MAP.brief;
      const currentFile = window.location.pathname.split('/').pop() || 'brief.html';

      // Already on the target page? Trigger re-enter cleanly
      if (currentFile === targetUrl) {
        if (route === 'building' && SIR.screens.building) {
          SIR.screens.building.onEnter();
        }
        return;
      }

      const activeStepLink = document.querySelector(
        'header nav[aria-label="Campaign steps"] a[aria-current="page"]'
      );
      if (activeStepLink && !prefersReducedMotion()) {
        sessionStorage.setItem(
          STEP_FLIP_KEY,
          JSON.stringify({
            from: activeStepLink.getAttribute('href').split('/').pop(),
            to: targetUrl,
          })
        );
      }

      if (!activeScreenEl || prefersReducedMotion()) {
        window.location.href = targetUrl;
        return;
      }

      isNavigating = true;
      ensureNavBar().classList.remove('is-complete');
      ensureNavBar().classList.add('is-running');

      // Safety fallback in case navigation is interrupted
      navResetTimer = setTimeout(() => {
        isNavigating = false;
        finishNavBar();
      }, 1500);

      // With native cross-document View Transitions, navigate right away
      // so old & new pages cross-fade cleanly with zero blank flash.
      if (supportsCrossDocVT()) {
        window.location.href = targetUrl;
        return;
      }

      // Fallback exit glide for browsers without cross-document View Transitions
      activeScreenEl.classList.remove('is-active', 'is-settled');
      activeScreenEl.classList.add('is-exiting');

      setTimeout(() => {
        window.location.href = targetUrl;
      }, 170);
    },

    current() {
      return activeScreenEl ? activeScreenEl.getAttribute('data-screen') : 'brief';
    },
  };
})();
