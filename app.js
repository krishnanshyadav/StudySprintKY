const STORAGE_KEYS = {
  SESSIONS: 'studysprint_sessions_v2',
  GOAL: 'studysprint_weekly_goal_v2',
  EXAM: 'studysprint_exam_v2',
  PROFILE: 'studysprint_profile_v2',
  NOTES: 'studysprint_notes_v2',
  BREAK_END: 'studysprint_break_end_v2',
  GROQ_KEY: 'studysprint_groq_key_v2',
  GROQ_MODEL: 'studysprint_groq_model_v2'
};

let sessions = [];
let notes = [];
let weeklyGoalHours = 10;
let examInfo = null;
let studentProfile = null;
let subjectChartInstance = null;
let dailyChartInstance = null;
let modalMode = 'GOAL';
let coachAudience = 'student';
let storageWarned = false;
let lastFocusedElement = null;

// Focus Timer State
let timerTotalSeconds = 25 * 60;
let timerRemainingSeconds = 25 * 60;
let timerInterval = null;

// Timed 5-Min Break State (timestamp-backed to survive refresh & tab throttling)
const BREAK_DURATION_SEC = 5 * 60;
let breakRemainingSeconds = BREAK_DURATION_SEC;
let breakInterval = null;
let breakUnlocked = false;

// Breathing Guide State
let breathInterval = null;
const breathSteps = [
  'Inhale slowly (4 seconds)...',
  'Hold gently (4 seconds)...',
  'Exhale smoothly (4 seconds)...',
  'Rest before next round (4 seconds)...'
];
let breathIndex = 0;

const brainTeasers = [
  ['If a train covers 120 km in 2 hours and returns in 3 hours, what is its average speed for the round trip?', '48 km/h (240 km ÷ 5 hours)'],
  ['A number increases by 20% and then decreases by 20%. What is the net percentage change?', '-4%'],
  ['Which gas is released when a reactive metal reacts with dilute acid?', 'Hydrogen'],
  ['What is the sum of the first 20 positive odd numbers?', '400 (n² = 20²)'],
  ['Which element has the chemical symbol "W"?', 'Tungsten (Wolfram)']
];
let triviaIndex = 0;

const CRISIS_REGEX = /suicide|kill myself|end my life|self.?harm|want to die|hurt myself/i;

// ---- Utilities ----
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => t.classList.add('hidden'), 2600);
}

function safeSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {
    if (!storageWarned) {
      storageWarned = true;
      showToast('Storage unavailable — changes may not survive refresh.');
    }
  }
}

function safeRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors in restricted modes
  }
}

function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function getLocalDateStr(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDays(daysOffset) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  return getLocalDateStr(d);
}

function daysBetween(dateStrA, dateStrB) {
  const [y1, m1, d1] = dateStrA.split('-').map(Number);
  const [y2, m2, d2] = dateStrB.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

function formatReadableDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function inferSubjectFromTopic(topic, fallback = 'Science') {
  const t = String(topic || '').toLowerCase();
  if (/\b(trig|algebra|quadrat|geometry|calculus|matrix|integral|deriv|probab|percent|ratio|math|equation)\b/.test(t)) {
    return 'Maths';
  }
  if (/\b(chem|bond|acid|base|mole|organic|inorganic|periodic|titration|stoich|reaction)\b/.test(t)) {
    return 'Chemistry';
  }
  if (/\b(phys|motion|force|velocity|optics|lens|circuit|ohm|magnet|thermodynam|wave|kinematic)\b/.test(t)) {
    return 'Physics';
  }
  if (/\b(bio|cell|dna|gene|photosynth|ecolog|anatomy|evol|tissue)\b/.test(t)) {
    return 'Biology';
  }
  if (/\b(grammar|essay|comprehension|poem|literature|vocab|english)\b/.test(t)) {
    return 'English';
  }
  if (/\b(code|python|sql|html|css|js|algorithm|array|tree|computer)\b/.test(t)) {
    return 'Computer Science';
  }
  return fallback;
}

// ---- Fictional Sample Data (Riya) ----
function getFictionalSampleProfile() {
  return {
    name: 'Riya',
    classGrade: 'Class 10',
    stream: '',
    medium: 'English'
  };
}

function getFictionalSampleSessions() {
  return [
    { id: 's-1', date: shiftDays(0), subject: 'Maths', topic: 'Algebra & Quadratic Equations', minutes: 45, confidence: 3, createdAt: Date.now() - 1000 },
    { id: 's-2', date: shiftDays(-1), subject: 'English', topic: 'Grammar & Reading Practice', minutes: 40, confidence: 4, createdAt: Date.now() - 2000 },
    { id: 's-3', date: shiftDays(-2), subject: 'Maths', topic: 'Linear Equations & Graphs', minutes: 55, confidence: 3, createdAt: Date.now() - 3000 },
    { id: 's-4', date: shiftDays(-4), subject: 'Science', topic: 'Chemical Reactions & Equations', minutes: 40, confidence: 2, createdAt: Date.now() - 4000 }
  ];
}

function getFictionalSampleNotes() {
  return [
    { id: 'n-1', text: 'Revise Science chemical equation balancing + 15 mixed MCQs', color: 'amber' },
    { id: 'n-2', text: 'Check quadratic formula discriminant cases before mock test', color: 'blue' }
  ];
}

// ---- State Load & Save ----
function saveSessions() {
  safeSet(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
}

function saveNotes() {
  safeSet(STORAGE_KEYS.NOTES, JSON.stringify(notes));
}

function loadState() {
  const rawSessions = localStorage.getItem(STORAGE_KEYS.SESSIONS);
  const parsedSessions = safeParseJson(rawSessions, null);
  sessions = Array.isArray(parsedSessions) ? parsedSessions : getFictionalSampleSessions();
  if (!Array.isArray(parsedSessions)) saveSessions();

  const rawNotes = localStorage.getItem(STORAGE_KEYS.NOTES);
  const parsedNotes = safeParseJson(rawNotes, null);
  notes = Array.isArray(parsedNotes) ? parsedNotes : getFictionalSampleNotes();
  if (!Array.isArray(parsedNotes)) saveNotes();

  const rawGoal = Number(localStorage.getItem(STORAGE_KEYS.GOAL));
  weeklyGoalHours = rawGoal > 0 && rawGoal <= 120 ? rawGoal : 10;

  const rawExam = localStorage.getItem(STORAGE_KEYS.EXAM);
  if (rawExam) {
    examInfo = safeParseJson(rawExam, { name: 'Science Unit Test', date: shiftDays(9) });
  } else {
    examInfo = { name: 'Science Unit Test', date: shiftDays(9) };
    safeSet(STORAGE_KEYS.EXAM, JSON.stringify(examInfo));
  }

  const rawProfile = localStorage.getItem(STORAGE_KEYS.PROFILE);
  studentProfile = rawProfile ? safeParseJson(rawProfile, null) : null;

  const savedModel = localStorage.getItem(STORAGE_KEYS.GROQ_MODEL);
  if (savedModel) document.getElementById('groqModelSelect').value = savedModel;
}

function updateGroqKeyStatus() {
  const statusEl = document.getElementById('apiKeyStatus');
  const clearBtn = document.getElementById('clearApiKeyBtn');
  const hasKey = Boolean(localStorage.getItem(STORAGE_KEYS.GROQ_KEY));
  statusEl.textContent = hasKey ? 'Groq API key saved locally in this browser.' : 'Using offline local study coach.';
  clearBtn.classList.toggle('hidden', !hasKey);
}

// ---- Onboarding & Profile ----
function renderProfileHeader() {
  const pill = document.getElementById('studentPill');
  const sub = document.getElementById('studentMetaSubtitle');

  if (!studentProfile) {
    pill.textContent = 'Guest / Sample';
    sub.textContent = 'Smart Study Planner • Click Profile to personalize';
    return;
  }

  pill.textContent = `Hi, ${studentProfile.name}`;
  const trackText = studentProfile.stream
    ? `${studentProfile.classGrade} (${studentProfile.stream})`
    : studentProfile.classGrade;
  sub.textContent = `${trackText} • ${studentProfile.medium} Medium`;
}

function toggleStreamField() {
  const cls = document.getElementById('profileClass').value;
  const needsStream = cls === 'Class 11' || cls === 'Class 12' || cls === 'Dropper / Target Prep';
  document.getElementById('streamGroup').classList.toggle('hidden', !needsStream);
}

function openOnboardingModal() {
  lastFocusedElement = document.activeElement;
  const modal = document.getElementById('onboardingModal');
  document.getElementById('onboardingError').classList.add('hidden');

  if (studentProfile) {
    document.getElementById('profileName').value = studentProfile.name || '';
    document.getElementById('profileClass').value = studentProfile.classGrade || '';
    document.getElementById('profileStream').value = studentProfile.stream || 'PCM';
    document.getElementById('profileMedium').value = studentProfile.medium || 'English';
  }
  toggleStreamField();
  document.getElementById('closeProfileBtn').classList.toggle('hidden', !studentProfile);
  document.getElementById('useSampleProfileBtn').classList.toggle('hidden', Boolean(studentProfile));
  modal.classList.remove('hidden');
  document.getElementById('profileName').focus();
}

function closeOnboardingModal() {
  document.getElementById('onboardingModal').classList.add('hidden');
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
}

// ---- Rolling 7-Day Window & Analytics ----
function getLast7DaysSessions() {
  const cutoff = shiftDays(-6);
  const today = getLocalDateStr();
  return sessions.filter((s) => s.date >= cutoff && s.date <= today);
}

function computeAnalytics() {
  const recentSessions = getLast7DaysSessions();
  const totalMinutes7d = recentSessions.reduce((acc, s) => acc + Number(s.minutes), 0);
  const totalHours7d = totalMinutes7d / 60;

  const subjectMinutesMap = {};
  recentSessions.forEach((s) => {
    subjectMinutesMap[s.subject] = (subjectMinutesMap[s.subject] || 0) + Number(s.minutes);
  });

  const confStats = {};
  sessions.forEach((s) => {
    if (!confStats[s.subject]) confStats[s.subject] = { sum: 0, count: 0 };
    confStats[s.subject].sum += Number(s.confidence);
    confStats[s.subject].count += 1;
  });

  let weakestSubject = null;
  let lowestAvg = Infinity;
  Object.entries(confStats).forEach(([subj, stat]) => {
    const avg = stat.sum / stat.count;
    if (avg < lowestAvg) {
      lowestAvg = avg;
      weakestSubject = { subject: subj, avg: avg.toFixed(1), count: stat.count };
    }
  });

  const lastStudiedMap = {};
  sessions.forEach((s) => {
    if (!lastStudiedMap[s.subject] || s.date > lastStudiedMap[s.subject]) {
      lastStudiedMap[s.subject] = s.date;
    }
  });

  const avgMinutes =
    sessions.length > 0
      ? Math.round(sessions.reduce((sum, s) => sum + Number(s.minutes), 0) / sessions.length)
      : 0;
  const avgConfidence =
    sessions.length > 0
      ? (sessions.reduce((sum, s) => sum + Number(s.confidence), 0) / sessions.length).toFixed(1)
      : '0.0';

  const uniqueDates = [...new Set(sessions.map((s) => s.date))].sort().reverse();
  let streak = 0;
  if (uniqueDates.length > 0) {
    const today = getLocalDateStr();
    const yesterday = shiftDays(-1);
    if (uniqueDates[0] === today || uniqueDates[0] === yesterday) {
      streak = 1;
      for (let i = 1; i < uniqueDates.length; i++) {
        if (daysBetween(uniqueDates[i], uniqueDates[i - 1]) === 1) streak++;
        else break;
      }
    }
  }

  return {
    totalMinutes7d,
    totalHours7d,
    subjectMinutesMap,
    weakestSubject,
    lastStudiedMap,
    avgMinutes,
    avgConfidence,
    streak
  };
}

// ---- F6: Smart Alerts ----
function renderSmartAlerts(analytics) {
  const container = document.getElementById('smartAlertsList');
  const alerts = [];
  const today = getLocalDateStr();

  const cg = studentProfile?.classGrade || 'Class 10';
  const senior = ['Class 11', 'Class 12', 'Dropper / Target Prep'].includes(cg);
  const streamSubjects = {
    PCM: ['Physics', 'Chemistry', 'Maths'],
    PCB: ['Physics', 'Chemistry', 'Biology'],
    PCMB: ['Physics', 'Chemistry', 'Maths', 'Biology']
  };
  const defaults = senior ? streamSubjects[studentProfile?.stream] || [] : ['Science'];
  const trackedSubjects = new Set([...defaults, ...Object.keys(analytics.lastStudiedMap)]);
  let foundNeglected = false;

  trackedSubjects.forEach((subj) => {
    const lastDate = analytics.lastStudiedMap[subj];
    if (!lastDate) {
      alerts.push({ type: 'warning', icon: '⏰', text: `You haven’t logged any ${subj} sessions yet. Time to revise it!` });
      foundNeglected = true;
    } else {
      const gap = daysBetween(lastDate, today);
      if (gap >= 3) {
        alerts.push({ type: 'warning', icon: '⏰', text: `You haven’t studied ${subj} for ${gap} days. Time to revise it!` });
        foundNeglected = true;
      }
    }
  });

  if (!foundNeglected && sessions.length > 0) {
    alerts.push({ type: 'success', icon: '✅', text: 'All tracked subjects have been revised within the last 3 days.' });
  }

  const remaining = weeklyGoalHours - analytics.totalHours7d;
  if (remaining > 0.05) {
    const formatted = Number.isInteger(remaining) ? remaining : remaining.toFixed(1);
    alerts.push({ type: 'info', icon: '🎯', text: `You’re ${formatted} ${Number(formatted) === 1 ? 'hour' : 'hours'} short of this week’s ${weeklyGoalHours}h target.` });
  } else {
    alerts.push({ type: 'success', icon: '🏆', text: `Weekly target achieved! You logged ${analytics.totalHours7d.toFixed(1)} hours in the last 7 days.` });
  }

  if (examInfo && examInfo.date) {
    const left = daysBetween(today, examInfo.date);
    if (left === 0) {
      alerts.push({ type: 'warning', icon: '📝', text: `${examInfo.name} is today. You’ve got this!` });
    } else if (left > 0 && left <= 14) {
      const perDay = Math.max(0.5, weeklyGoalHours / 7).toFixed(1);
      alerts.push({
        type: left <= 3 ? 'warning' : 'info',
        icon: '📝',
        text: `${examInfo.name} is in ${left} day${left === 1 ? '' : 's'}. Aim for about ${perDay}h of revision a day.`
      });
    }
  }

  container.innerHTML = alerts
    .map((a) => `<div class="alert-item alert-${a.type}"><span aria-hidden="true">${a.icon}</span><span>${escapeHtml(a.text)}</span></div>`)
    .join('');
}

// ---- F5: Dashboard & Charts ----
function renderDashboard(analytics) {
  document.getElementById('totalHoursWeek').textContent = `${analytics.totalHours7d.toFixed(1)} hrs`;
  document.getElementById('totalMinutesWeek').textContent = `${analytics.totalMinutes7d} minutes logged`;
  document.getElementById('goalHoursDisplay').textContent = weeklyGoalHours;
  document.getElementById('streakCount').textContent = analytics.streak;

  const pct = Math.min(100, Math.round((analytics.totalHours7d / weeklyGoalHours) * 100));
  document.getElementById('goalProgressBar').style.width = `${pct}%`;
  document.getElementById('goalProgressWrap').setAttribute('aria-valuenow', String(pct));
  document.getElementById('goalProgressPct').textContent = `${pct}%`;

  const weakEl = document.getElementById('weakestSubject');
  const weakDetailEl = document.getElementById('weakestSubjectDetail');
  if (analytics.weakestSubject) {
    weakEl.textContent = analytics.weakestSubject.subject;
    weakDetailEl.textContent = `Avg confidence: ${analytics.weakestSubject.avg} / 5`;
  } else {
    weakEl.textContent = '—';
    weakDetailEl.textContent = 'Log sessions to analyze';
  }

  const examDaysEl = document.getElementById('examDaysDisplay');
  const examNameEl = document.getElementById('examNameDisplay');
  if (examInfo && examInfo.date) {
    const diff = daysBetween(getLocalDateStr(), examInfo.date);
    if (diff > 0) {
      examDaysEl.textContent = `${diff} day${diff === 1 ? '' : 's'}`;
      examNameEl.textContent = `${examInfo.name} (${formatReadableDate(examInfo.date)})`;
    } else if (diff === 0) {
      examDaysEl.textContent = 'Today!';
      examNameEl.textContent = examInfo.name;
    } else {
      examDaysEl.textContent = 'Completed';
      examNameEl.textContent = examInfo.name;
    }
  } else {
    examDaysEl.textContent = '—';
    examNameEl.textContent = 'No upcoming exam set';
  }

  renderSubjectChart(analytics.subjectMinutesMap);
  renderDailyChart();
}

function renderSubjectChart(subjectMinutesMap) {
  const cv = document.getElementById('subjectChart');
  if (!cv) return;
  if (typeof Chart === 'undefined') {
    cv.parentElement.innerHTML = '<div class="empty-state">Chart library failed to load. Check your connection and refresh.</div>';
    return;
  }

  const labels = Object.keys(subjectMinutesMap);
  const dataHours = labels.map((subj) => Number((subjectMinutesMap[subj] / 60).toFixed(2)));
  const colors = ['#f2b134', '#7cc6a4', '#e4572e', '#6fa8dc', '#c9a0dc', '#e8d9a0'];

  if (subjectChartInstance) subjectChartInstance.destroy();
  subjectChartInstance = new Chart(cv.getContext('2d'), {
    type: 'bar',
    data: {
      labels: labels.length ? labels : ['No logs in last 7 days'],
      datasets: [{
        label: 'Hours Studied (Last 7 Days)',
        data: dataHours.length ? dataHours : [0],
        backgroundColor: labels.length ? labels.map((_, i) => colors[i % colors.length]) : ['#3d392d'],
        borderRadius: 8,
        maxBarThickness: 48
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#d9d3c0' }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: '#a39d8a', callback: (val) => `${val}h` }, grid: { color: 'rgba(244, 239, 227, 0.1)' } }
      }
    }
  });
}

function renderDailyChart() {
  const cv = document.getElementById('dailyChart');
  if (!cv || typeof Chart === 'undefined') return;

  const days = [...Array(7)].map((_, i) => shiftDays(i - 6));
  const data = days.map((d) =>
    Number((sessions.filter((s) => s.date === d).reduce((a, s) => a + Number(s.minutes), 0) / 60).toFixed(2))
  );

  if (dailyChartInstance) dailyChartInstance.destroy();
  dailyChartInstance = new Chart(cv.getContext('2d'), {
    type: 'line',
    data: {
      labels: days.map((d) => formatReadableDate(d).slice(0, 6)),
      datasets: [{
        label: 'Hours',
        data,
        borderColor: '#f2b134',
        backgroundColor: 'rgba(242, 177, 52, 0.15)',
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#d9d3c0' }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: '#a39d8a', callback: (v) => `${v}h` }, grid: { color: 'rgba(244, 239, 227, 0.1)' } }
      }
    }
  });
}

// ---- Adaptive Study Coach (Local + Optional Groq) ----
function buildLocalCoachHtml(analytics, audience, deepMode) {
  const remainingHours = Math.max(0, weeklyGoalHours - analytics.totalHours7d).toFixed(1);
  const weakName = analytics.weakestSubject ? analytics.weakestSubject.subject : 'your lowest-confidence topic';
  const weakAvg = analytics.weakestSubject ? analytics.weakestSubject.avg : '—';
  const studentName = studentProfile?.name || 'the student';

  if (audience === 'parent') {
    const parentBullets = [
      `<b>Consistency Snapshot:</b> ${escapeHtml(studentName)} has studied <b>${analytics.totalHours7d.toFixed(1)} hrs</b> out of a <b>${weeklyGoalHours}h</b> weekly goal across sessions averaging <b>${analytics.avgMinutes} mins</b>.`,
      `<b>Supportive Tip:</b> Encourage short, distraction-free revision blocks on <b>${escapeHtml(weakName)}</b> rather than long marathon cramming, and celebrate steady daily streaks.`
    ];
    return `<p><b>Parent Progress Guidance</b></p><ul>${parentBullets.map((b) => `<li>${b}</li>`).join('')}</ul>`;
  }

  const studentBullets = [
    `<b>Pattern &amp; Focus:</b> Avg session is <b>${analytics.avgMinutes} mins</b> with <b>${analytics.avgConfidence}/5</b> average confidence and a <b>${analytics.streak}-day</b> streak.`,
    `<b>Next Priority:</b> Revise <b>${escapeHtml(weakName)}</b> (confidence ${weakAvg}/5) and log <b>${remainingHours}h</b> more to reach your ${weeklyGoalHours}h weekly target.`
  ];
  if (deepMode) {
    studentBullets.push(
      `<b>Deep Learning Breakdown:</b> (1) Re-derive core definitions/formulas from memory without notes; (2) Solve 3 mixed-difficulty questions; (3) Write a 2-sentence summary of what caused any mistake.`
    );
  }
  return `<p><b>${deepMode ? 'Deep Learning Coach' : 'Student Habit Coach'}</b></p><ul>${studentBullets.map((b) => `<li>${b}</li>`).join('')}</ul>`;
}

async function renderCoachAndParentInsights(analytics, useAI = false) {
  const studentOut = document.getElementById('aiCoachOutput');
  const parentOut = document.getElementById('parentInsightsBox');
  const deepMode = document.getElementById('deepLearningToggle').checked;
  const apiKey = localStorage.getItem(STORAGE_KEYS.GROQ_KEY);
  const model = document.getElementById('groqModelSelect').value || 'openai/gpt-oss-20b';

  studentOut.innerHTML = buildLocalCoachHtml(analytics, coachAudience, deepMode);
  parentOut.innerHTML = buildLocalCoachHtml(analytics, 'parent', false);

  if (useAI && apiKey && sessions.length > 0) {
    const activeTarget = studentOut;
    const localHtml = activeTarget.innerHTML;
    const fail = () => {
      activeTarget.innerHTML = `${localHtml}<p class="small-hint">Groq request failed — showing local insights.</p>`;
    };
    activeTarget.innerHTML += `<p class="small-hint">Querying Groq (${escapeHtml(model)})...</p>`;

    const remainingHours = Math.max(0, weeklyGoalHours - analytics.totalHours7d).toFixed(1);
    const weakName = analytics.weakestSubject ? analytics.weakestSubject.subject : 'your lowest-confidence topic';
    const weakAvg = analytics.weakestSubject ? analytics.weakestSubject.avg : '—';
    const studentName = studentProfile?.name || 'the student';
    const compactLogs = sessions.slice(-6).map((s) => `${s.date}:${s.subject}(${s.minutes}m,conf ${s.confidence}/5)`).join(', ');

    const prompt =
      coachAudience === 'parent'
        ? `You are a supportive study advisor speaking to a parent about student "${studentName}". Logs: [${compactLogs}]. Weekly goal: ${weeklyGoalHours}h, studied 7d: ${analytics.totalHours7d.toFixed(1)}h, weakest: ${weakName} (${weakAvg}/5), avg session: ${analytics.avgMinutes}m. Give 2 practical, encouraging tips for the parent in under 65 words.`
        : `You are a practical study coach for student "${studentName}". Logs: [${compactLogs}]. Goal: ${weeklyGoalHours}h/wk, remaining: ${remainingHours}h, weakest: ${weakName} (${weakAvg}/5), avg session: ${analytics.avgMinutes}m. ${deepMode ? 'Include a step-by-step deep learning breakdown and 1 active-recall check question.' : 'Give 2 concise habit & revision steps.'} Keep under 85 words.`;

    try {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.4,
          max_tokens: 900,
          reasoning_effort: 'low'
        })
      });

      if (!resp.ok) return fail();
      const data = await resp.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (text) {
        const html = `<p><b>Groq (${escapeHtml(model)}) — ${coachAudience === 'parent' ? 'Parent Note' : 'Study Plan'}:</b></p><p>${escapeHtml(text)}</p>`;
        activeTarget.innerHTML = html;
        if (coachAudience === 'parent') parentOut.innerHTML = html;
      } else {
        fail();
      }
    } catch {
      fail();
    }
  }
}

// ---- Sticky Notes (Event Delegated) ----
function renderStickyNotes() {
  const grid = document.getElementById('stickyNotesGrid');
  if (!notes.length) {
    grid.innerHTML = '<div class="empty-state">No sticky notes yet. Add a quick formula or revision reminder above.</div>';
    return;
  }

  grid.innerHTML = notes
    .map(
      (n) => `
      <div class="sticky-note sticky-${escapeHtml(n.color || 'amber')}">
        <div class="sticky-text">${escapeHtml(n.text)}</div>
        <div class="sticky-footer">
          <span class="small-hint">Pinned Note</span>
          <button type="button" class="btn btn-ghost btn-sm" data-delete-note="${escapeHtml(n.id)}" aria-label="Delete note">Delete</button>
        </div>
      </div>`
    )
    .join('');
}

// ---- F2 & F4: History + Search & Filter ----
function populateSubjectFilter() {
  const select = document.getElementById('filterSubject');
  const current = select.value;
  const subjects = [...new Set(sessions.map((s) => s.subject))].sort();
  select.innerHTML =
    '<option value="ALL">All Subjects</option>' +
    subjects.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  if (subjects.includes(current)) select.value = current;
}

function renderHistory() {
  const listEl = document.getElementById('historyList');
  const countEl = document.getElementById('historyCountLabel');

  const query = document.getElementById('searchInput').value.trim().toLowerCase();
  const subjectFilter = document.getElementById('filterSubject').value;
  const rangeFilter = document.getElementById('filterRange').value;
  const fromDate = document.getElementById('filterFromDate').value;
  const toDate = document.getElementById('filterToDate').value;

  const sorted = [...sessions].sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : (b.createdAt || 0) - (a.createdAt || 0)));

  const filtered = sorted.filter((s) => {
    if (subjectFilter !== 'ALL' && s.subject !== subjectFilter) return false;
    if (rangeFilter === 'CUSTOM') {
      if (fromDate && s.date < fromDate) return false;
      if (toDate && s.date > toDate) return false;
    } else if (rangeFilter !== 'ALL') {
      const cutoff = shiftDays(-(Number(rangeFilter) - 1));
      if (s.date < cutoff) return false;
    }
    if (query) {
      const hay = `${s.subject} ${s.topic || ''} ${s.date}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  countEl.textContent = `Showing ${filtered.length} of ${sessions.length} session${sessions.length === 1 ? '' : 's'}`;

  if (!filtered.length) {
    listEl.innerHTML = '<div class="empty-state">No matching study sessions found.</div>';
    return;
  }

  listEl.innerHTML = filtered
    .map((s) => {
      const confClass = s.confidence <= 2 ? 'conf-low' : s.confidence === 3 ? 'conf-mid' : 'conf-high';
      return `
      <div class="history-item">
        <div class="history-main">
          <div class="history-title-row">
            <span class="subject-tag">${escapeHtml(s.subject)}</span>
            <span class="topic-text">${escapeHtml(s.topic || 'General Revision')}</span>
          </div>
          <div class="history-meta">
            <span>📅 ${formatReadableDate(s.date)}</span>
            <span>⏱️ ${s.minutes} mins</span>
            <span class="conf-badge ${confClass}">Confidence: ${s.confidence}/5</span>
          </div>
        </div>
        <div class="history-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-edit-session="${escapeHtml(s.id)}">Edit</button>
          <button type="button" class="btn btn-ghost btn-sm" data-delete-session="${escapeHtml(s.id)}">Delete</button>
        </div>
      </div>`;
    })
    .join('');
}

// ---- F1 & F3: Add, Edit, Delete & Strict Validation ----
function showFormError(msg) {
  const errEl = document.getElementById('formError');
  errEl.textContent = msg;
  errEl.classList.remove('hidden');
}

function setConfidenceUI(val) {
  document.getElementById('sessionConfidence').value = val;
  document.querySelectorAll('.conf-btn').forEach((btn) => {
    const isActive = Number(btn.dataset.val) === Number(val);
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', String(isActive));
  });
}

function resetForm() {
  const today = getLocalDateStr();
  document.getElementById('editSessionId').value = '';
  document.getElementById('sessionDate').value = today;
  document.getElementById('sessionDate').max = today;
  document.getElementById('sessionSubject').value = '';
  document.getElementById('customSubjectGroup').classList.add('hidden');
  document.getElementById('customSubjectInput').value = '';
  document.getElementById('sessionTopic').value = '';
  document.getElementById('sessionMinutes').value = '';
  setConfidenceUI(3);
  document.getElementById('formError').classList.add('hidden');
  document.getElementById('formTitle').textContent = 'Log Study Session';
  document.getElementById('submitBtn').textContent = 'Add Study Session';
  document.getElementById('cancelEditBtn').classList.add('hidden');
}

function handleFormSubmit(e) {
  e.preventDefault();
  document.getElementById('formError').classList.add('hidden');

  const editId = document.getElementById('editSessionId').value;
  const dateVal = document.getElementById('sessionDate').value;
  const subjSelect = document.getElementById('sessionSubject').value;
  const customSubj = document.getElementById('customSubjectInput').value.trim();
  const topic = document.getElementById('sessionTopic').value.trim();
  const minutesRaw = document.getElementById('sessionMinutes').value;
  const confidence = Number(document.getElementById('sessionConfidence').value);

  const rawSubject = subjSelect === 'Custom' ? customSubj.replace(/\s+/g, ' ') : subjSelect;
  const subject = [...new Set(sessions.map((s) => s.subject))].find((x) => x.toLowerCase() === rawSubject.toLowerCase()) || rawSubject;
  const minutes = Number(minutesRaw);
  const today = getLocalDateStr();

  if (!dateVal) return showFormError('Please select a study date.');
  if (dateVal > today) return showFormError('Study date cannot be in the future.');
  if (dateVal < '2020-01-01') return showFormError('Please enter a valid recent date.');
  if (!subject) return showFormError('Please choose or enter a subject.');
  if (!minutesRaw || isNaN(minutes) || minutes <= 0 || !Number.isFinite(minutes)) return showFormError('Minutes studied must be a positive number greater than 0.');
  if (minutes > 1440) return showFormError('Minutes studied cannot exceed 1440 in a single entry.');
  if (Math.round(minutes) < 1) return showFormError('Minutes studied must be at least 1.');
  if (![1, 2, 3, 4, 5].includes(confidence)) return showFormError('Confidence must be between 1 and 5.');

  const roundedMinutes = Math.round(minutes);

  if (editId) {
    const idx = sessions.findIndex((s) => s.id === editId);
    if (idx !== -1) sessions[idx] = { ...sessions[idx], date: dateVal, subject, topic, minutes: roundedMinutes, confidence };
    resetForm();
    showToast('Session updated.');
  } else {
    sessions.push({
      id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: dateVal,
      subject,
      topic,
      minutes: roundedMinutes,
      confidence,
      createdAt: Date.now()
    });
    document.getElementById('sessionTopic').value = '';
    document.getElementById('sessionMinutes').value = '';
    showToast(`+${roundedMinutes + 10} XP — nice work!`);
  }

  saveSessions();
  refreshAll();
}

function startEditSession(id) {
  const s = sessions.find((item) => item.id === id);
  if (!s) return;

  document.getElementById('editSessionId').value = s.id;
  document.getElementById('sessionDate').value = s.date;

  const subjSelect = document.getElementById('sessionSubject');
  const exists = [...subjSelect.options].some((o) => o.value === s.subject);
  if (exists) {
    subjSelect.value = s.subject;
    document.getElementById('customSubjectGroup').classList.add('hidden');
    document.getElementById('customSubjectInput').value = '';
  } else {
    subjSelect.value = 'Custom';
    document.getElementById('customSubjectGroup').classList.remove('hidden');
    document.getElementById('customSubjectInput').value = s.subject;
  }

  document.getElementById('sessionTopic').value = s.topic || '';
  document.getElementById('sessionMinutes').value = s.minutes;
  setConfidenceUI(s.confidence);

  document.getElementById('formTitle').textContent = 'Edit Study Session';
  document.getElementById('submitBtn').textContent = 'Save Changes';
  document.getElementById('cancelEditBtn').classList.remove('hidden');
  document.getElementById('formSection').scrollIntoView({ behavior: 'smooth' });
}

function deleteSession(id) {
  if (!confirm('Delete this study session?')) return;
  sessions = sessions.filter((s) => s.id !== id);
  if (document.getElementById('editSessionId').value === id) resetForm();
  saveSessions();
  refreshAll();
  showToast('Session deleted.');
}

// ---- Navigation Tabs ----
function switchView(viewId) {
  document.querySelectorAll('.view-panel').forEach((p) => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach((b) => {
    const isActive = b.dataset.view === viewId;
    b.classList.toggle('active', isActive);
    if (isActive) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  document.getElementById(viewId).classList.add('active');

  if (viewId === 'parentView') renderParentView();
  if (viewId === 'hubsView') {
    renderSuggestionChips();
    loadHubViewport();
  }
}

// ---- In-App Books & Video Hub ----
function renderSuggestionChips() {
  const analytics = computeAnalytics();
  const weak = analytics.weakestSubject?.subject || 'Science';
  const clsText = studentProfile?.classGrade || 'Class 10';
  const suggestions = [
    `${clsText} ${weak} one shot`,
    `${clsText} Maths algebra full lecture`,
    `NCERT ${clsText} Science revision`
  ];

  document.getElementById('videoSuggestionsRow').innerHTML = suggestions
    .map((q) => `<button type="button" class="chip" data-q="${escapeHtml(q)}">${escapeHtml(q)}</button>`)
    .join('');
}

function renderVideoCards(topic, clsText, medText, subject) {
  const box = document.getElementById('videoCards');
  if (!topic) {
    box.innerHTML = '';
    return;
  }
  const base = `${clsText} ${topic}`;
  const items = [
    ['⚡ One-shot revision', 'Physics Wallah', `${base} one shot Physics Wallah`],
    ['🎓 Full lecture', 'Vedantu', `${base} full chapter lecture Vedantu ${medText}`],
    ['📝 Practice & important Qs', 'Magnet Brains', `${base} important questions solved Magnet Brains`],
    ['🧠 Concept in a nutshell', 'Khan Academy', `${base} concept explained Khan Academy`]
  ];
  box.innerHTML = items
    .map(
      ([title, ch, q]) => `
    <div class="video-card">
      <div class="video-title">${title}</div>
      <div class="small-hint">${escapeHtml(topic)} · ${escapeHtml(ch)}</div>
      <div class="video-actions">
        <a class="btn btn-primary btn-sm" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}">▶ Watch</a>
        <button type="button" class="btn btn-secondary btn-sm" data-log-subject="${escapeHtml(subject)}" data-log-topic="${escapeHtml(topic)}">Log it</button>
      </div>
    </div>`
    )
    .join('');
}

function loadHubViewport() {
  const mode = document.getElementById('hubSourceType').value;
  const rawTopic = document.getElementById('hubSubject').value.trim();
  const format = document.getElementById('hubFormat').value;
  const clsText = studentProfile?.classGrade || 'Class 10';
  const medText = studentProfile?.medium || 'English';
  const weakSub = computeAnalytics().weakestSubject?.subject || 'Science';
  const inferredSubject = inferSubjectFromTopic(rawTopic, weakSub);

  const fallback = document.getElementById('viewerFallbackBanner');
  const fallbackGuide = document.getElementById('fallbackStudyGuide');
  const statusEl = document.getElementById('viewerStatusLabel');
  const extLink = document.getElementById('viewerExternalLink');

  let targetUrl = 'https://epathshala.ncert.gov.in/';
  let guideSummary = '';

  if (mode === 'ncert') {
    targetUrl = 'https://ncert.nic.in/textbook.php';
    guideSummary = `Selected: <b>NCERT Textbooks</b> for <b>${escapeHtml(clsText)}</b> (${escapeHtml(medText)} medium)${rawTopic ? ` — Topic: <b>${escapeHtml(rawTopic)}</b>` : ''}. Step 1: Open textbook PDF; Step 2: Read solved examples; Step 3: Log a confidence-rated session in StudySprint.`;
  } else if (mode === 'epathshala') {
    targetUrl = 'https://epathshala.ncert.gov.in/';
    guideSummary = `Selected: <b>ePathshala</b> for <b>${escapeHtml(clsText)}</b> (${escapeHtml(medText)} medium)${rawTopic ? ` — Topic: <b>${escapeHtml(rawTopic)}</b>` : ''}. Open the portal in a new tab, read the chapter, then log your minutes here.`;
  } else {
    const searchQuery = `${clsText} ${medText} ${rawTopic || weakSub} ${format}`.trim();
    targetUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
    guideSummary = `Preference Queue Ready: <b>${escapeHtml(searchQuery)}</b>. Recommended flow: Watch 15–20m segment → Pause &amp; test yourself without looking → Log minutes &amp; confidence in Planner.`;
  }

  extLink.href = targetUrl;
  statusEl.textContent = 'Guide ready — open the resource in a new tab';
  fallbackGuide.innerHTML = guideSummary;
  fallback.classList.remove('hidden');
  renderVideoCards(mode === 'video' ? rawTopic || weakSub : '', clsText, medText, inferredSubject);
}

function logFromVideo(subject, topic) {
  switchView('plannerView');
  const sel = document.getElementById('sessionSubject');
  if ([...sel.options].some((o) => o.value === subject)) {
    sel.value = subject;
    document.getElementById('customSubjectGroup').classList.add('hidden');
    document.getElementById('customSubjectInput').value = '';
  } else {
    sel.value = 'Custom';
    document.getElementById('customSubjectGroup').classList.remove('hidden');
    document.getElementById('customSubjectInput').value = subject;
  }
  document.getElementById('sessionTopic').value = topic;
  document.getElementById('formSection').scrollIntoView({ behavior: 'smooth' });
  document.getElementById('sessionMinutes').focus();
}

// ---- Talkable Study Coach ----
const chatHistory = [];

function renderChat() {
  const el = document.getElementById('chatLog');
  el.innerHTML = chatHistory
    .map((m) => `<div class="chat-msg chat-${escapeHtml(m.role)}">${escapeHtml(m.content)}</div>`)
    .join('');
  el.scrollTop = el.scrollHeight;
}

function localChatReply(q, a) {
  const t = q.toLowerCase();
  const name = studentProfile?.name || '';
  if (CRISIS_REGEX.test(t)) {
    return "I'm really glad you told me. You matter way more than any exam. Please talk to someone you trust right now — a parent, teacher or friend. In India you can call Tele-MANAS for free at 14416 or 1800-891-4416, any time. If you're in danger, call 112. I'm here with you too.";
  }
  const today = getLocalDateStr();
  const weak = a.weakestSubject?.subject;
  const gaps = Object.entries(a.lastStudiedMap)
    .map(([s, d]) => [s, daysBetween(d, today)])
    .sort((x, y) => y[1] - x[1]);
  const left = Math.max(0, weeklyGoalHours - a.totalHours7d);

  if (/^(hi|hello|hey|yo|hii+)\b/.test(t)) return `Hey${name ? ' ' + name : ''}! Ask me what to study today, how your week is going, or for video ideas.`;
  if (/stress|tired|overwhelm|anxious|burn|sad|panic|scared|demotivat|lazy|give up/.test(t)) return "That's totally normal — exams are a lot. Do one tiny thing: 15 minutes on one chapter, then a proper break. Try box breathing in the Mind Reset tab. Small steps still count.";
  if (/exam|test/.test(t)) {
    if (!examInfo?.date) return 'Set your exam date with "Set Exam" on the dashboard and I will help you plan backwards.';
    const d = daysBetween(today, examInfo.date);
    return d < 0
      ? `${examInfo.name} is done. Nice work!`
      : `${examInfo.name} is in ${d} day${d === 1 ? '' : 's'}. ${weak ? `Prioritise ${weak} (avg confidence ${a.weakestSubject.avg}/5)` : 'Log sessions so I can spot weak areas'} and aim for about ${Math.max(0.5, weeklyGoalHours / 7).toFixed(1)}h a day.`;
  }
  if (/weak|worst|struggl|low conf/.test(t)) return weak ? `${weak} is your weakest right now (avg confidence ${a.weakestSubject.avg}/5 over ${a.weakestSubject.count} session${a.weakestSubject.count === 1 ? '' : 's'}). Try 20 mins of practice questions, then re-rate your confidence.` : 'Log a few sessions with confidence ratings and I can tell you what is weakest.';
  if (/goal|target|hours|week|progress/.test(t)) return left > 0 ? `You've done ${a.totalHours7d.toFixed(1)}h of ${weeklyGoalHours}h in the last 7 days — ${left.toFixed(1)}h to go. That's about ${(left / 3).toFixed(1)}h a day for 3 days.` : `Goal smashed! ${a.totalHours7d.toFixed(1)}h this week. Keep the streak going.`;
  if (/streak/.test(t)) return a.streak ? `You're on a ${a.streak}-day streak. Log something today to keep it alive.` : 'No active streak yet. One session today starts it!';
  if (/video|watch|lecture|one shot|youtube|yt/.test(t)) return `Open Books & Videos — I'll line up one-shots, lectures and practice for ${weak || 'Science'}. Watch 15–20 mins, then hit "Log it".`;
  if (/today|plan|study|start|what should|revise|next/.test(t)) {
    const neglected = gaps.find(([, g]) => g >= 3);
    const parts = [];
    if (neglected) parts.push(`${neglected[0]} hasn't been touched for ${neglected[1]} days — start there for 25 mins`);
    if (weak && (!neglected || neglected[0] !== weak)) parts.push(`then 20 mins of ${weak} practice`);
    if (!parts.length) parts.push('pick any subject and do a 25-min focus sprint');
    return `Plan for today: ${parts.join(', ')}. Log it after so your XP and streak update!`;
  }
  return 'I can help with: what to study today, your weekly goal, weak subjects, exam planning, video ideas, or feeling stressed. What do you want to know?';
}

async function sendChat(raw) {
  const text = raw.trim();
  if (!text) return;
  chatHistory.push({ role: 'user', content: text });
  const analytics = computeAnalytics();
  const bot = { role: 'assistant', content: '…' };
  chatHistory.push(bot);
  renderChat();

  const crisis = CRISIS_REGEX.test(text);
  const key = localStorage.getItem(STORAGE_KEYS.GROQ_KEY);
  let reply = null;

  if (key && !crisis) {
    const model = document.getElementById('groqModelSelect').value || 'openai/gpt-oss-20b';
    const logs = sessions.slice(-8).map((s) => `${s.date}:${s.subject}(${s.minutes}m,conf ${s.confidence}/5)`).join(', ');
    const system = `You are a friendly, concise study coach for a school student${studentProfile?.name ? ' named ' + studentProfile.name : ''} (${studentProfile?.classGrade || 'school'}). Data: goal ${weeklyGoalHours}h/week, studied ${analytics.totalHours7d.toFixed(1)}h in last 7 days, weakest subject ${analytics.weakestSubject?.subject || 'unknown'}, streak ${analytics.streak} days, exam ${examInfo ? examInfo.name + ' on ' + examInfo.date : 'not set'}. Recent logs: ${logs}. Reply in under 80 words, casual and encouraging. You are not a doctor; for distress suggest Tele-MANAS 14416.`;
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: system }, ...chatHistory.filter((m) => m !== bot).slice(-8)],
          temperature: 0.5,
          max_tokens: 900,
          reasoning_effort: 'low'
        })
      });
      if (resp.ok) reply = (await resp.json())?.choices?.[0]?.message?.content?.trim() || null;
    } catch {
      // Fall back to local coach
    }
  }
  bot.content = reply || localChatReply(text, analytics);
  renderChat();
}

// ---- Timed 5-Min Break ----
function updateBreakUI() {
  const mins = String(Math.floor(breakRemainingSeconds / 60)).padStart(2, '0');
  const secs = String(breakRemainingSeconds % 60).padStart(2, '0');
  document.getElementById('breakCountdownDisplay').textContent = `${mins}:${secs}`;

  const statusText = document.getElementById('breakStateText');
  const tabStatus = document.getElementById('breakTabStatus');
  const lockedBox = document.getElementById('breakLockedNotice');
  const unlockedBox = document.getElementById('breakUnlockedContent');
  const startBtn = document.getElementById('startBreakBtn');
  const lockBtn = document.getElementById('lockBreakNowBtn');

  if (breakUnlocked) {
    statusText.textContent = 'Status: Unlocked (5-Min Break Active)';
    tabStatus.textContent = 'Active';
    lockedBox.classList.add('hidden');
    unlockedBox.classList.remove('hidden');
    startBtn.classList.add('hidden');
    lockBtn.classList.remove('hidden');
  } else {
    statusText.textContent = 'Status: Locked (Study Mode)';
    tabStatus.textContent = 'Locked';
    lockedBox.classList.remove('hidden');
    unlockedBox.classList.add('hidden');
    startBtn.classList.remove('hidden');
    lockBtn.classList.add('hidden');
  }
}

function lockFiveMinuteBreak(autoReturnToPlanner = false) {
  clearInterval(breakInterval);
  breakInterval = null;
  breakUnlocked = false;
  breakRemainingSeconds = BREAK_DURATION_SEC;
  safeRemove(STORAGE_KEYS.BREAK_END);
  updateBreakUI();
  if (autoReturnToPlanner) {
    switchView('plannerView');
    showToast('Break over — back to focus mode!');
  }
}

function tickFiveMinuteBreak() {
  const endTs = Number(localStorage.getItem(STORAGE_KEYS.BREAK_END) || 0);
  if (!endTs) return lockFiveMinuteBreak(false);
  const rem = Math.ceil((endTs - Date.now()) / 1000);
  if (rem <= 0) {
    lockFiveMinuteBreak(true);
    return;
  }
  breakUnlocked = true;
  breakRemainingSeconds = rem;
  updateBreakUI();
}

function startFiveMinuteBreak() {
  clearInterval(breakInterval);
  const endTs = Date.now() + BREAK_DURATION_SEC * 1000;
  safeSet(STORAGE_KEYS.BREAK_END, String(endTs));
  breakUnlocked = true;
  breakRemainingSeconds = BREAK_DURATION_SEC;
  updateBreakUI();
  breakInterval = setInterval(tickFiveMinuteBreak, 1000);
}

function restoreFiveMinuteBreakIfActive() {
  const endTs = Number(localStorage.getItem(STORAGE_KEYS.BREAK_END) || 0);
  if (endTs > Date.now()) {
    tickFiveMinuteBreak();
    clearInterval(breakInterval);
    breakInterval = setInterval(tickFiveMinuteBreak, 1000);
  } else if (endTs) {
    lockFiveMinuteBreak(false);
  }
}

// ---- Parent View ----
function renderParentView(analytics = computeAnalytics()) {
  const pct = Math.min(100, Math.round((analytics.totalHours7d / weeklyGoalHours) * 100));
  const weakSubj = analytics.weakestSubject ? analytics.weakestSubject.subject : 'None yet';

  document.getElementById('parentSummaryCards').innerHTML = `
    <div class="card metric-card"><span class="metric-label">Last 7 Days Study</span><div class="metric-value">${analytics.totalHours7d.toFixed(1)} hrs</div><span class="metric-sub">${analytics.totalMinutes7d} mins total</span></div>
    <div class="card metric-card"><span class="metric-label">Weekly Goal Progress</span><div class="metric-value">${pct}%</div><span class="metric-sub">Target: ${weeklyGoalHours} hrs/week</span></div>
    <div class="card metric-card"><span class="metric-label">Focus / Weakest Subject</span><div class="metric-value warning-text">${escapeHtml(weakSubj)}</div><span class="metric-sub">Lowest recorded confidence</span></div>
    <div class="card metric-card"><span class="metric-label">Active Streak</span><div class="metric-value">${analytics.streak} days</div><span class="metric-sub">Avg session: ${analytics.avgMinutes} mins</span></div>
  `;

  document.getElementById('parentInsightsBox').innerHTML = buildLocalCoachHtml(analytics, 'parent', false);
}

// ---- Focus Timer ----
function updateFocusTimerDisplay() {
  const m = String(Math.floor(timerRemainingSeconds / 60)).padStart(2, '0');
  const s = String(timerRemainingSeconds % 60).padStart(2, '0');
  document.getElementById('timerDisplay').textContent = `${m}:${s}`;
}

function setupFocusTimer() {
  document.querySelectorAll('.chip[data-mins]').forEach((chip) => {
    chip.addEventListener('click', () => {
      clearInterval(timerInterval);
      timerInterval = null;
      document.getElementById('timerStartBtn').textContent = 'Start';
      document.querySelectorAll('.chip[data-mins]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      timerTotalSeconds = Number(chip.dataset.mins) * 60;
      timerRemainingSeconds = timerTotalSeconds;
      updateFocusTimerDisplay();
    });
  });

  document.getElementById('timerStartBtn').addEventListener('click', () => {
    const btn = document.getElementById('timerStartBtn');
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
      btn.textContent = 'Resume';
    } else {
      if (timerRemainingSeconds <= 0) timerRemainingSeconds = timerTotalSeconds;
      btn.textContent = 'Pause';
      timerInterval = setInterval(() => {
        if (timerRemainingSeconds > 0) {
          timerRemainingSeconds--;
          updateFocusTimerDisplay();
        }
        if (timerRemainingSeconds <= 0) {
          clearInterval(timerInterval);
          timerInterval = null;
          btn.textContent = 'Start';
          showToast('Sprint complete! Click "Log Elapsed" to save it.');
        }
      }, 1000);
    }
  });

  document.getElementById('timerResetBtn').addEventListener('click', () => {
    clearInterval(timerInterval);
    timerInterval = null;
    document.getElementById('timerStartBtn').textContent = 'Start';
    timerRemainingSeconds = timerTotalSeconds;
    updateFocusTimerDisplay();
  });

  document.getElementById('timerLogBtn').addEventListener('click', () => {
    const elapsedSec = timerTotalSeconds - timerRemainingSeconds;
    const mins = Math.max(1, Math.round(elapsedSec / 60));
    document.getElementById('sessionMinutes').value = mins;
    document.getElementById('formSection').scrollIntoView({ behavior: 'smooth' });
    document.getElementById('sessionSubject').focus({ preventScroll: true });
  });
}

// ---- Goal & Exam Modal ----
function openSettingsModal(mode) {
  lastFocusedElement = document.activeElement;
  modalMode = mode;
  document.getElementById('modalError').classList.add('hidden');
  if (mode === 'GOAL') {
    document.getElementById('modalTitle').textContent = 'Set Weekly Study Goal';
    document.getElementById('goalModalFields').classList.remove('hidden');
    document.getElementById('examModalFields').classList.add('hidden');
    document.getElementById('modalGoalInput').value = weeklyGoalHours;
    document.getElementById('settingsModal').classList.remove('hidden');
    document.getElementById('modalGoalInput').focus();
  } else {
    document.getElementById('modalTitle').textContent = 'Set Exam Countdown';
    document.getElementById('goalModalFields').classList.add('hidden');
    document.getElementById('examModalFields').classList.remove('hidden');
    document.getElementById('modalExamName').value = examInfo?.name || '';
    document.getElementById('modalExamDate').value = examInfo?.date || shiftDays(7);
    document.getElementById('settingsModal').classList.remove('hidden');
    document.getElementById('modalExamName').focus();
  }
}

function closeSettingsModal() {
  document.getElementById('settingsModal').classList.add('hidden');
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
}

function saveSettingsModal() {
  const errEl = document.getElementById('modalError');
  errEl.classList.add('hidden');

  if (modalMode === 'GOAL') {
    const val = Number(document.getElementById('modalGoalInput').value);
    if (!val || val <= 0 || val > 120) {
      errEl.textContent = 'Enter a goal between 1 and 120 hours.';
      errEl.classList.remove('hidden');
      return;
    }
    weeklyGoalHours = val;
    safeSet(STORAGE_KEYS.GOAL, String(weeklyGoalHours));
    showToast(`Weekly goal set to ${weeklyGoalHours}h.`);
  } else {
    const name = document.getElementById('modalExamName').value.trim();
    const date = document.getElementById('modalExamDate').value;
    if (!name || !date) {
      errEl.textContent = 'Please provide both an exam name and date.';
      errEl.classList.remove('hidden');
      return;
    }
    examInfo = { name, date };
    safeSet(STORAGE_KEYS.EXAM, JSON.stringify(examInfo));
    showToast('Exam countdown updated.');
  }

  closeSettingsModal();
  refreshAll();
}

// ---- Gamification ----
function renderGamification(analytics) {
  const totalMin = sessions.reduce((a, s) => a + Number(s.minutes), 0);
  const xp = totalMin + sessions.length * 10;
  const level = Math.floor(Math.sqrt(xp / 60)) + 1;
  const titles = ['Noob', 'Rookie', 'Grinder', 'Focus Beast', 'Big Brain', 'Topper Mode', 'Legend'];
  const lo = 60 * (level - 1) ** 2;
  const hi = 60 * level ** 2;
  document.getElementById('xpLevel').textContent = `Lvl ${level} · ${titles[Math.min(level - 1, titles.length - 1)]}`;
  document.getElementById('xpDetail').textContent = `${xp} XP · ${hi - xp} to next level`;
  document.getElementById('xpBar').style.width = `${Math.round(((xp - lo) / (hi - lo)) * 100)}%`;

  const today = getLocalDateStr();
  const target = analytics.weakestSubject ? analytics.weakestSubject.subject : 'Science';
  const doneMin = sessions.filter((s) => s.date === today && s.subject === target).reduce((a, s) => a + Number(s.minutes), 0);
  const done = doneMin >= 20;
  const questBox = document.getElementById('questBox');
  questBox.innerHTML = done ? `✅ <b>Daily quest done!</b> ${escapeHtml(target)} cleared today` : `🎯 <b>Daily quest:</b> ${escapeHtml(target)} for 20 mins (${doneMin}/20)`;
  questBox.classList.toggle('quest-done', done);

  const subjects = new Set(sessions.map((s) => s.subject)).size;
  const badges = [
    ['🔥', '3-day streak', analytics.streak >= 3],
    ['🎯', 'Goal crusher', analytics.totalHours7d >= weeklyGoalHours],
    ['🧠', 'Confident', sessions.length >= 3 && Number(analytics.avgConfidence) >= 4],
    ['📚', '3 subjects', subjects >= 3],
    ['⏱️', '5 hrs total', totalMin >= 300],
    ['🌙', 'Deep focus (60m+)', sessions.some((s) => Number(s.minutes) >= 60)]
  ];
  document.getElementById('badgeRow').innerHTML = badges
    .map(([i, n, on]) => `<span class="badge-chip ${on ? 'on' : ''}" title="${on ? 'Unlocked' : 'Locked'}">${i} ${n}</span>`)
    .join('');

  document.getElementById('heroName').textContent = studentProfile?.name || 'there';
  document.getElementById('heroHours').textContent = analytics.totalHours7d.toFixed(1);
  document.getElementById('heroSessions').textContent = sessions.length;
  document.getElementById('heroStreak').textContent = analytics.streak;
}

function refreshAll() {
  const analytics = computeAnalytics();
  renderProfileHeader();
  renderSmartAlerts(analytics);
  renderDashboard(analytics);
  populateSubjectFilter();
  renderHistory();
  renderStickyNotes();
  renderGamification(analytics);
  renderCoachAndParentInsights(analytics);
  if (document.getElementById('parentView').classList.contains('active')) {
    renderParentView(analytics);
  }
}

// ---- App Initialization ----
document.addEventListener('DOMContentLoaded', () => {
  loadState();

  const dateInput = document.getElementById('sessionDate');
  dateInput.value = getLocalDateStr();
  dateInput.max = getLocalDateStr();

  document.getElementById('breakTriviaText').textContent = brainTeasers[0][0];

  if (!studentProfile) openOnboardingModal();

  // Onboarding Listeners
  document.getElementById('profileClass').addEventListener('change', toggleStreamField);
  document.getElementById('editProfileBtn').addEventListener('click', openOnboardingModal);
  document.getElementById('closeProfileBtn').addEventListener('click', closeOnboardingModal);

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!document.getElementById('settingsModal').classList.contains('hidden')) closeSettingsModal();
    if (studentProfile && !document.getElementById('onboardingModal').classList.contains('hidden')) closeOnboardingModal();
  });

  document.getElementById('useSampleProfileBtn').addEventListener('click', () => {
    studentProfile = getFictionalSampleProfile();
    safeSet(STORAGE_KEYS.PROFILE, JSON.stringify(studentProfile));
    closeOnboardingModal();
    refreshAll();
  });

  document.getElementById('onboardingForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const errEl = document.getElementById('onboardingError');
    errEl.classList.add('hidden');

    const name = document.getElementById('profileName').value.trim();
    const classGrade = document.getElementById('profileClass').value;
    const needsStream = classGrade === 'Class 11' || classGrade === 'Class 12' || classGrade === 'Dropper / Target Prep';
    const stream = needsStream ? document.getElementById('profileStream').value : '';
    const medium = document.getElementById('profileMedium').value;

    if (!name || !classGrade) {
      errEl.textContent = 'Please enter your preferred name and class.';
      errEl.classList.remove('hidden');
      return;
    }

    studentProfile = { name, classGrade, stream, medium };
    safeSet(STORAGE_KEYS.PROFILE, JSON.stringify(studentProfile));
    closeOnboardingModal();
    refreshAll();
  });

  // Top Navigation Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  document.querySelectorAll('[data-back-planner]').forEach((btn) => btn.addEventListener('click', () => switchView('plannerView')));

  // Form & Confidence (with arrow-key radiogroup navigation)
  document.getElementById('sessionSubject').addEventListener('change', (e) => {
    const isCustom = e.target.value === 'Custom';
    document.getElementById('customSubjectGroup').classList.toggle('hidden', !isCustom);
    if (!isCustom) document.getElementById('customSubjectInput').value = '';
  });
  const confBtns = [...document.querySelectorAll('.conf-btn')];
  confBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => setConfidenceUI(btn.dataset.val));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + confBtns.length) % confBtns.length;
        const nextBtn = confBtns[nextIdx];
        setConfidenceUI(nextBtn.dataset.val);
        nextBtn.focus();
      }
    });
  });
  document.getElementById('studyForm').addEventListener('submit', handleFormSubmit);
  document.getElementById('cancelEditBtn').addEventListener('click', resetForm);

  // Delegated History Actions
  document.getElementById('historyList').addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-edit-session]');
    if (editBtn) return startEditSession(editBtn.dataset.editSession);
    const delBtn = e.target.closest('[data-delete-session]');
    if (delBtn) deleteSession(delBtn.dataset.deleteSession);
  });

  // Sticky Notes + Delegated Delete
  document.getElementById('stickyInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('addStickyBtn').click();
  });
  document.getElementById('addStickyBtn').addEventListener('click', () => {
    const input = document.getElementById('stickyInput');
    const color = document.getElementById('stickyColor').value;
    const text = input.value.trim();
    if (!text) return;
    notes.unshift({ id: `n-${Date.now()}`, text, color });
    input.value = '';
    saveNotes();
    renderStickyNotes();
  });
  document.getElementById('stickyNotesGrid').addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-delete-note]');
    if (!delBtn) return;
    notes = notes.filter((n) => n.id !== delBtn.dataset.deleteNote);
    saveNotes();
    renderStickyNotes();
  });

  // Filters
  document.getElementById('searchInput').addEventListener('input', renderHistory);
  document.getElementById('filterSubject').addEventListener('change', renderHistory);
  document.getElementById('filterRange').addEventListener('change', (e) => {
    document.getElementById('customDateRangeRow').classList.toggle('hidden', e.target.value !== 'CUSTOM');
    renderHistory();
  });
  document.getElementById('filterFromDate').addEventListener('change', renderHistory);
  document.getElementById('filterToDate').addEventListener('change', renderHistory);

  // Sample / Export / Reset / Modals
  document.getElementById('loadSampleBtn').addEventListener('click', () => {
    if (sessions.length && !confirm('Replace your current sessions and notes with fictional sample data?')) return;
    sessions = getFictionalSampleSessions();
    notes = getFictionalSampleNotes();
    saveSessions();
    saveNotes();
    resetForm();
    refreshAll();
    showToast('Fictional sample data loaded.');
  });

  document.getElementById('exportBtn').addEventListener('click', () => {
    if (!sessions.length) return showToast('No sessions to export yet.');
    const rows = [
      ['date', 'subject', 'topic', 'minutes', 'confidence'],
      ...sessions.map((s) => [s.date, s.subject, s.topic || '', s.minutes, s.confidence])
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'studysprint-sessions.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported studysprint-sessions.csv');
  });

  document.getElementById('clearAllBtn').addEventListener('click', () => {
    if (!confirm('Clear all study sessions and sticky notes? This cannot be undone.')) return;
    sessions = [];
    notes = [];
    saveSessions();
    saveNotes();
    resetForm();
    refreshAll();
    showToast('All study data cleared.');
  });

  document.getElementById('editGoalBtn').addEventListener('click', () => openSettingsModal('GOAL'));
  document.getElementById('editExamBtn').addEventListener('click', () => openSettingsModal('EXAM'));
  document.getElementById('closeModalBtn').addEventListener('click', closeSettingsModal);
  document.getElementById('saveModalBtn').addEventListener('click', saveSettingsModal);

  // Coach & Groq Key
  document.querySelectorAll('.mini-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      coachAudience = tab.dataset.audience;
      document.querySelectorAll('.mini-tab').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderCoachAndParentInsights(computeAnalytics(), true);
    });
  });

  document.getElementById('deepLearningToggle').addEventListener('change', () => renderCoachAndParentInsights(computeAnalytics(), true));
  document.getElementById('toggleApiKeyBtn').addEventListener('click', () => {
    updateGroqKeyStatus();
    document.getElementById('apiKeyBox').classList.toggle('hidden');
  });

  document.getElementById('saveApiKeyBtn').addEventListener('click', () => {
    const key = document.getElementById('groqApiKeyInput').value.trim();
    const model = document.getElementById('groqModelSelect').value;
    safeSet(STORAGE_KEYS.GROQ_MODEL, model);
    if (key) {
      safeSet(STORAGE_KEYS.GROQ_KEY, key);
      document.getElementById('groqApiKeyInput').value = '';
      showToast('Groq API key saved locally.');
    }
    updateGroqKeyStatus();
    document.getElementById('apiKeyBox').classList.add('hidden');
    renderCoachAndParentInsights(computeAnalytics(), true);
  });

  document.getElementById('clearApiKeyBtn').addEventListener('click', () => {
    safeRemove(STORAGE_KEYS.GROQ_KEY);
    document.getElementById('groqApiKeyInput').value = '';
    updateGroqKeyStatus();
    showToast('Groq API key removed.');
    renderCoachAndParentInsights(computeAnalytics(), false);
  });

  document.getElementById('refreshCoachBtn').addEventListener('click', () => renderCoachAndParentInsights(computeAnalytics(), true));

  // Hub Controls
  document.getElementById('hubSourceType').addEventListener('change', (e) => {
    document.getElementById('videoFormatGroup').classList.toggle('hidden', e.target.value !== 'video');
  });
  document.getElementById('launchHubBtn').addEventListener('click', loadHubViewport);
  document.getElementById('videoSuggestionsRow').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (b) {
      document.getElementById('hubSubject').value = b.dataset.q;
      loadHubViewport();
    }
  });
  document.getElementById('videoCards').addEventListener('click', (e) => {
    const b = e.target.closest('[data-log-subject]');
    if (b) logFromVideo(b.dataset.logSubject, b.dataset.logTopic);
  });

  // 5-Min Break & Wellness
  document.getElementById('startBreakBtn').addEventListener('click', startFiveMinuteBreak);
  document.getElementById('lockBreakNowBtn').addEventListener('click', () => lockFiveMinuteBreak(true));
  document.getElementById('nextTriviaBtn').addEventListener('click', () => {
    triviaIndex = (triviaIndex + 1) % brainTeasers.length;
    document.getElementById('breakTriviaText').textContent = brainTeasers[triviaIndex][0];
    document.getElementById('breakAnswerText').classList.add('hidden');
  });
  document.getElementById('showAnswerBtn').addEventListener('click', () => {
    const el = document.getElementById('breakAnswerText');
    el.textContent = `Answer: ${brainTeasers[triviaIndex][1]}`;
    el.classList.remove('hidden');
  });

  document.getElementById('toggleBreathingBtn').addEventListener('click', (e) => {
    const display = document.getElementById('breathPhaseDisplay');
    if (breathInterval) {
      clearInterval(breathInterval);
      breathInterval = null;
      e.target.textContent = 'Start Guided Cycle';
      display.textContent = 'Paused — ready whenever you are';
    } else {
      e.target.textContent = 'Stop Cycle';
      breathIndex = 0;
      display.textContent = breathSteps[0];
      breathInterval = setInterval(() => {
        breathIndex = (breathIndex + 1) % breathSteps.length;
        display.textContent = breathSteps[breathIndex];
      }, 4000);
    }
  });

  // Study Coach Chat
  document.getElementById('chatSendBtn').addEventListener('click', () => {
    const inp = document.getElementById('chatInput');
    const v = inp.value;
    inp.value = '';
    sendChat(v);
  });
  document.getElementById('chatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('chatSendBtn').click();
  });
  document.querySelector('.chat-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ask]');
    if (b) sendChat(b.dataset.ask);
  });

  // Tour & CTA Jump Buttons
  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView('plannerView');
      const el = document.getElementById(btn.dataset.jump);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const target = el.closest('section, .card') || el;
      target.classList.add('flash');
      setTimeout(() => target.classList.remove('flash'), 1600);
      if (/INPUT|SELECT/.test(el.tagName)) setTimeout(() => el.focus({ preventScroll: true }), 350);
    });
  });

  chatHistory.push({
    role: 'assistant',
    content: `Hey${studentProfile?.name ? ' ' + studentProfile.name : ''}! I'm your study coach. Ask me what to study today.`
  });
  renderChat();

  updateGroqKeyStatus();
  setupFocusTimer();
  restoreFiveMinuteBreakIfActive();
  updateBreakUI();
  refreshAll();
});
