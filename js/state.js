/* =========================================================
   Snowman.ai — Centralized State Model
   Persists user progress in sessionStorage so refreshes keep state.
   ========================================================= */

window.SIR = window.SIR || {};

(function () {
  const STORAGE_KEY = 'sir_prototype_state_v1';

  const defaults = {
    budget: SIR.data.defaultBudget,
    brief: SIR.data.defaultBrief,
    selectedCreatorId: 'meera',
    isCutMode: false,
    stance: 'balanced',
    isApproved: false,
    previewState: 'loading',
    autoRunBuilding: false,
  };

  function load() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, defaults);
      return Object.assign({}, defaults, JSON.parse(raw));
    } catch (_) {
      return Object.assign({}, defaults);
    }
  }

  function save() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(SIR.state.values));
    } catch (_) {
      /* ignore storage errors */
    }
  }

  SIR.state = {
    values: load(),

    get(key) {
      return this.values[key];
    },

    set(key, value) {
      this.values[key] = value;
      save();
    },

    reset() {
      this.values = Object.assign({}, defaults);
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch (_) {
        /* ignore */
      }
    },
  };
})();
