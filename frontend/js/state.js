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
    briefSource: null,
    selectedCreatorId: null,
    isCutMode: false,
    stance: 'balanced',
    isApproved: false,
    previewState: 'loading',
    autoRunBuilding: false,
    plan: null,
    planBrief: null,
    planRunHistory: [],
    previousBudget: null,
  };

  function load() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, defaults);
      const values = Object.assign({}, defaults, JSON.parse(raw));
      if (
        values.brief === SIR.data.exampleBrief &&
        values.briefSource !== 'example'
      ) {
        values.brief = defaults.brief;
      }
      if (typeof values.budget === 'string') {
        const digits = values.budget.replace(/[^\d]/g, '');
        values.budget = digits ? Number(digits) : defaults.budget;
      }
      return values;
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

    recordPlanRun(plan, brief) {
      if (!plan || !plan.workflow || !plan.workflow.run_id) return;
      const history = Array.isArray(this.values.planRunHistory)
        ? this.values.planRunHistory
        : [];
      if (history.some((run) => run.run_id === plan.workflow.run_id)) return;

      this.values.planRunHistory = [{
        run_id: plan.workflow.run_id,
        generated_at: plan.workflow.generated_at,
        brief,
        budget: plan.budget,
        creator_count: plan.creator_count,
        top_rejected_contenders: plan.workflow.top_rejected_contenders || [],
      }, ...history].slice(0, 10);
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
