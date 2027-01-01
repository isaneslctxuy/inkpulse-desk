/**
 * InkPulse Desk — Deterministic Focus Session State Machine & Local Ledger
 * Pure zero-dependency ES module (unit-testable in Node & runs identically in Browser/MSIX).
 */

export const DURATION_PRESETS = Object.freeze([
  { id: 'short', minutes: 15, labelZh: '一刻 · 15分', labelEn: '15 min', pro: false },
  { id: 'classic', minutes: 25, labelZh: '一炷香 · 25分', labelEn: '25 min', pro: false },
  { id: 'deep', minutes: 50, labelZh: '深研 · 50分', labelEn: '50 min', pro: true },
  { id: 'immersion', minutes: 90, labelZh: '闭关 · 90分', labelEn: '90 min', pro: true },
]);

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function dateKeyFromDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Compute daily totals, 7-day / 84-day (12-week) heatmap grid, and consecutive streak days.
 */
export function summarizeSessions(sessions = [], today = new Date()) {
  const byDay = new Map();
  let totalMinutes = 0;

  for (const s of sessions) {
    const day = String(s.date || '').slice(0, 10);
    const mins = Math.max(0, Number(s.minutes) || 0);
    if (!day || mins <= 0) continue;
    byDay.set(day, (byDay.get(day) || 0) + mins);
    totalMinutes += mins;
  }

  const todayKey = dateKeyFromDate(today);
  const todayMinutes = byDay.get(todayKey) || 0;
  const todayCount = sessions.filter((s) => String(s.date || '').slice(0, 10) === todayKey).length;

  // Streak: consecutive days ending today (or yesterday if today not started yet)
  let streakDays = 0;
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!byDay.has(dateKeyFromDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (byDay.has(dateKeyFromDate(cursor))) {
    streakDays++;
    cursor.setDate(cursor.getDate() - 1);
  }

  // 12-week (84 days) heatmap ending today
  const heatmap = [];
  for (let i = 83; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const k = dateKeyFromDate(d);
    const mins = byDay.get(k) || 0;
    const level = mins === 0 ? 0 : mins < 25 ? 1 : mins < 60 ? 2 : mins < 120 ? 3 : 4;
    heatmap.push({ date: k, minutes: mins, level });
  }

  return {
    totalSessions: sessions.length,
    totalMinutes,
    todayMinutes,
    todayCount,
    streakDays,
    heatmap,
  };
}

export function exportSessionsCsv(sessions = []) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['date,completed_at,minutes,task,solar_term,theme'];
  for (const s of sessions) {
    lines.push([s.date, s.completedAt, s.minutes, s.task || 'Untitled Focus', s.solarTerm || '', s.theme || 'moyun'].map(esc).join(','));
  }
  return lines.join('\n');
}

export function createFocusStateMachine({ durationMinutes = 25 } = {}) {
  let state = 'idle'; // idle | running | paused | completed
  let totalSec = Math.max(60, Math.round(durationMinutes * 60));
  let remainingSec = totalSec;

  return {
    getSnapshot() {
      const progress = totalSec > 0 ? Math.min(1, Math.max(0, (totalSec - remainingSec) / totalSec)) : 0;
      return {
        state,
        totalSec,
        remainingSec,
        durationMinutes: Math.round(totalSec / 60),
        progress,
        clock: formatClock(remainingSec),
      };
    },
    setDuration(minutes) {
      totalSec = Math.max(60, Math.round(Number(minutes || 25) * 60));
      remainingSec = totalSec;
      state = 'idle';
      return this.getSnapshot();
    },
    start() {
      if (state === 'completed' || remainingSec <= 0) remainingSec = totalSec;
      state = 'running';
      return this.getSnapshot();
    },
    pause() {
      if (state === 'running') state = 'paused';
      return this.getSnapshot();
    },
    toggle() {
      return state === 'running' ? this.pause() : this.start();
    },
    reset() {
      state = 'idle';
      remainingSec = totalSec;
      return this.getSnapshot();
    },
    tick(deltaSec = 1) {
      if (state !== 'running') return { completed: false, snapshot: this.getSnapshot() };
      remainingSec = Math.max(0, remainingSec - Math.max(1, Math.floor(deltaSec)));
      if (remainingSec === 0) {
        state = 'completed';
        return { completed: true, snapshot: this.getSnapshot() };
      }
      return { completed: false, snapshot: this.getSnapshot() };
    },
  };
}
