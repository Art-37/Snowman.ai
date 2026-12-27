/* =========================================================
   Screen 3 Controller — Main Plan Desktop
   ========================================================= */

window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.plan = (function () {
  const cutRemovedIds = new Set(SIR.data.cutRemovedIds);
  const rowEventHandlers = new WeakSet();
  let lastRenderedCutMode = null;
  let rowFlipTimeline = null;

  if (window.gsap && window.Flip) {
    window.gsap.registerPlugin(window.Flip);
  }

  function prefersReducedMotion() {
    return !SIR.motion.enabled();
  }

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
    const drawer = document.getElementById('creator-drawer');
    const shouldAnimate = drawer.hidden;
    drawer.hidden = false;
    if (shouldAnimate && window.gsap && !prefersReducedMotion()) {
      const mobile = window.matchMedia('(max-width: 1023px)').matches;
      window.gsap.fromTo(
        drawer,
        mobile ? { y: 18, autoAlpha: 0 } : { x: 18, autoAlpha: 0 },
        {
          x: 0,
          y: 0,
          autoAlpha: 1,
          duration: 0.32,
          ease: 'power2.out',
          overwrite: 'auto',
        }
      );
    }
  }

  function bindRowAndBarEvents() {
    document.querySelectorAll('[data-row-id]').forEach((row) => {
      if (rowEventHandlers.has(row)) return;
      rowEventHandlers.add(row);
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
        const selectedId = SIR.state.get('selectedCreatorId');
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
        const rows = Array.from(document.querySelectorAll('[data-row-id]'));
        if (row) row.classList.add('bg-raised');
        if (window.gsap && !prefersReducedMotion()) {
          window.gsap.to(rows, {
            opacity: 0.45,
            duration: 0.2,
            ease: 'power2.out',
            overwrite: 'auto',
          });
          if (row) {
            window.gsap.to(row, {
              opacity: 1,
              duration: 0.2,
              ease: 'power2.out',
              overwrite: 'auto',
            });
          }
        } else {
          rows.forEach((item) => {
            item.style.opacity = item === row ? '1' : '0.45';
          });
        }
      });
      seg.addEventListener('mouseleave', () => {
        const row = document.querySelector(`[data-row-id="${id}"]`);
        const selectedId = SIR.state.get('selectedCreatorId');
        if (row && id !== selectedId) row.classList.remove('bg-raised');
        const rows = Array.from(document.querySelectorAll('[data-row-id]'));
        if (window.gsap && !prefersReducedMotion()) {
          window.gsap.to(rows, {
            opacity: 1,
            duration: 0.2,
            ease: 'power2.out',
            overwrite: 'auto',
          });
        } else {
          rows.forEach((item) => {
            item.style.opacity = '1';
          });
        }
      });
    });
  }

  function animateStancePreview(stance) {
    const offset = stance === 'cautious' ? -4 : stance === 'bold' ? 4 : 0;
    const previewElements = [
      ...document.querySelectorAll('.creator-range-fill, .creator-range-marker'),
      document.getElementById('budget-bar'),
    ];
    if (window.gsap && !prefersReducedMotion()) {
      window.gsap.to(previewElements, {
        x: offset,
        duration: 0.32,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    } else {
      previewElements.forEach((element) => {
        if (element) element.style.transform = `translateX(${offset}px)`;
      });
    }
  }

  function initAccordionFlip() {
    if (!window.gsap || !window.Flip || prefersReducedMotion()) return;
    document.querySelectorAll('#screen-plan details').forEach((details) => {
      details.addEventListener('click', (event) => {
        if (!event.target.closest('summary')) return;
        const state = window.Flip.getState(details);
        window.requestAnimationFrame(() => {
          window.Flip.from(state, {
            duration: 0.34,
            ease: 'power2.out',
          });
        });
      });
    });
  }

  function animatePlanLoad() {
    if (!window.gsap || prefersReducedMotion()) return;
    const rows = document.querySelectorAll('#creator-rows > [data-row-id]');
    const timeline = window.gsap.timeline({
      defaults: { ease: 'power2.out' },
    });
    timeline
      .from('#plan-heading', {
        autoAlpha: 0,
        y: 6,
        duration: 0.22,
      })
      .from(
        '#budget-bar',
        { autoAlpha: 0, y: 4, duration: 0.22 }
      );
    if (rows.length) {
      timeline.from(
        rows,
        {
          autoAlpha: 0,
          y: 5,
          duration: 0.22,
          stagger: 0.025,
          clearProps: 'transform,opacity,visibility',
        }
      );
    }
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
    if (rowFlipTimeline) {
      rowFlipTimeline.kill();
      rowFlipTimeline = null;
    }
    const isCutMode = SIR.state.get('isCutMode');
    const selectedId = SIR.state.get('selectedCreatorId');
    const creators = SIR.data.creators;
    const totalBudget = isCutMode ? 600000 : 1000000;
    const activeCreators = isCutMode
      ? creators.filter((c) => !cutRemovedIds.has(c.id))
      : creators;
    const plannedSum = activeCreators.reduce((s, c) => s + c.amount, 0);
    const visualPlannedSum = isCutMode ? 588000 : plannedSum;
    const unspent = totalBudget - visualPlannedSum;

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
    const oldWidths = new Map(
      Array.from(bar.children).map((segment) => [
        segment.getAttribute('data-bar-id') || 'unspent',
        parseFloat(segment.style.width),
      ])
    );
    const budgetSegments = activeCreators.map((c) => ({
      id: c.id,
      width:
        (c.amount / plannedSum) * (visualPlannedSum / totalBudget) * 100,
      colorClass: c.colorClass,
      isSelected: c.id === selectedId,
      name: c.name,
      amountLabel: c.amountLabel,
    }));
    budgetSegments.push({
      id: 'unspent',
      width: (unspent / totalBudget) * 100,
      colorClass: 'bg-divider',
      isSelected: false,
      name: '',
      amountLabel: isCutMode ? '₹12,000' : '₹28,000',
    });

    bar.innerHTML =
      budgetSegments
        .map((segment) => {
          const previousWidth = oldWidths.get(segment.id);
          const startWidth = Number.isFinite(previousWidth)
            ? previousWidth
            : segment.width;
          if (segment.id === 'unspent') {
            return `<div data-budget-segment="${segment.id}" style="width: ${startWidth}%" class="h-full ${segment.colorClass} rounded-none" title="Unspent: ${segment.amountLabel}"></div>`;
          }
          return `<button type="button" data-bar-id="${segment.id}" data-budget-segment="${segment.id}" title="${segment.name}: ${segment.amountLabel}" aria-label="${segment.name}, ${segment.amountLabel}" style="width: ${startWidth}%" class="h-full ${segment.colorClass} rounded-none ${segment.isSelected ? 'ring-2 ring-on-surface' : 'opacity-85 hover:opacity-100'} focus-visible:outline focus-visible:outline-2 focus-visible:outline-clay"></button>`;
        })
        .join('');

    budgetSegments.forEach((segment) => {
      const element = bar.querySelector(
        `[data-budget-segment="${segment.id}"]`
      );
      if (!element) return;
      if (
        window.gsap &&
        !prefersReducedMotion() &&
        Number.isFinite(oldWidths.get(segment.id)) &&
        Math.abs(oldWidths.get(segment.id) - segment.width) > 0.01
      ) {
        window.gsap.to(element, {
          width: `${segment.width}%`,
          duration: 0.45,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      } else {
        element.style.width = `${segment.width}%`;
      }
    });

    // Creator rows (max scale 5.5L)
    const maxScale = 5.5;
    const creatorRows = document.getElementById('creator-rows');
    const shouldFlip =
      lastRenderedCutMode !== null &&
      lastRenderedCutMode !== isCutMode &&
      window.Flip &&
      window.gsap &&
      !prefersReducedMotion();
    const flipState = shouldFlip
      ? window.Flip.getState(creatorRows.querySelectorAll('[data-row-id]'))
      : null;

    const rowMarkup = new Map(
      activeCreators.map((c) => {
        const isSel = c.id === selectedId;
        const leftPct = (c.low / maxScale) * 100;
        const widthPct = ((c.high - c.low) / maxScale) * 100;
        const expPct = (c.exp / maxScale) * 100;
        return [c.id, `
          <div role="button" tabindex="0" data-row-id="${c.id}" data-flip-id="${c.id}" aria-pressed="${isSel}" class="creator-row grid grid-cols-[minmax(160px,2fr)_100px_56px_100px_112px_minmax(190px,2.2fr)] gap-md items-center px-md py-md cursor-pointer ${isSel ? 'bg-panel plan-row-selected' : 'hover:bg-panel/50'} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-clay">
            <div data-creator-cell="creator" class="flex items-center gap-sm min-w-0">
              <span class="w-xs h-md rounded-full ${c.colorClass} shrink-0" aria-hidden="true"></span>
              <span class="creator-name-wrap relative font-body text-title-md text-on-surface truncate">${c.name}<span class="creator-cut-line absolute left-0 right-0 top-1/2 h-px bg-clay" aria-hidden="true"></span></span>
            </div>
            <div data-creator-cell="followers" class="text-right font-body text-body-md text-muted tabular-nums whitespace-nowrap"><span class="creator-cell-label">Followers</span>${c.followers}</div>
            <div data-creator-cell="posts" class="text-right font-body text-body-md text-muted tabular-nums whitespace-nowrap"><span class="creator-cell-label">Posts</span>${c.posts}</div>
            <div data-creator-cell="amount" class="text-right font-body text-body-md text-on-surface font-semibold tabular-nums whitespace-nowrap"><span class="creator-cell-label">Amount</span>${c.amountLabel}</div>
            <div data-creator-cell="risk"><span class="creator-cell-label">Risk</span>${renderRiskBadge(c.risk)}</div>
            <div data-creator-cell="range" class="flex flex-col gap-xs min-w-0">
              <div class="relative w-full h-sm flex items-center">
                <div class="w-full h-px bg-divider"></div>
                <div style="left: ${leftPct}%; width: ${widthPct}%" class="creator-range-fill absolute h-xs ${c.colorClass} rounded-full"></div>
                <div style="left: ${expPct}%" class="creator-range-marker absolute w-sm h-sm -ml-xs rounded-full bg-on-surface border border-surface" title="Expected: ${c.expLabel}"></div>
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
        `];
      })
    );

    const applyRowLayout = () => {
      if (flipState) {
        const existingRows = new Map(
          Array.from(creatorRows.querySelectorAll('[data-row-id]')).map(
            (row) => [row.getAttribute('data-row-id'), row]
          )
        );
        activeCreators.forEach((creator) => {
          let row = existingRows.get(creator.id);
          if (!row) {
            const template = document.createElement('template');
            template.innerHTML = rowMarkup.get(creator.id).trim();
            row = template.content.firstElementChild;
          }
          if (row) creatorRows.appendChild(row);
          existingRows.delete(creator.id);
        });
        existingRows.forEach((row) => {
          row.style.display = 'none';
        });
        window.Flip.from(flipState, {
          duration: 0.45,
          ease: 'power2.out',
          absoluteOnLeave: true,
          onEnter: (elements) =>
            window.gsap.fromTo(
              elements,
              { autoAlpha: 0 },
              { autoAlpha: 1, duration: 0.28, ease: 'power2.out' }
            ),
          onLeave: (elements) =>
            window.gsap.to(elements, {
              autoAlpha: 0,
              duration: 0.28,
              ease: 'power2.out',
              onComplete: () =>
                elements.forEach((element) => element.remove()),
            }),
        });
      } else {
        creatorRows.innerHTML = activeCreators
          .map((creator) => rowMarkup.get(creator.id))
          .join('');
      }
    };

    const removedRows = flipState
      ? Array.from(creatorRows.querySelectorAll('[data-row-id]')).filter(
          (row) =>
            !activeCreators.some(
              (creator) => creator.id === row.getAttribute('data-row-id')
            )
        )
      : [];
    if (
      removedRows.length &&
      window.gsap &&
      !prefersReducedMotion()
    ) {
      const strikeLines = removedRows
        .map((row) => row.querySelector('.creator-cut-line'))
        .filter(Boolean);
      rowFlipTimeline = window.gsap.timeline({
        onComplete: () => {
          rowFlipTimeline = null;
          if (SIR.state.get('isCutMode') !== isCutMode) return;
          applyRowLayout();
          lastRenderedCutMode = isCutMode;
        },
      });
      rowFlipTimeline.to(strikeLines, {
        scaleX: 1,
        duration: 0.16,
        ease: 'power2.out',
        transformOrigin: 'left center',
      });
    } else {
      applyRowLayout();
      lastRenderedCutMode = isCutMode;
    }

    renderStanceButtons(SIR.state.get('stance'));
    bindRowAndBarEvents();
    renderDrawer();
    const previewBar = document.getElementById('stance-preview-bar');
    animateStancePreview(
      previewBar.hidden ? 'balanced' : SIR.state.get('stance')
    );
  }

  function init() {
    document.querySelectorAll('.stance-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stance = btn.getAttribute('data-stance');
        SIR.state.set('stance', stance);
        renderStanceButtons(stance);
        document.getElementById('stance-preview-msg').textContent =
          SIR.data.stanceMessages[stance];
        const previewBar = document.getElementById('stance-preview-bar');
        previewBar.hidden = stance === 'balanced';
        animateStancePreview(stance);
        if (
          stance !== 'balanced' &&
          window.gsap &&
          !prefersReducedMotion()
        ) {
          window.gsap.fromTo(
            previewBar,
            { autoAlpha: 0, y: 4 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.24,
              ease: 'power2.out',
              overwrite: 'auto',
            }
          );
        }
      });
    });

    document.getElementById('apply-stance-btn').addEventListener('click', () => {
      document.getElementById('stance-preview-bar').hidden = true;
      animateStancePreview('balanced');
    });

    document.getElementById('cancel-stance-btn').addEventListener('click', () => {
      SIR.state.set('stance', 'balanced');
      renderStanceButtons('balanced');
      document.getElementById('stance-preview-bar').hidden = true;
      animateStancePreview('balanced');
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
    initAccordionFlip();
    animatePlanLoad();
  }

  return { init, render };
})();
