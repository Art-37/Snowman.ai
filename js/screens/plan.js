/* =========================================================
   Screen 3 Controller — Main Plan Desktop
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.plan = (function () {
  const cutRemovedIds = new Set(SIR.data.cutRemovedIds);

  function renderRiskBadge(risk) {
    if (risk === 'Low') {
      return '<span class="inline-flex items-center gap-xs font-mono text-mono-sm text-sage"><span aria-hidden="true">●</span><span>Low</span></span>';
    }
    if (risk === 'Medium') {
      return '<span class="inline-flex items-center gap-xs font-mono text-mono-sm text-ochre"><span aria-hidden="true">◆</span><span>Medium</span></span>';
    }
    return '<span class="inline-flex items-center gap-xs font-mono text-mono-sm text-brick"><span aria-hidden="true">▲</span><span>High</span></span>';
  }

  function renderDrawer() {
    const selectedId = SIR.state.get('selectedCreatorId');
    const c = SIR.data.creators.find((item) => item.id === selectedId) || SIR.data.creators[0];
    const selectedIndex = SIR.data.creators.findIndex((item) => item.id === c.id) + 1;

    document.getElementById('drawer-name').textContent = c.name;
    document.getElementById('drawer-index').textContent =
      `Selected creator ${String(selectedIndex).padStart(2, '0')}`;
    document.getElementById('drawer-meta').textContent =
      `${c.followers} followers · ${c.posts} ${c.posts === 1 ? 'post' : 'posts'} · ${c.amountLabel}`;
    document.getElementById('drawer-risk-badge').innerHTML = renderRiskBadge(c.risk);
    document.getElementById('drawer-reasons').innerHTML = c.reasons
      .map((r) => `<li>${r}</li>`)
      .join('');
    document.getElementById('drawer-evidence').textContent = c.evidence;
    document.getElementById('drawer-trust').textContent = c.trust;
    document.getElementById('drawer-fit').textContent = c.fit;
    document.getElementById('drawer-topics').innerHTML = c.topics
      .map((t) => `<span class="font-mono text-mono-sm text-on-surface">${t}</span>`)
      .join('<span class="text-divider" aria-hidden="true">·</span>');
    document.getElementById('drawer-change').textContent = c.change;
    document.getElementById('creator-drawer').hidden = false;

    const body = document.getElementById('drawer-body');
    body.classList.remove('panel-animate');
    void body.offsetWidth;
    body.classList.add('panel-animate');
  }

  function bindRowAndBarEvents() {
    const selectedId = SIR.state.get('selectedCreatorId');

    document.querySelectorAll('[data-row-id]').forEach((row) => {
      const id = row.getAttribute('data-row-id');
      row.addEventListener('click', () => {
        SIR.state.set('selectedCreatorId', id);
        render();
      });
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          SIR.state.set('selectedCreatorId', id);
          render();
        }
      });
      row.addEventListener('mouseenter', () => {
        const seg = document.querySelector(`[data-bar-id="${id}"]`);
        if (seg) seg.classList.add('ring-2', 'ring-clay');
      });
      row.addEventListener('mouseleave', () => {
        const seg = document.querySelector(`[data-bar-id="${id}"]`);
        if (seg && id !== selectedId) seg.classList.remove('ring-2', 'ring-clay');
        else if (seg) seg.classList.remove('ring-clay');
      });
    });

    document.querySelectorAll('[data-bar-id]').forEach((seg) => {
      const id = seg.getAttribute('data-bar-id');
      seg.addEventListener('click', () => {
        SIR.state.set('selectedCreatorId', id);
        render();
      });
      seg.addEventListener('mouseenter', () => {
        const row = document.querySelector(`[data-row-id="${id}"]`);
        if (row) row.classList.add('bg-raised');
      });
      seg.addEventListener('mouseleave', () => {
        const row = document.querySelector(`[data-row-id="${id}"]`);
        if (row && id !== selectedId) row.classList.remove('bg-raised');
      });
    });
  }

  function renderStanceButtons(stance) {
    document.querySelectorAll('.stance-btn').forEach((btn) => {
      const active = btn.getAttribute('data-stance') === stance;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.className = active
        ? 'stance-btn px-md py-xs rounded-full bg-secondary text-on-secondary font-label text-label-md transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay'
        : 'stance-btn px-md py-xs rounded-full font-label text-label-md text-muted hover:text-on-surface transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay';
    });
  }

  function render() {
    const isCutMode = SIR.state.get('isCutMode');
    const selectedId = SIR.state.get('selectedCreatorId');
    const creators = SIR.data.creators;
    const totalBudget = isCutMode ? 600000 : 1000000;
    const activeCreators = isCutMode
      ? creators.filter((c) => !cutRemovedIds.has(c.id))
      : creators;
    const plannedSum = activeCreators.reduce((s, c) => s + c.amount, 0);
    const unspent = totalBudget - plannedSum;

    document.getElementById('planned-total-text').textContent = isCutMode
      ? '₹5,88,000 of ₹6,00,000 planned'
      : '₹9,72,000 of ₹10,00,000 planned';
    document.getElementById('unspent-text').textContent = isCutMode
      ? '₹12,000 unspent'
      : '₹28,000 unspent';
    document.getElementById('creator-count-text').textContent =
      `${activeCreators.length} creators selected`;
    document.getElementById('expected-views-summary').textContent = isCutMode
      ? '7.4L expected views'
      : '11.0L expected views';
    document.getElementById('budget-cut-summary').hidden = !isCutMode;

    // Segmented budget bar
    const bar = document.getElementById('budget-bar');
    bar.innerHTML =
      activeCreators
        .map((c) => {
          const pct = (c.amount / totalBudget) * 100;
          const isSel = c.id === selectedId;
          return `<button type="button" data-bar-id="${c.id}" title="${c.name}: ${c.amountLabel}" aria-label="${c.name}, ${c.amountLabel}" style="width: ${pct}%" class="h-full ${c.colorClass} rounded-none ${isSel ? 'ring-2 ring-on-surface' : 'opacity-85 hover:opacity-100'} focus-visible:outline focus-visible:outline-2 focus-visible:outline-clay"></button>`;
        })
        .join('') +
      `<div style="width: ${(unspent / totalBudget) * 100}%" class="h-full bg-divider rounded-none" title="Unspent: ${isCutMode ? '₹12,000' : '₹28,000'}"></div>`;

    // Creator rows (max scale 5.5L)
    const maxScale = 5.5;
    document.getElementById('creator-rows').innerHTML = creators
      .map((c) => {
        const removed = isCutMode && cutRemovedIds.has(c.id);
        const isSel = c.id === selectedId;
        const leftPct = (c.low / maxScale) * 100;
        const widthPct = ((c.high - c.low) / maxScale) * 100;
        const expPct = (c.exp / maxScale) * 100;
        return `
          <div role="button" tabindex="0" data-row-id="${c.id}" aria-pressed="${isSel}" class="creator-row grid grid-cols-[minmax(160px,2fr)_100px_56px_100px_112px_minmax(190px,2.2fr)] gap-md items-center px-md py-md cursor-pointer ${isSel ? 'bg-panel plan-row-selected' : 'hover:bg-panel/50'} ${removed ? 'opacity-45' : ''} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-clay">
            <div class="flex items-center gap-sm min-w-0">
              <span class="w-xs h-md rounded-full ${c.colorClass} shrink-0" aria-hidden="true"></span>
              <span class="font-body text-title-md text-on-surface truncate ${removed ? 'line-through' : ''}">${c.name}</span>
            </div>
            <div class="text-right font-body text-body-md text-muted tabular-nums whitespace-nowrap ${removed ? 'line-through' : ''}">${c.followers}</div>
            <div class="text-right font-body text-body-md text-muted tabular-nums whitespace-nowrap ${removed ? 'line-through' : ''}">${c.posts}</div>
            <div class="text-right font-body text-body-md text-on-surface font-semibold tabular-nums whitespace-nowrap ${removed ? 'line-through' : ''}">${c.amountLabel}</div>
            <div>${renderRiskBadge(c.risk)}</div>
            <div class="flex flex-col gap-xs min-w-0">
              <div class="relative w-full h-sm flex items-center">
                <div class="w-full h-px bg-divider"></div>
                <div style="left: ${leftPct}%; width: ${widthPct}%" class="absolute h-xs ${c.colorClass} rounded-full"></div>
                <div style="left: ${expPct}%" class="absolute w-sm h-sm -ml-xs rounded-full bg-on-surface border border-surface" title="Expected: ${c.expLabel}"></div>
              </div>
              <div class="flex items-center gap-xs font-mono text-mono-sm text-muted tabular-nums whitespace-nowrap">
                <span>${c.lowLabel}</span>
                <span class="text-divider" aria-hidden="true">/</span>
                <span class="text-on-surface">${c.expLabel}</span>
                <span class="text-divider" aria-hidden="true">/</span>
                <span>${c.highLabel}</span>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    renderStanceButtons(SIR.state.get('stance'));
    bindRowAndBarEvents();
    renderDrawer();
  }

  function init() {
    document.querySelectorAll('.stance-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stance = btn.getAttribute('data-stance');
        SIR.state.set('stance', stance);
        renderStanceButtons(stance);
        document.getElementById('stance-preview-msg').textContent =
          SIR.data.stanceMessages[stance];
        document.getElementById('stance-preview-bar').hidden = stance === 'balanced';
      });
    });

    document.getElementById('apply-stance-btn').addEventListener('click', () => {
      document.getElementById('stance-preview-bar').hidden = true;
    });

    document.getElementById('cancel-stance-btn').addEventListener('click', () => {
      SIR.state.set('stance', 'balanced');
      renderStanceButtons('balanced');
      document.getElementById('stance-preview-bar').hidden = true;
    });

    document.getElementById('close-drawer-btn').addEventListener('click', () => {
      document.getElementById('creator-drawer').hidden = true;
    });

    document.getElementById('preset-cut-btn').addEventListener('click', () => {
      document.getElementById('command-input').value = 'Cut the budget to ₹6,00,000';
      SIR.state.set('isCutMode', true);
      render();
    });

    document.getElementById('command-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('command-input');
      const val = input.value.trim().toLowerCase();
      const isCutCommand =
        val.includes('6,00,000') || val.includes('600000') || val.includes('cut');

      if (isCutCommand && !SIR.state.get('isCutMode')) {
        SIR.state.set('isCutMode', true);
        render();
        return;
      }

      SIR.router.go('approval');
    });

    document.getElementById('undo-cut-btn').addEventListener('click', () => {
      SIR.state.set('isCutMode', false);
      document.getElementById('command-input').value = '';
      render();
    });

    render();
  }

  return { init, render };
})();
