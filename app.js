import { getCurrentSolarTerm } from './design-system/solar-terms.js';
import { fishtailSvg, chopSealSvg } from './design-system/svg-motifs.js';
import { createCreemLicenseClient } from './monetization/creem-license.js';
import { createI18n } from './monetization/i18n.js';
import { createInkWashRenderer } from './engine/inkShader.js';
import { createSoundscapeEngine, SOUNDSCAPE_CHANNELS } from './engine/soundscape.js';
import {
  DURATION_PRESETS,
  createFocusStateMachine,
  dateKeyFromDate,
  exportSessionsCsv,
  summarizeSessions,
} from './engine/focusEngine.js';
import { renderChronicleSvg } from './engine/cardExporter.js';

const CREEM_URL = 'https://www.creem.io/product/prod_7mVLGMjv2BEuP2lBUdcS1G';
const LEDGER_STORAGE_KEY = 'inkpulse_sessions_v1';

const license = createCreemLicenseClient({
  product: 'inkpulse',
  checkoutUrl: CREEM_URL,
  instanceName: 'inkpulse-desk',
});

const i18n = createI18n({
  zh: {
    zenBtn: '禅定全屏',
    start: '起香专注',
    pause: '暂歇',
    resume: '续香',
    reset: '归零',
    bell: '鸣磬',
    soundOn: '声景开',
    soundMuted: '已静音',
    idleTag: '静候起香',
    runningTag: '静心修习中',
    pausedTag: '暂歇片刻',
    doneTag: '一炷香毕',
    soundTitle: '程序化东方声景（纯 DSP 零下载）',
    ledgerTitle: '功课印谱（84 日热力）',
    kpiToday: '今日分钟',
    kpiStreak: '连续修习',
    kpiTotal: '累计功课',
    expSvg: '功课卡 (SVG)',
    expPng: '4K 图卡',
    expCsv: 'CSV 备份',
    proLockMsg: '该高级功能属于 InkPulse Pro（$19 一次性买断），请先激活授权码解锁。',
    defaultTask: '深度静心与构建',
  },
  en: {
    zenBtn: 'Zen Mode',
    start: 'Begin Focus',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    bell: 'Bell',
    soundOn: 'Audio On',
    soundMuted: 'Muted',
    idleTag: 'Ready',
    runningTag: 'In Flow',
    pausedTag: 'Paused',
    doneTag: 'Completed',
    soundTitle: 'Procedural Soundscapes (Pure DSP)',
    ledgerTitle: 'Focus Chronicle (84 Days)',
    kpiToday: 'Today Min',
    kpiStreak: 'Streak',
    kpiTotal: 'Total Min',
    expSvg: 'Card (SVG)',
    expPng: '4K PNG',
    expCsv: 'CSV Backup',
    proLockMsg: 'This feature is part of InkPulse Pro ($19 lifetime). Enter your Creem key to unlock.',
    defaultTask: 'Deep Work & Craft',
  },
}, 'zh');

const $ = (id) => document.getElementById(id);

const term = getCurrentSolarTerm();
const focus = createFocusStateMachine({ durationMinutes: 25 });
const sound = createSoundscapeEngine();
let renderer = null;
let tickHandle = null;
let isPro = false;
let currentTheme = 'moyun';
let sessions = loadSessions();

function loadSessions() {
  try {
    const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (Array.isArray(arr) && arr.length > 0) return arr;
  } catch {
    // ignore
  }
  // Seed 5 subtle historical sessions so first-time visitors immediately see the ink heatmap aesthetic
  const now = new Date();
  const seed = [];
  for (const [daysAgo, mins] of [[12, 25], [9, 50], [5, 25], [2, 50], [1, 25]]) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    seed.push({ date: dateKeyFromDate(d), completedAt: d.toISOString(), minutes: mins, task: 'Sample Session', solarTerm: term.name, theme: 'moyun', seeded: true });
  }
  return seed;
}

function saveSessions() {
  try {
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // ignore
  }
}

function openPaywall(msg) {
  $('licenseModal').hidden = false;
  $('modalMsg').textContent = msg || '';
  $('keyInput').focus();
}

function applyTheme(themeId) {
  if (themeId !== 'moyun' && !isPro) {
    openPaywall(i18n.t('proLockMsg'));
    return;
  }
  currentTheme = themeId;
  document.body.dataset.gfTheme = themeId;
  renderer?.setTheme(themeId);
  document.querySelectorAll('.t-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.theme === themeId);
  });
}

function renderDurationPresets() {
  const host = $('durationGroup');
  const snap = focus.getSnapshot();
  const isZh = i18n.getLang() === 'zh';
  host.innerHTML = '';
  for (const p of DURATION_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dur-btn' + (snap.durationMinutes === p.minutes ? ' active' : '');
    btn.innerHTML = `${isZh ? p.labelZh : p.labelEn}${p.pro && !isPro ? ' <span class="pro-dot">Pro</span>' : ''}`;
    btn.onclick = () => {
      if (p.pro && !isPro) {
        openPaywall(i18n.t('proLockMsg'));
        return;
      }
      stopInterval();
      focus.setDuration(p.minutes);
      renderer?.setProgress(0.16);
      renderer?.triggerDrop();
      syncClockUi();
      renderDurationPresets();
    };
    host.appendChild(btn);
  }
}

function renderMixer() {
  const host = $('mixerList');
  const vols = sound.getVolumes();
  const isZh = i18n.getLang() === 'zh';
  host.innerHTML = '';

  for (const ch of SOUNDSCAPE_CHANNELS) {
    const locked = ch.pro && !isPro;
    const row = document.createElement('div');
    row.className = 'mix-row';
    const pct = Math.round((vols[ch.id] || 0) * 100);
    row.innerHTML = `
      <div class="mix-top">
        <span class="mix-name">${isZh ? ch.nameZh : ch.nameEn}${locked ? ' <span class="pro-dot">Pro</span>' : ''}</span>
        <span class="mix-pct gf-num" id="pct_${ch.id}">${pct}%</span>
      </div>
      <input class="mix-slider" type="range" min="0" max="100" value="${pct}" data-ch="${ch.id}" aria-label="${ch.nameEn}" />
    `;
    const slider = row.querySelector('input');
    slider.addEventListener('input', (e) => {
      if (locked) {
        e.target.value = '0';
        openPaywall(i18n.t('proLockMsg'));
        return;
      }
      const v = Number(e.target.value) / 100;
      sound.setVolume(ch.id, v);
      const lbl = document.getElementById(`pct_${ch.id}`);
      if (lbl) lbl.textContent = `${e.target.value}%`;
    });
    host.appendChild(row);
  }
}

function renderLedger() {
  const summary = summarizeSessions(sessions);
  $('kpiToday').textContent = String(summary.todayMinutes);
  $('kpiStreak').textContent = String(summary.streakDays);
  $('kpiTotal').textContent = String(summary.totalMinutes);

  const grid = $('heatmapGrid');
  grid.innerHTML = '';
  for (const cell of summary.heatmap) {
    const el = document.createElement('div');
    el.className = `hm-cell${cell.level ? ` l${cell.level}` : ''}`;
    el.title = `${cell.date}: ${cell.minutes} min`;
    grid.appendChild(el);
  }
}

function syncClockUi() {
  const snap = focus.getSnapshot();
  $('clockDisplay').textContent = snap.clock;
  document.title = snap.state === 'running' ? `${snap.clock} · 墨衡 InkPulse` : '墨衡 · InkPulse Desk';

  const tagMap = { idle: 'idleTag', running: 'runningTag', paused: 'pausedTag', completed: 'doneTag' };
  $('stateTag').textContent = i18n.t(tagMap[snap.state] || 'idleTag');
  $('btnToggle').textContent = snap.state === 'running'
    ? i18n.t('pause')
    : snap.state === 'paused'
      ? i18n.t('resume')
      : i18n.t('start');
  $('btnMute').textContent = sound.isMuted() ? i18n.t('soundMuted') : i18n.t('soundOn');

  renderer?.setProgress(Math.max(0.14, snap.progress));
}

function stopInterval() {
  if (tickHandle) {
    clearInterval(tickHandle);
    tickHandle = null;
  }
}

function handleToggleFocus() {
  const snap = focus.toggle();
  renderer?.triggerDrop();

  if (snap.state === 'running') {
    sound.start();
    sound.strikeBell(0.28);
    stopInterval();
    tickHandle = setInterval(() => {
      const { completed } = focus.tick(1);
      syncClockUi();
      if (completed) {
        stopInterval();
        sound.strikeBell(0.5);
        renderer?.triggerDrop();
        const completedSnap = focus.getSnapshot();
        sessions = sessions.filter((s) => !s.seeded);
        sessions.push({
          date: dateKeyFromDate(new Date()),
          completedAt: new Date().toISOString(),
          minutes: completedSnap.durationMinutes,
          task: $('taskInput').value.trim() || i18n.t('defaultTask'),
          solarTerm: term.name,
          theme: currentTheme,
        });
        saveSessions();
        renderLedger();
      }
    }, 1000);
  } else {
    stopInterval();
  }
  syncClockUi();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportChronicle(format) {
  if (format === 'png' && !isPro) {
    openPaywall(i18n.t('proLockMsg'));
    return;
  }
  const summary = summarizeSessions(sessions);
  const svg = renderChronicleSvg({
    summary,
    term,
    task: $('taskInput').value.trim(),
    themeId: currentTheme,
    isPro,
    lang: i18n.getLang(),
  });
  const stamp = dateKeyFromDate(new Date());

  if (format === 'svg') {
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `inkpulse-chronicle-${stamp}.svg`);
    return;
  }

  // 4K 3:4 PNG rasterization (2700 x 3600)
  const img = new Image();
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = 2700;
    c.height = 3600;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(svgUrl);
    c.toBlob((blob) => {
      if (blob) downloadBlob(blob, `inkpulse-chronicle-4k-${stamp}.png`);
    }, 'image/png');
  };
  img.src = svgUrl;
}

function renderI18n() {
  const isZh = i18n.getLang() === 'zh';
  document.documentElement.lang = isZh ? 'zh-CN' : 'en';
  document.body.classList.toggle('is-pro', isPro);

  $('btnLang').textContent = isZh ? 'EN' : '中文';
  $('btnZen').textContent = i18n.t('zenBtn');
  $('btnReset').textContent = i18n.t('reset');
  $('btnBell').textContent = i18n.t('bell');
  $('btnActivate').textContent = isPro ? i18n.t('proBadge') : i18n.t('activateBtn');
  $('btnUpgrade').hidden = isPro;
  $('solarLine').textContent = isZh ? `${term.name} · ${term.phenology}` : `${term.en} (${term.name}) · ${term.phenology}`;
  $('solarPoem').textContent = isZh ? term.poeticZh : term.poeticEn;
  $('seasonSeal').textContent = term.name;
  $('soundTitle').textContent = i18n.t('soundTitle');
  $('ledgerTitle').textContent = i18n.t('ledgerTitle');
  $('kpiTodayLbl').textContent = i18n.t('kpiToday');
  $('kpiStreakLbl').textContent = i18n.t('kpiStreak');
  $('kpiTotalLbl').textContent = i18n.t('kpiTotal');
  $('btnExportSvg').textContent = i18n.t('expSvg');
  $('btnExportPng').textContent = isPro ? i18n.t('expPng') : `${i18n.t('expPng')} (Pro)`;
  $('btnExportCsv').textContent = i18n.t('expCsv');

  renderDurationPresets();
  renderMixer();
  syncClockUi();
}

async function init() {
  $('fishtailTop').innerHTML = fishtailSvg();
  $('fishtailBottom').innerHTML = fishtailSvg();
  $('cornerSealHost').innerHTML = chopSealSvg({ text: '墨衡', style: 'baiwen', size: 34 });

  renderer = createInkWashRenderer($('inkCanvas'));
  $('renderModeBadge').textContent = renderer.getMode().toUpperCase();

  const saved = await license.getSaved();
  isPro = saved.active;
  if (isPro && term.theme) {
    currentTheme = term.theme;
    document.body.dataset.gfTheme = currentTheme;
    renderer.setTheme(currentTheme);
  }

  renderI18n();
  renderLedger();

  // Event bindings
  $('btnToggle').addEventListener('click', handleToggleFocus);
  $('btnReset').addEventListener('click', () => {
    stopInterval();
    focus.reset();
    renderer?.setProgress(0.14);
    syncClockUi();
  });
  $('btnBell').addEventListener('click', () => {
    sound.strikeBell(0.42);
    renderer?.triggerDrop();
  });
  $('btnMute').addEventListener('click', () => {
    sound.setMuted(!sound.isMuted());
    syncClockUi();
  });
  $('btnZen').addEventListener('click', () => document.body.classList.toggle('zen-mode'));
  $('btnExitZen').addEventListener('click', () => document.body.classList.remove('zen-mode'));
  $('btnLang').addEventListener('click', () => {
    i18n.toggle();
    renderI18n();
  });

  document.querySelectorAll('.t-pill').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
  });

  $('btnExportSvg').addEventListener('click', () => exportChronicle('svg'));
  $('btnExportPng').addEventListener('click', () => exportChronicle('png'));
  $('btnExportCsv').addEventListener('click', () => {
    if (!isPro) { openPaywall(i18n.t('proLockMsg')); return; }
    const csv = exportSessionsCsv(sessions);
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `inkpulse-ledger-${dateKeyFromDate()}.csv`);
  });

  // License Modal
  $('btnActivate').addEventListener('click', () => openPaywall(''));
  $('btnCloseModal').addEventListener('click', () => { $('licenseModal').hidden = true; });
  $('btnVerifyKey').addEventListener('click', async () => {
    $('modalMsg').textContent = i18n.t('verifying');
    const res = await license.activate($('keyInput').value);
    if (res.valid) {
      isPro = true;
      $('modalMsg').textContent = i18n.t('activatedOk');
      renderI18n();
      setTimeout(() => { $('licenseModal').hidden = true; }, 700);
    } else {
      $('modalMsg').textContent = res.error;
    }
  });

  // Keyboard shortcuts (ignore while typing in inputs)
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); handleToggleFocus(); }
    else if (e.key === 'r' || e.key === 'R') { stopInterval(); focus.reset(); syncClockUi(); }
    else if (e.key === 'b' || e.key === 'B') { sound.strikeBell(0.42); renderer?.triggerDrop(); }
    else if (e.key === 'm' || e.key === 'M') { sound.setMuted(!sound.isMuted()); syncClockUi(); }
    else if (e.key === 'f' || e.key === 'F') { document.body.classList.toggle('zen-mode'); }
    else if (e.key === 'Escape') { document.body.classList.remove('zen-mode'); $('licenseModal').hidden = true; }
  });
}

init();
