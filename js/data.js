/* =========================================================
   Snowman.ai — Frontend Data Model
   ========================================================= */

window.SIR = window.SIR || {};

SIR.data = {
  campaignName: 'Hostel Fitness Starter Kit',
  defaultBudget: '10,00,000',
  defaultBrief:
    'We are launching affordable gym gear for hostel students: a door-frame pull-up bar, resistance bands, and protein bars. We want fitness creators who show honest setups, beginner workouts, and real hostel constraints. Avoid unsafe exercise advice or unverified health and nutrition claims.',

  budgetPresets: ['3,00,000', '10,00,000', '25,00,000'],

  cutRemovedIds: ['trail-tan', 'riya', 'desi-routine'],

  buildingSegTotals: [
    '₹3,00,000',
    '₹5,40,000',
    '₹6,60,000',
    '₹7,80,000',
    '₹9,00,000',
    '₹9,36,000',
    '₹9,72,000',
    '₹9,72,000',
  ],

  stanceMessages: {
    cautious:
      'Previewing Cautious: removes Outdoor Iron (High) and adds a low-risk beginner fitness explainer.',
    balanced:
      'Balanced: mixes proven hostel channels with one measured outdoor training bet.',
    bold:
      'Previewing Bold: shifts ₹1,20,000 from Campus Everyday into two high-upside strength creators.',
  },

  creators: [
    {
      id: 'meera',
      name: 'Neha Strength Lab',
      followers: '14,00,000',
      posts: 1,
      amount: 300000,
      amountLabel: '₹3,00,000',
      low: 2.1,
      exp: 3.4,
      high: 5.2,
      lowLabel: '2.1L',
      expLabel: '3.4L',
      highLabel: '5.2L',
      risk: 'Medium',
      colorClass: 'bg-ochre',
      reasons: [
        'Highest pull-up and beginner strength content retention in the 18–28 audience.',
        'Doorway setup tests average 24% higher watch time than generic haul videos.',
        'Zero unverified performance or nutrition claims across last 12 fitness integrations.',
      ],
      evidence:
        'Last 4 fitness integrations averaged 3.4L views within 14 days, with 4.1% save rate on workout reels.',
      trust: 'Passed — 92% authentic comment ratio',
      fit: 'Strong — pull-up bar & beginner strength',
      topics: ['Door-frame setup', 'Beginner pull-ups', 'Small-space training'],
      change:
        'Fee above ₹3,40,000 or shifting to a 2-post bundle would drop efficiency below Hostel Hustle.',
    },
    {
      id: 'anu',
      name: 'Hostel Hustle',
      followers: '6,20,000',
      posts: 2,
      amount: 240000,
      amountLabel: '₹2,40,000',
      low: 1.8,
      exp: 2.6,
      high: 3.5,
      lowLabel: '1.8L',
      expLabel: '2.6L',
      highLabel: '3.5L',
      risk: 'Low',
      colorClass: 'bg-sage',
      reasons: [
        'Most consistent view floor across 2-part routine + 2-week check-in.',
        'High repeat viewer trust on beginner training and affordable gear.',
        'Strong cost per expected view at ₹0.92.',
      ],
      evidence:
        'Consistent 1.2L–1.8L views per dedicated video over the past 6 months with minimal variance.',
      trust: 'Passed — steady organic comment threads',
      fit: 'Exact — hostel routine & equipment',
      topics: ['Resistance bands', 'Post-study workout', 'Small room setup'],
      change: 'Only drops if total budget falls below ₹3,00,000.',
    },
    {
      id: 'strength-shelf',
      name: 'The Strength Shelf',
      followers: '1,80,000',
      posts: 3,
      amount: 120000,
      amountLabel: '₹1,20,000',
      low: 1.1,
      exp: 1.7,
      high: 2.4,
      lowLabel: '1.1L',
      expLabel: '1.7L',
      highLabel: '2.4L',
      risk: 'Low',
      colorClass: 'bg-sage',
      reasons: [
        'Niche strength-equipment channel with high purchase-intent viewers.',
        '3-post cadence builds repeated familiarity over 3 weeks.',
        'Lowest downside variance in the ₹1,20,000 tier.',
      ],
      evidence:
        'UV-camera application tests consistently hit 55K+ views per upload regardless of algorithm swings.',
      trust: 'Passed — transparent sponsorship disclosures',
      fit: 'Exact — home gym specialist',
      topics: ['Gear safety test', 'Pull-up progressions', 'Protein bar review'],
      change:
        'Already at optimal 3-post allocation; adding a 4th post shows diminishing returns.',
    },
    {
      id: 'trail-tan',
      name: 'Outdoor Iron',
      followers: '90,000',
      posts: 3,
      amount: 120000,
      amountLabel: '₹1,20,000',
      low: 0.6,
      exp: 1.2,
      high: 2.6,
      lowLabel: '60K',
      expLabel: '1.2L',
      highLabel: '2.6L',
      risk: 'High',
      colorClass: 'bg-brick',
      reasons: [
        'Reaches outdoor athletes and weekend trainees outside studio gyms.',
        'High upside (2.6L) if travel vlog catches search traffic.',
        'Balances indoor routine creators with real-world sun exposure.',
      ],
      evidence:
        'Wide spread: 3 recent vlogs hit 20K–30K while 1 outdoor packing video reached 1.4L.',
      trust: 'Caution — inconsistent upload cadence',
      fit: 'Moderate — outdoor training angle',
      topics: ['Park workout', 'Portable gear', 'Monsoon training'],
      change:
        'First creator removed in Cautious mode or when cutting budget to ₹6,00,000.',
    },
    {
      id: 'riya',
      name: 'Campus Everyday',
      followers: '4,10,000',
      posts: 1,
      amount: 120000,
      amountLabel: '₹1,20,000',
      low: 0.7,
      exp: 1.1,
      high: 1.6,
      lowLabel: '70K',
      expLabel: '1.1L',
      highLabel: '1.6L',
      risk: 'Low',
      colorClass: 'bg-sage',
      reasons: [
        'Broad lifestyle reach among college students and young professionals.',
        'Clean, practical "day in the hostel" integration style.',
        'Reliable baseline views with low brand-safety risk.',
      ],
      evidence:
        '1.1L median views across 8 lifestyle vlogs in the last quarter.',
      trust: 'Passed — clean audience geography',
      fit: 'Good — daily campus routine',
      topics: ['20-minute workout', 'Hostel setup', 'Study break training'],
      change:
        'Removed when budget tightens to ₹6,00,000 to protect multi-post creators.',
    },
    {
      id: 'campus-kit',
      name: 'Campus Kit',
      followers: '32,000',
      posts: 3,
      amount: 36000,
      amountLabel: '₹36,000',
      low: 0.3,
      exp: 0.48,
      high: 0.7,
      lowLabel: '30K',
      expLabel: '48K',
      highLabel: '70K',
      risk: 'Medium',
      colorClass: 'bg-ochre',
      reasons: [
        'Strong college-age discovery in Tier-1 and Tier-2 hostels.',
        'Affordable 3-post series for testing student-focused fitness messaging.',
        'High comment-to-view ratio on budget-friendly workouts.',
      ],
      evidence:
        'Recent 3-part hostel fitness series averaged 16K views per video.',
      trust: 'Passed — genuine student Q&A',
      fit: 'Good — first-time hostel gym buyers',
      topics: ['College bag', 'Low-space setup', 'Budget kit'],
      change:
        'Needs clear brief guardrails so pricing claims stay accurate.',
    },
    {
      id: 'desi-routine',
      name: 'Protein Peers',
      followers: '45,000',
      posts: 3,
      amount: 36000,
      amountLabel: '₹36,000',
      low: 0.28,
      exp: 0.52,
      high: 0.88,
      lowLabel: '28K',
      expLabel: '52K',
      highLabel: '88K',
      risk: 'Medium',
      colorClass: 'bg-ochre',
      reasons: [
        'Bilingual Hindi-English delivery expands non-metro reach.',
        '3-post frequency reinforces simple, repeatable workout habits.',
        'Low fee keeps overall plan flexible.',
      ],
      evidence:
        '28K–88K range across 3-video bundles in the past 90 days.',
      trust: 'Passed — organic regional audience',
      fit: 'Good — Indian hostel fitness',
      topics: ['Protein basics', 'Hostel meals', 'Daily workout'],
      change:
        'Cut when budget drops to ₹6,00,000 in favour of higher-floor creators.',
    },
  ],
};
