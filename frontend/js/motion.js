/* =========================================================
   Spend It Right — Motion preference shared by screen controllers
   ========================================================= */

window.SIR = window.SIR || {};

SIR.motion = (function () {
  let enabled = !(
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  if (window.gsap && typeof window.gsap.matchMedia === 'function') {
    const media = window.gsap.matchMedia();
    media.add(
      {
        noPreference: '(prefers-reduced-motion: no-preference)',
        reduced: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        enabled = context.conditions.noPreference && !context.conditions.reduced;
      }
    );
  } else if (window.matchMedia) {
    const preference = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );
    const updatePreference = () => {
      enabled = !preference.matches;
    };
    if (preference.addEventListener) {
      preference.addEventListener('change', updatePreference);
    } else {
      preference.addListener(updatePreference);
    }
  }

  return {
    enabled: () => enabled,
  };
})();
