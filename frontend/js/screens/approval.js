window.SIR = window.SIR || {};
SIR.screens = SIR.screens || {};

SIR.screens.approval = (function () {
  const HOLD_MS = 1500;
  const STEP_MS = 30;
  const colors = ['bg-sage', 'bg-ochre', 'bg-clay', 'bg-secondary', 'bg-brick'];
  let holdBtn;
  let fill;
  let label;
  let holdSection;
  let approvedSection;
  let holdTimer = null;
  let progress = 0;
  let plan = null;

  function formatINR(amount) {
    return `₹${Number(amount).toLocaleString('en-IN')}`;
  }

  function currentPlan() {
    const savedPlan = SIR.state.get('plan');
    const brief = SIR.state.get('brief') || '';
    const budget = Number(SIR.state.get('budget'));
    if (
      !savedPlan ||
      savedPlan.budget !== budget ||
      SIR.state.get('planBrief') !== brief ||
      savedPlan.creator_count < 4
    ) {
      return null;
    }
    return savedPlan;
  }

  function renderApprovedState() {
    const approved = Boolean(plan && SIR.state.get('isApproved'));
    holdSection.hidden = approved || !plan;
    approvedSection.hidden = !approved;
  }

  function renderPlan() {
    plan = currentPlan();
    const content = document.getElementById('approval-content');
    const unavailable = document.getElementById('approval-unavailable');
    content.hidden = !plan;
    unavailable.hidden = Boolean(plan);
    if (!plan) {
      cancelHold();
      return;
    }

    const postCount = plan.creators.reduce((total, creator) => total + creator.posts, 0);
    const totalViews = Number(plan.expected_total_views) || 0;

    document.getElementById('approval-spent').textContent = formatINR(plan.total_spent);
    document.getElementById('approval-budget-copy').textContent =
      `of ${formatINR(plan.budget)} budget · ${formatINR(plan.unspent)} left unspent`;
    document.getElementById('approval-creator-count').textContent =
      String(plan.creator_count);
    document.getElementById('approval-post-count').textContent = String(postCount);
    document.getElementById('approval-views').textContent =
      `${totalViews.toLocaleString('en-IN')}`;
    document.getElementById('approval-shortlist-count').textContent =
      `${plan.creator_count} creators`;
    document.getElementById('approved-plan-copy').textContent =
      `The ${formatINR(plan.total_spent)} plan for this campaign has been approved for manual follow-up. No creators are contacted and no funds are disbursed automatically.`;
    document.getElementById('approval-next-step-copy').textContent =
      `Your team can prepare outreach briefs for all ${plan.creator_count} selected creators.`;
    document.getElementById('approval-reserve-copy').textContent =
      `${formatINR(plan.unspent)} stays uncommitted as reserve.`;

    const allocationBar = document.getElementById('approval-allocation-bar');
    allocationBar.replaceChildren();
    plan.creators.forEach((creator, index) => {
      const segment = document.createElement('span');
      segment.className = `h-full ${colors[index % colors.length]}`;
      segment.style.width = `${plan.budget ? creator.cost_INR / plan.budget * 100 : 0}%`;
      segment.title = `${creator.creator_name}: ${formatINR(creator.cost_INR)}`;
      allocationBar.appendChild(segment);
    });
    const reserveSegment = document.createElement('span');
    reserveSegment.className = 'h-full bg-raised';
    reserveSegment.style.width = `${plan.budget ? plan.unspent / plan.budget * 100 : 0}%`;
    reserveSegment.title = `Unspent: ${formatINR(plan.unspent)}`;
    allocationBar.appendChild(reserveSegment);
    allocationBar.setAttribute(
      'aria-label',
      `${plan.creator_count} creators; ${formatINR(plan.total_spent)} allocated; ${formatINR(plan.unspent)} unspent`
    );

    const creatorList = document.getElementById('approval-creator-list');
    creatorList.replaceChildren();
    plan.creators.forEach((creator, index) => {
      const item = document.createElement('li');
      item.className = 'py-sm flex items-center justify-between gap-md';

      const identity = document.createElement('div');
      identity.className = 'flex min-w-0 items-center gap-sm';
      const marker = document.createElement('span');
      marker.className = `w-1 h-4 shrink-0 ${colors[index % colors.length]}`;
      marker.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'truncate font-body text-body-sm font-semibold text-on-surface';
      name.textContent = creator.creator_name;
      const posts = document.createElement('span');
      posts.className = 'font-mono text-mono-sm text-muted whitespace-nowrap';
      posts.textContent = `${creator.posts} ${creator.posts === 1 ? 'post' : 'posts'}`;
      identity.append(marker, name, posts);

      const cost = document.createElement('span');
      cost.className = 'font-mono text-mono-sm text-on-surface tabular-nums whitespace-nowrap';
      cost.textContent = formatINR(creator.cost_INR);
      item.append(identity, cost);
      creatorList.appendChild(item);
    });

    renderApprovedState();
  }

  function startHold(event) {
    if (!plan || SIR.state.get('isApproved') || holdTimer) return;
    if (event && event.button !== undefined && event.button !== 0) return;
    label.textContent = 'Holding to approve…';
    holdTimer = setInterval(() => {
      progress += (STEP_MS / HOLD_MS) * 100;
      fill.style.width = `${Math.min(progress, 100)}%`;
      if (progress >= 100) {
        clearInterval(holdTimer);
        holdTimer = null;
        progress = 0;
        SIR.state.set('isApproved', true);
        renderApprovedState();
      }
    }, STEP_MS);
  }

  function cancelHold() {
    if (holdTimer) {
      clearInterval(holdTimer);
      holdTimer = null;
    }
    progress = 0;
    if (fill) fill.style.width = '0%';
    if (label && !SIR.state.get('isApproved')) label.textContent = 'Hold to approve';
  }

  function init() {
    if (window.gsap && window.CustomEase) {
      window.gsap.registerPlugin(window.CustomEase);
      window.CustomEase.create(
        'sirApprovalEase',
        'M0,0 C0.22,0.8 0.25,1 1,1'
      );
    }

    holdBtn = document.getElementById('approve-hold-btn');
    fill = document.getElementById('hold-progress-fill');
    label = document.getElementById('approve-btn-label');
    holdSection = document.getElementById('hold-section');
    approvedSection = document.getElementById('approved-state');

    holdBtn.addEventListener('mousedown', startHold);
    holdBtn.addEventListener('mouseup', cancelHold);
    holdBtn.addEventListener('mouseleave', cancelHold);
    holdBtn.addEventListener('touchstart', (event) => {
      event.preventDefault();
      startHold(event);
    });
    holdBtn.addEventListener('touchend', cancelHold);
    holdBtn.addEventListener('touchcancel', cancelHold);
    holdBtn.addEventListener('keydown', (event) => {
      if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
        event.preventDefault();
        startHold(event);
      }
    });
    holdBtn.addEventListener('keyup', (event) => {
      if (event.key === ' ' || event.key === 'Enter') cancelHold();
    });
    window.addEventListener('blur', cancelHold);
    window.addEventListener('pageshow', renderPlan);

    document.getElementById('reset-approval-btn').addEventListener('click', () => {
      SIR.state.set('isApproved', false);
      cancelHold();
      renderApprovedState();
    });

    renderPlan();
    const hero = document.getElementById('approval-hero');
    const heading = document.getElementById('approval-heading');
    const note = document.getElementById('approval-hero-note');
    const prefersReducedMotion = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (plan && window.gsap && !prefersReducedMotion) {
      const ease = window.CustomEase ? 'sirApprovalEase' : 'power3.out';
      window.gsap.timeline({ defaults: { ease } })
        .fromTo(hero, { autoAlpha: 0, y: 18, scale: 0.985 }, {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.75,
        })
        .fromTo([heading, note], { autoAlpha: 0, y: 10 }, {
          autoAlpha: 1,
          y: 0,
          duration: 0.45,
          stagger: 0.08,
        }, '-=0.4');
    }
  }

  return { init };
})();
