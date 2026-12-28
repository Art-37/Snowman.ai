/* =========================================================
   Screen 2 Controller — Build a plan from the live API
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.building = (function () {
  let busy = false;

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

  function setBadge(id, text, color) {
    const badge = document.getElementById(id);
    badge.textContent = text;
    badge.className = `font-mono text-mono-sm ${color} whitespace-nowrap`;
  }

  function setBusy(isBusy) {
    busy = isBusy;
    const retry = document.getElementById('retry-btn');
    retry.disabled = isBusy;
    retry.textContent = isBusy ? 'Building…' : 'Retry';
    const disabled = isBusy || !SIR.state.get('plan');
    const viewPlanButton = document.getElementById('view-plan-btn');
    viewPlanButton.classList.toggle('opacity-45', disabled);
    viewPlanButton.classList.toggle('pointer-events-none', disabled);
    viewPlanButton.setAttribute('aria-disabled', String(disabled));
    viewPlanButton.tabIndex = disabled ? -1 : 0;
  }

  function showPlan(plan) {
    const colors = ['bg-sage', 'bg-ochre', 'bg-clay', 'bg-secondary', 'bg-brick'];
    const brief = (SIR.state.get('brief') || '').trim();
    const trend = plan.trend_scout;
    document.getElementById('campaign-title').textContent = brief
      ? `${brief.slice(0, 64)}${brief.length > 64 ? '…' : ''}`
      : 'Campaign plan';
    const subtitle = document.getElementById('overall-subtitle');
    subtitle.textContent =
      `The planner allocated ${formatINR(plan.total_spent)} of your ${formatINR(plan.budget)} budget across ${plan.creator_count} creators.`;

    document.getElementById('planner-total').textContent =
      `${formatINR(plan.total_spent)} of ${formatINR(plan.budget)} planned · ${formatINR(plan.unspent)} unspent`;
    const plannerBar = document.getElementById('planner-bar');
    plannerBar.innerHTML = plan.creators.map((creator, index) => {
      const percent = plan.budget ? creator.cost_INR / plan.budget * 100 : 0;
      return `<div style="width:${percent}%" class="budget-seg h-full ${colors[index % colors.length]}" title="${escapeHtml(creator.creator_name)} · ${formatINR(creator.cost_INR)}"></div>`;
    }).join('') + `<div style="width:${plan.budget ? plan.unspent / plan.budget * 100 : 0}%" class="budget-seg h-full bg-divider" title="Unspent · ${formatINR(plan.unspent)}"></div>`;
    plannerBar.setAttribute('aria-label', `Budget allocated across ${plan.creator_count} creators`);

    document.getElementById('trend-list').innerHTML = trend.topics.map((topic, index) => {
      const change = Number(topic.forecast_change_percent);
      const sign = change > 0 ? '+' : '';
      const color = topic.direction === 'rising'
        ? 'text-sage'
        : topic.direction === 'cooling' ? 'text-brick' : 'text-muted';
      return `
        <div class="lane-row py-sm flex items-center justify-between gap-md" data-step="${index + 1}">
          <div class="flex flex-col">
            <span class="font-body text-body-md text-on-surface">${escapeHtml(topic.topic)}</span>
            <span class="font-mono text-mono-sm ${color} tabular-nums">${sign}${change.toFixed(1)}% · ${topic.recent_4w_posts} to ${topic.forecast_next_4w_posts} posts / 4w</span>
          </div>
          <span class="font-mono text-mono-sm ${color}">${escapeHtml(topic.direction)}</span>
        </div>`;
    }).join('') || '<p class="py-sm text-body-sm text-muted">No sufficiently frequent caption topics found for this period.</p>';
    document.getElementById('trend-source-note').textContent =
      `${trend.brief_matched_topics ? 'Brief-matched topics' : 'Overall topics; no brief-term match'} · Data through ${trend.data_through}. Forecast extends 25% of the observed 4-week change.`;
    setBadge(
      'status-trend',
      trend.topics.length ? '● Forecast ready' : '○ No trend data',
      trend.topics.length ? 'text-sage' : 'text-muted',
    );

    document.getElementById('intel-list').innerHTML = plan.creators.slice(0, 5).map((creator, index) => `
      <div class="lane-row py-sm flex items-center justify-between gap-md" data-step="${index + 1}">
        <span class="font-body text-body-md text-on-surface">${escapeHtml(creator.creator_name)}</span>
        <span class="font-mono text-mono-sm text-muted tabular-nums">${creator.predicted_views_total.toLocaleString('en-IN')} views · 80% range ${creator.prediction_low_views_total.toLocaleString('en-IN')}–${creator.prediction_high_views_total.toLocaleString('en-IN')}</span>
      </div>`).join('') || '<p class="py-sm text-body-sm text-muted">No creators fit this budget.</p>';

    document.getElementById('auditor-list').innerHTML = plan.top_rejected_contenders.slice(0, 5).map((creator, index) => `
      <div class="lane-row py-sm flex flex-col gap-xs" data-step="${index + 1}">
        <div class="flex items-center justify-between gap-md">
          <span class="font-body text-body-md text-on-surface">#${creator.rank} ${escapeHtml(creator.creator_name)}</span>
          <span class="font-mono text-mono-sm text-brick">${escapeHtml(creator.status)}</span>
        </div>
        <span class="font-mono text-mono-sm text-muted">Per-post 80% range ${creator.prediction_low_views.toLocaleString('en-IN')}–${creator.prediction_high_views.toLocaleString('en-IN')}</span>
        <span class="font-body text-body-sm text-muted">${escapeHtml(creator.reason)}</span>
      </div>`).join('') || '<p class="py-sm text-body-sm text-muted">No rejected contenders in this run.</p>';
    document.getElementById('auditor-list').previousElementSibling.querySelector('p').textContent =
      `The Auditor scored ${plan.workflow.auditor_scored_count} shortlisted creators and recorded ${plan.top_rejected_contenders.length} top rejections.`;

    document.getElementById('activity-log').innerHTML = `
      <li class="lane-row py-xs flex items-baseline gap-md font-body text-body-sm">
        <span class="font-mono text-mono-sm text-muted shrink-0">1</span>
        <span class="text-on-surface">${trend.topics.length
          ? `Trend Scout forecasted "${escapeHtml(trend.topics[0].topic)}" ${escapeHtml(trend.topics[0].direction)} through the next four weeks.`
          : 'Trend Scout found no sufficiently frequent topic signals in the selected period.'}</span>
      </li>
      <li class="lane-row py-xs flex items-baseline gap-md font-body text-body-sm">
        <span class="font-mono text-mono-sm text-muted shrink-0">2</span>
        <span class="text-on-surface">Influencer Intel scored views, engagement, activity, and caption fit; the Auditor applied risk and budget rules and allocated ${formatINR(plan.total_spent)} across ${plan.creator_count} creators.</span>
      </li>`;

    document.getElementById('disagreement-box').hidden = true;
    document.getElementById('footer-meta').textContent =
      `Live three-stage run · ${plan.workflow.run_id.slice(0, 10)} · ${plan.workflow.generated_at.slice(0, 10)}`;
    document.getElementById('failed-banner').hidden = true;
    setBadge('status-intel', `● Scored ${plan.workflow.intel_scored_count}`, 'text-sage');
    setBadge('status-auditor', `● ${plan.workflow.selected_count} allocated`, 'text-sage');
    setBadge('status-planner', '● Done', 'text-sage');
  }

  async function buildPlan() {
    if (busy) return;
    SIR.state.set('plan', null);
    SIR.state.set('previousBudget', null);
    setBusy(true);
    document.getElementById('failed-banner').hidden = true;
    document.getElementById('disagreement-box').hidden = true;
    setBadge('status-trend', '◐ Calculating', 'text-clay');
    setBadge('status-intel', '◐ Scoring shortlist', 'text-clay');
    setBadge('status-auditor', '◐ Auditing candidates', 'text-clay');
    setBadge('status-planner', '○ Waiting', 'text-muted');
    document.getElementById('trend-list').textContent = 'Calculating topic trends from historical captions…';
    document.getElementById('trend-source-note').textContent = '';
    document.getElementById('planner-total').textContent = 'Building plan…';
    document.getElementById('footer-meta').textContent = 'Requesting live plan…';
    document.getElementById('planner-bar').replaceChildren();
    document.getElementById('activity-log').textContent = 'Waiting for the plan response…';

    const budget = Number(SIR.state.get('budget')) || SIR.data.defaultBudget;
    const brief = SIR.state.get('brief') || '';
    try {
      const response = await SIR.api.post('/api/plan', { budget, brief });
      const plan = response.plan;
      SIR.state.set('plan', plan);
      SIR.state.set('planBrief', brief);
      SIR.state.recordPlanRun(plan, brief);
      SIR.state.set('budget', plan.budget);
      SIR.state.set('isApproved', false);
      SIR.state.set('selectedCreatorId', plan.creators[0] ? plan.creators[0].creator_id : null);
      showPlan(plan);
    } catch (error) {
      document.getElementById('failed-banner').hidden = false;
      document.getElementById('failed-message').textContent = error.message;
      document.getElementById('planner-total').textContent = 'Plan could not be built.';
      document.getElementById('footer-meta').textContent = 'Live request failed';
      setBadge('status-trend', '▲ Failed', 'text-brick');
      setBadge('status-intel', '▲ Failed', 'text-brick');
      setBadge('status-auditor', '▲ Failed', 'text-brick');
      setBadge('status-planner', '○ Waiting', 'text-muted');
    } finally {
      setBusy(false);
    }
  }

  function init() {
    document.getElementById('retry-btn').addEventListener('click', buildPlan);
    document.getElementById('trend-list').textContent = 'Waiting for the trend forecast…';
    document.getElementById('trend-source-note').textContent = '';
    document.getElementById('status-trend').textContent = '○ Waiting';
    document.getElementById('status-trend').className =
      'font-mono text-mono-sm text-muted whitespace-nowrap';
    document.getElementById('intel-list').textContent = 'Waiting for the planner…';
    document.getElementById('auditor-list').textContent = 'Waiting for Auditor decisions…';
    document.getElementById('disagreement-box').hidden = true;
    document.querySelector('[aria-label="Brief as understood"]').innerHTML =
      '<span class="font-mono text-mono-sm text-muted uppercase">Campaign brief</span><p id="brief-snapshot" class="font-body text-body-sm text-on-surface col-span-2"></p>';
    document.getElementById('brief-snapshot').textContent = SIR.state.get('brief');
    document.getElementById('view-plan-btn').addEventListener('click', (event) => {
      if (busy || !SIR.state.get('plan')) event.preventDefault();
    });
    setBusy(false);
  }

  function onEnter() {
    const savedPlan = SIR.state.get('plan');
    const budget = Number(SIR.state.get('budget')) || SIR.data.defaultBudget;
    const brief = SIR.state.get('brief') || '';
    if (
      savedPlan &&
      savedPlan.workflow &&
      savedPlan.budget === budget &&
      SIR.state.get('planBrief') === brief
    ) {
      showPlan(savedPlan);
      setBusy(false);
    } else {
      buildPlan();
    }
  }

  return { init, onEnter };
})();
