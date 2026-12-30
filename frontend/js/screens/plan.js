/* =========================================================
   Screen 3 Controller — Live creator plan
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.plan = (function () {
  const colors = ['bg-sage', 'bg-ochre', 'bg-clay', 'bg-secondary', 'bg-brick'];
  if (window.gsap && window.Flip) window.gsap.registerPlugin(window.Flip);
  if (window.gsap && window.Observer) window.gsap.registerPlugin(window.Observer);
  let plan;
  let busy = false;
  let drawerOpen = false;

  function formatINR(amount) {
    return `₹${Number(amount).toLocaleString('en-IN')}`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[character]);
  }

  function announce(message, isError) {
    const status = document.getElementById('command-status');
    status.textContent = message;
    status.classList.toggle('text-brick', Boolean(isError));
    status.classList.toggle('text-muted', !isError);
  }

  function showResponse(message) {
    const response = document.getElementById('command-response');
    document.getElementById('command-answer').textContent = message;
    response.hidden = !message;
  }

  function renderRiskBadge(flag) {
    const isClean = flag === 'CLEAN';
    const label = isClean ? 'CLEAN' : 'FLAGGED';
    const color = isClean ? 'text-sage' : 'text-brick';
    return `<span class="font-mono text-mono-sm ${color}">${label}</span>`;
  }

  function renderDrawer(creator) {
    const selected = creator || plan.creators[0];
    if (!selected) {
      const drawer = document.getElementById('creator-drawer');
      if (drawer.open) drawer.close();
      return;
    }

    document.getElementById('drawer-name').textContent = selected.creator_name;
    document.getElementById('drawer-meta').textContent =
      `${selected.followers.toLocaleString('en-IN')} followers · ${selected.posts} ${selected.posts === 1 ? 'post' : 'posts'} · ${formatINR(selected.cost_INR)}`;
    document.getElementById('drawer-risk-badge').innerHTML = renderRiskBadge(selected.audit_flag);
    document.getElementById('drawer-reasons').innerHTML = [
      `Estimated ${selected.predicted_views_total.toLocaleString('en-IN')} views across the selected posts.`,
      `80% model range for those posts: ${selected.prediction_low_views_total.toLocaleString('en-IN')}–${selected.prediction_high_views_total.toLocaleString('en-IN')} views.`,
      `Historical median: ${selected.median_views.toLocaleString('en-IN')} views per post.`,
      `Average engagement rate: ${(selected.avg_eng_rate * 100).toFixed(2)}%.`,
      `Brief match score: ${(selected.brief_relevance * 100).toFixed(1)}% relative to the closest creator in this dataset.`,
      `Trend Scout: ${(selected.trend_score * 100).toFixed(1)}% · Influencer Intel: ${(selected.intel_score * 100).toFixed(1)}% · Auditor: ${(selected.auditor_score * 100).toFixed(1)}%.`,
      selected.allocation_reason,
    ].map((reason) => `<li>${escapeHtml(reason)}</li>`).join('');
    document.getElementById('drawer-trust').textContent =
      `Auditor risk ${(selected.audit_risk * 100).toFixed(1)}% · ${selected.audit_flag}`;
    document.getElementById('drawer-fit').textContent = selected.tier;
    const drawerBody = document.getElementById('drawer-body');
    drawerBody.classList.remove('panel-animate');
    void drawerBody.offsetWidth;
    drawerBody.classList.add('panel-animate');
    const drawer = document.getElementById('creator-drawer');
    if (drawerOpen && !drawer.open) drawer.showModal();
  }

  function selectAdjacentCreator(direction) {
    if (!plan || !drawerOpen || plan.creators.length < 2) return;
    const currentIndex = Math.max(
      0,
      plan.creators.findIndex(
        (creator) => creator.creator_id === SIR.state.get('selectedCreatorId')
      )
    );
    const nextIndex =
      (currentIndex + direction + plan.creators.length) % plan.creators.length;
    SIR.state.set('selectedCreatorId', plan.creators[nextIndex].creator_id);
    render();
  }

  function initDrawerObserver() {
    if (!window.gsap || !window.Observer) return;
    let lastSwipeAt = Number.NEGATIVE_INFINITY;
    const handleSwipe = (direction) => {
      const now = performance.now();
      if (now - lastSwipeAt < 400) return;
      lastSwipeAt = now;
      selectAdjacentCreator(direction);
    };
    window.Observer.create({
      target: document.getElementById('creator-drawer'),
      type: 'touch,pointer',
      lockAxis: true,
      dragMinimum: 20,
      tolerance: 70,
      preventDefault: false,
      ignore: 'button, a, input, textarea, select',
      onLeft: () => handleSwipe(1),
      onRight: () => handleSwipe(-1),
    });
  }

  function render() {
    if (!plan) return;

    const creators = plan.creators;
    const selectedId = SIR.state.get('selectedCreatorId');
    const selected = creators.find((creator) => creator.creator_id === selectedId) || creators[0];
    const totalViews = plan.expected_total_views;
    const bar = document.getElementById('budget-bar');
    const creatorRows = document.getElementById('creator-rows');
    const reducedMotion = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const flipTargets = [...bar.children, ...creatorRows.children];
    const flipState = window.Flip && window.gsap && !reducedMotion && flipTargets.length
      ? window.Flip.getState(flipTargets)
      : null;
    document.getElementById('planned-total-text').textContent =
      formatINR(plan.total_spent);
    document.getElementById('budget-total-text').textContent =
      `of ${formatINR(plan.budget)} budget`;
    document.getElementById('unspent-text').textContent = `${formatINR(plan.unspent)} unspent`;
    document.getElementById('creator-count-text').textContent =
      `${plan.creator_count} ${plan.creator_count === 1 ? 'creator' : 'creators'} selected`;
    document.getElementById('expected-views-summary').textContent =
      `${totalViews.toLocaleString('en-IN')} expected views`;
    document.getElementById('plan-cpm-summary').textContent =
      `₹${Number(plan.blended_cpm).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const previousBudget = SIR.state.get('previousBudget');
    document.getElementById('budget-cut-summary').hidden = !previousBudget;
    document.getElementById('budget-cut-copy').textContent =
      `Budget updated to ${formatINR(plan.budget)} · was ${formatINR(previousBudget || plan.budget)}`;
    document.getElementById('budget-bar-caption').textContent =
      `Share of ${formatINR(plan.budget)} total budget`;
    document.getElementById('approval-cta').hidden = plan.creator_count < 4;

    bar.innerHTML = creators.map((creator, index) => {
      const percent = plan.budget ? creator.cost_INR / plan.budget * 100 : 0;
      const name = escapeHtml(creator.creator_name);
      const amount = formatINR(creator.cost_INR);
      return `<button type="button" data-creator-id="${escapeHtml(creator.creator_id)}" data-flip-id="allocation-${escapeHtml(creator.creator_id)}" title="${name}: ${amount}" aria-label="${name}, ${amount}" style="width:${percent}%" class="allocation-segment ${colors[index % colors.length]} ${selected && selected.creator_id === creator.creator_id ? 'is-selected' : ''}"></button>`;
    }).join('') + `<div data-flip-id="budget-unspent" style="width:${plan.budget ? plan.unspent / plan.budget * 100 : 0}%" class="allocation-segment allocation-unspent" title="Unspent: ${formatINR(plan.unspent)}"></div>`;

    const maxViews = Math.max(1, ...creators.map((creator) => creator.predicted_views_total));
    creatorRows.innerHTML = creators.map((creator, index) => {
      const name = escapeHtml(creator.creator_name);
      const isSelected = selected && selected.creator_id === creator.creator_id;
      const viewPercent = creator.predicted_views_total / maxViews * 100;
      return `
        <div role="button" tabindex="0" data-creator-id="${escapeHtml(creator.creator_id)}" data-flip-id="creator-${escapeHtml(creator.creator_id)}" aria-pressed="${isSelected}" class="creator-card ${isSelected ? 'is-selected' : ''}">
          <div class="creator-identity">
            <span class="creator-marker ${colors[index % colors.length]}" aria-hidden="true"></span>
            <div class="creator-name-group">
              <strong>${name}</strong>
              <span>${creator.followers.toLocaleString('en-IN')} followers <i>·</i> ${creator.posts} ${creator.posts === 1 ? 'post' : 'posts'} <i>·</i> ${escapeHtml(creator.tier)}</span>
            </div>
          </div>
          <div class="creator-allocation">
            <span>ALLOCATION</span>
            <strong>${formatINR(creator.cost_INR)}</strong>
          </div>
          <div class="creator-forecast">
            <div class="creator-forecast-heading"><span>FORECAST</span><strong>${creator.predicted_views_total.toLocaleString('en-IN')} views</strong></div>
            <span class="font-mono text-mono-sm text-muted">80% model range ${creator.prediction_low_views_total.toLocaleString('en-IN')}–${creator.prediction_high_views_total.toLocaleString('en-IN')}</span>
            <div class="forecast-track">
              <div style="width:${viewPercent}%" class="forecast-fill ${colors[index % colors.length]}"></div>
            </div>
          </div>
          <span class="font-mono text-mono-sm text-muted">Trend ${(creator.trend_score * 100).toFixed(0)}% · Intel ${(creator.intel_score * 100).toFixed(0)}% · Auditor ${(creator.auditor_score * 100).toFixed(0)}%</span>
          <span class="audit-pill ${creator.audit_flag === 'CLEAN' ? 'audit-clean' : 'audit-flagged'}">${escapeHtml(creator.audit_flag)}</span>
        </div>`;
    }).join('');

    document.querySelectorAll('[data-creator-id]').forEach((element) => {
      element.addEventListener('click', () => {
        SIR.state.set('selectedCreatorId', element.getAttribute('data-creator-id'));
        drawerOpen = true;
        render();
      });
      element.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          SIR.state.set('selectedCreatorId', element.getAttribute('data-creator-id'));
          drawerOpen = true;
          render();
        }
      });
    });

    if (flipState) {
      window.Flip.from(flipState, {
        duration: 0.45,
        ease: 'power2.out',
        fade: true,
        stagger: 0.02,
      });
    }

    const rejected = plan.top_rejected_contenders;
    document.getElementById('audit-exclusion-count').textContent =
      `${rejected.length} top rejected · ${plan.workflow.auditor_scored_count} evaluated`;
    document.getElementById('audit-exclusions').innerHTML = rejected.map((creator, index) => `
      <li class="py-sm flex flex-col gap-xs border-b border-divider">
        <div class="flex flex-wrap items-center justify-between gap-md">
        <span class="font-body text-body-md text-on-surface">#${creator.rank || index + 1} ${escapeHtml(creator.creator_name)} <span class="text-muted">· ${escapeHtml(creator.tier)}</span></span>
          <span class="font-mono text-mono-sm text-muted whitespace-nowrap">${creator.predicted_views.toLocaleString('en-IN')} predicted views</span>
        </div>
        <span class="font-mono text-mono-sm text-muted">80% per-post range ${creator.prediction_low_views.toLocaleString('en-IN')}–${creator.prediction_high_views.toLocaleString('en-IN')}</span>
        <p class="font-body text-body-sm text-muted">${escapeHtml(creator.reason)}</p>
        <span class="font-mono text-mono-sm text-muted">Trend ${(creator.trend_score * 100).toFixed(1)}% · Intel ${(creator.intel_score * 100).toFixed(1)}% · Auditor ${(creator.auditor_score * 100).toFixed(1)}%</span>
      </li>`).join('');
      const runHistory = SIR.state.get('planRunHistory');
      const previousRuns = (Array.isArray(runHistory) ? runHistory : [])
        .filter((run) => run.run_id !== plan.workflow.run_id)
        .slice(0, 5);
      document.getElementById('plan-run-history').innerHTML = previousRuns.map((run) => `
        <details class="py-sm border-b border-divider">
          <summary class="font-body text-body-sm text-on-surface cursor-pointer">
            Run ${escapeHtml(run.run_id.slice(0, 10))} · ${escapeHtml(new Date(run.generated_at).toLocaleString())}
            · ${formatINR(run.budget)} · ${run.creator_count} allocated
          </summary>
          <p class="font-body text-body-sm text-muted py-sm">Brief: ${escapeHtml(run.brief || 'No brief provided')}</p>
          <ul class="audit-list">
            ${(run.top_rejected_contenders || []).map((creator, index) => `
              <li class="py-sm border-b border-divider">
                <span class="font-body text-body-sm text-on-surface">#${creator.rank || index + 1} ${escapeHtml(creator.creator_name)}</span>
                <p class="font-body text-body-sm text-muted">${escapeHtml(creator.reason)}</p>
              </li>
            `).join('')}
          </ul>
        </details>
      `).join('');

    renderDrawer(selected);
  }

  function renderEmpty(message) {
    document.getElementById('planned-total-text').textContent = message;
    document.getElementById('budget-total-text').textContent = '';
    document.getElementById('unspent-text').textContent = '';
    document.getElementById('creator-count-text').textContent = '';
    document.getElementById('expected-views-summary').textContent = '';
    document.getElementById('plan-cpm-summary').textContent = '';
    document.getElementById('budget-bar').replaceChildren();
    document.getElementById('creator-rows').replaceChildren();
    document.getElementById('audit-exclusion-count').textContent = '';
    document.getElementById('audit-exclusions').replaceChildren();
    document.getElementById('plan-run-history').replaceChildren();
    document.getElementById('approval-cta').hidden = true;
    drawerOpen = false;
    const drawer = document.getElementById('creator-drawer');
    if (drawer.open) drawer.close();
  }

  async function loadPlan(budget, previousBudget) {
    if (busy) {
      announce('A planner request is already in progress.');
      return;
    }
    busy = true;
    plan = null;
    SIR.state.set('plan', null);
    SIR.state.set('planBrief', null);
    SIR.state.set('isApproved', false);
    showResponse('');
    renderEmpty('Loading live plan…');
    announce('Running Trend Scout, Influencer Intel, and Campaign Auditor…');
    const brief = SIR.state.get('brief') || '';
    try {
      const response = await SIR.api.post('/api/plan', { budget, brief });
      plan = response.plan;
      if (arguments.length > 1) {
        SIR.state.set(
          'previousBudget',
          previousBudget === plan.budget ? null : previousBudget
        );
      }
      SIR.state.set('plan', plan);
      SIR.state.set('planBrief', brief);
      SIR.state.recordPlanRun(plan, brief);
      SIR.state.set('budget', plan.budget);
      SIR.state.set('isApproved', false);
      SIR.state.set('selectedCreatorId', plan.creators[0] ? plan.creators[0].creator_id : null);
      render();
      announce('Plan loaded.');
    } catch (error) {
      renderEmpty('No plan available');
      announce(error.message, true);
    } finally {
      busy = false;
    }
  }

  async function submitCommand(question) {
    if (busy) return;
    const budget = plan ? plan.budget : Number(SIR.state.get('budget')) || SIR.data.defaultBudget;
    busy = true;
    showResponse('');
    announce('Sending your request to the campaign planner…');
    try {
      const response = await SIR.api.post('/api/command', {
        question,
        budget,
        brief: SIR.state.get('brief') || '',
      });
      plan = response.plan;
      if (response.budget_changed && response.plan.budget !== budget) {
        SIR.state.set('previousBudget', budget);
      }
      SIR.state.set('plan', plan);
      SIR.state.set('planBrief', SIR.state.get('brief') || '');
      SIR.state.recordPlanRun(plan, SIR.state.get('brief') || '');
      SIR.state.set('budget', plan.budget);
      SIR.state.set('isApproved', false);
      SIR.state.set('selectedCreatorId', plan.creators[0] ? plan.creators[0].creator_id : null);
      render();
      showResponse(response.answer || '');
      announce(response.budget_changed
        ? 'Budget updated. The refreshed plan is shown above.'
        : 'Planner response ready.');
    } catch (error) {
      announce(error.message, true);
    } finally {
      busy = false;
    }
  }

  function init() {
    initDrawerObserver();

    document.getElementById('close-drawer-btn').addEventListener('click', () => {
      drawerOpen = false;
      document.getElementById('creator-drawer').close();
    });
    document.getElementById('creator-drawer').addEventListener('close', () => {
      drawerOpen = false;
    });
    document.getElementById('creator-drawer').addEventListener('click', (event) => {
      if (event.target === event.currentTarget) {
        drawerOpen = false;
        event.currentTarget.close();
      }
    });
    document.getElementById('close-command-response').addEventListener('click', () => {
      showResponse('');
    });
    document.getElementById('command-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = document.getElementById('command-input');
      const question = input.value.trim();
      if (!question) {
        announce('Enter a question or budget change first.', true);
        input.focus();
        return;
      }
      submitCommand(question);
    });
    document.getElementById('preset-cut-btn').addEventListener('click', () => {
      const input = document.getElementById('command-input');
      input.value = 'Cut the budget to ₹6,00,000';
      loadPlan(600000, plan ? plan.budget : Number(SIR.state.get('budget')) || SIR.data.defaultBudget);
    });
    document.getElementById('undo-cut-btn').addEventListener('click', () => {
      const previousBudget = SIR.state.get('previousBudget');
      if (!previousBudget) return;
      loadPlan(previousBudget, null);
    });

    const savedPlan = SIR.state.get('plan');
    const budget = Number(SIR.state.get('budget')) || SIR.data.defaultBudget;
    const brief = SIR.state.get('brief') || '';
    if (
      savedPlan &&
      savedPlan.workflow &&
      savedPlan.workflow.intel_model &&
      Array.isArray(savedPlan.creators) &&
      savedPlan.creators.every((creator) => Number.isFinite(creator.prediction_low_views_total)) &&
      savedPlan.auditor_decisions &&
      savedPlan.budget === budget &&
      SIR.state.get('planBrief') === brief
    ) {
      plan = savedPlan;
      SIR.state.recordPlanRun(plan, brief);
      render();
      announce('Plan loaded from this browser session.');
    } else {
      loadPlan(budget, null);
    }
  }

  return { init, render };
})();
