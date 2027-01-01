import test from 'node:test';
import assert from 'node:assert/strict';

import { getCurrentSolarTerm } from '../design-system/solar-terms.js';
import {
  createFocusStateMachine,
  summarizeSessions,
  exportSessionsCsv,
  formatClock,
} from '../engine/focusEngine.js';
import { renderChronicleSvg } from '../engine/cardExporter.js';
import { THEME_SHADER_PALETTES } from '../engine/inkShader.js';
import { SOUNDSCAPE_CHANNELS } from '../engine/soundscape.js';

test('Focus state machine transitions cleanly through start, tick, pause, complete, and reset', () => {
  const sm = createFocusStateMachine({ durationMinutes: 1 });
  assert.equal(sm.getSnapshot().clock, '01:00');
  assert.equal(sm.getSnapshot().state, 'idle');

  sm.start();
  assert.equal(sm.getSnapshot().state, 'running');
  const mid = sm.tick(30);
  assert.equal(mid.completed, false);
  assert.equal(mid.snapshot.clock, '00:30');
  assert.equal(mid.snapshot.progress, 0.5);

  sm.pause();
  assert.equal(sm.tick(10).snapshot.clock, '00:30');

  sm.start();
  const done = sm.tick(30);
  assert.equal(done.completed, true);
  assert.equal(done.snapshot.state, 'completed');
  assert.equal(done.snapshot.clock, '00:00');

  sm.reset();
  assert.equal(sm.getSnapshot().state, 'idle');
  assert.equal(sm.getSnapshot().clock, '01:00');
});

test('Session summarizer computes accurate streaks, totals, 84-day heatmap, and CSV export', () => {
  const today = new Date('2027-01-05T12:00:00Z');
  const sessions = [
    { date: '2027-01-03', completedAt: '2027-01-03T10:00:00Z', minutes: 25, task: 'Shader', solarTerm: '冬至', theme: 'moyun' },
    { date: '2027-01-04', completedAt: '2027-01-04T10:00:00Z', minutes: 50, task: 'DSP', solarTerm: '冬至', theme: 'qinglv' },
    { date: '2027-01-05', completedAt: '2027-01-05T10:00:00Z', minutes: 25, task: 'Audit', solarTerm: '小寒', theme: 'moyun' },
  ];
  const sum = summarizeSessions(sessions, today);
  assert.equal(sum.todayMinutes, 25);
  assert.equal(sum.totalMinutes, 100);
  assert.equal(sum.streakDays, 3);
  assert.equal(sum.heatmap.length, 84);

  const csv = exportSessionsCsv(sessions);
  assert.match(csv, /^date,completed_at,minutes,task,solar_term,theme/);
  assert.match(csv, /"Shader"/);
});

test('Chronicle SVG exporter renders valid NaN-free Song-woodblock Xuan-paper card across all 4 themes', () => {
  const term = getCurrentSolarTerm(new Date('2027-01-01T12:00:00Z'));
  const sum = summarizeSessions([], new Date('2027-01-01T12:00:00Z'));
  for (const themeId of Object.keys(THEME_SHADER_PALETTES)) {
    const svg = renderChronicleSvg({ summary: sum, term, task: '深度构建', themeId, isPro: true, lang: 'zh' });
    assert.match(svg, /^<svg /);
    assert.match(svg, /#FBF9F4/);
    assert.ok(!svg.includes('NaN'));
  }
  assert.equal(SOUNDSCAPE_CHANNELS.length, 3);
  assert.equal(formatClock(1500), '25:00');
});
