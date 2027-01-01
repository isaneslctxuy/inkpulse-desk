/**
 * InkPulse Desk — Publication-Grade Guofeng "Focus Chronicle" Vector SVG Card Exporter
 * Generates a 3:4 Song-woodblock Xuan-paper focus card (900x1200) for X / Xiaohongshu sharing.
 */

const THEME_HEX = {
  moyun:    { accent: '#823B2A', accent2: '#2B463C', gold: '#C2A066' },
  qinglv:   { accent: '#2F5D73', accent2: '#4E8270', gold: '#A57850' },
  dunhuang: { accent: '#9A4530', accent2: '#3F6E7D', gold: '#C49A45' },
  qingci:   { accent: '#3E6A64', accent2: '#6C86A0', gold: '#B89A62' },
};

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderChronicleSvg({ summary, term, task = '', themeId = 'moyun', isPro = false, lang = 'zh' }) {
  const pal = THEME_HEX[themeId] || THEME_HEX.moyun;
  const W = 900;
  const H = 1200;
  const todayStr = new Date().toISOString().slice(0, 10);
  const titleText = lang === 'zh' ? '今日功课录' : 'Daily Focus Chronicle';
  const poem = lang === 'zh' ? term.poeticZh : term.poeticEn;
  const taskLine = (task || (lang === 'zh' ? '深度静心与构建' : 'Deep Work Session')).slice(0, 34);

  // Build 12-week heatmap SVG cells (proportional fill across 724px content width)
  const cellSize = 36;
  const cellGap = 10;
  const gridX = 88;
  const gridY = 696;
  const levelFills = ['#EFECE4', '#D7DDD8', '#A8BEB5', pal.accent2, pal.accent];
  const cells = (summary.heatmap || []).map((cell, idx) => {
    const col = Math.floor(idx / 7);
    const row = idx % 7;
    const x = gridX + col * (cellSize + cellGap);
    const y = gridY + row * (cellSize + cellGap);
    return `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2" fill="${levelFills[cell.level] || '#EFECE4'}"/>`;
  }).join('');

  const watermark = isPro
    ? ''
    : `<text x="${W - 88}" y="${H - 64}" text-anchor="end" fill="#4A504C" fill-opacity="0.6" font-family="PingFang SC,sans-serif" font-size="14">Crafted with InkPulse Desk · inkpulse.crismon.studio</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(titleText)}">
  <defs>
    <filter id="paperGrain">
      <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/>
      <feColorMatrix type="saturate" values="0"/>
    </filter>
  </defs>

  <!-- Xuan Paper Base (#FBF9F4) -->
  <rect width="${W}" height="${H}" fill="#FBF9F4"/>
  <rect width="${W}" height="${H}" filter="url(#paperGrain)" opacity="0.045"/>

  <!-- Distant Ink Ridge Backdrop -->
  <path d="M0,${H} L0,${H - 180} Q220,${H - 280} 450,${H - 200} T900,${H - 230} L900,${H} Z" fill="${pal.accent2}" fill-opacity="0.07"/>

  <!-- Song Woodblock Double Frame -->
  <rect x="44" y="44" width="${W - 88}" height="${H - 88}" fill="none" stroke="#1A1C1A" stroke-opacity="0.26" stroke-width="2"/>
  <rect x="52" y="52" width="${W - 104}" height="${H - 104}" fill="none" stroke="#1A1C1A" stroke-opacity="0.11" stroke-width="1"/>

  <!-- Top Left Brand Seal (Baiwen) -->
  <rect x="88" y="96" width="58" height="30" rx="2" fill="#823B2A"/>
  <text x="117" y="117" text-anchor="middle" fill="#FBF9F4" font-family="Noto Serif SC,Songti SC,SimSun,serif" font-size="16" font-weight="700" letter-spacing="3">墨衡</text>
  <text x="162" y="117" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="16">${esc(todayStr)} · ${esc(term.name)} · ${esc(term.phenology)}</text>

  <!-- Top Right Solar Term Seal (Zhuwen) -->
  <rect x="${W - 140}" y="96" width="52" height="52" rx="2" fill="none" stroke="#823B2A" stroke-width="2"/>
  <text x="${W - 114}" y="129" text-anchor="middle" fill="#823B2A" font-family="Noto Serif SC,Songti SC,SimSun,serif" font-size="19" font-weight="700">${esc(term.name)}</text>

  <!-- Main Heading & Poetic Epigraph -->
  <text x="88" y="232" fill="#1A1C1A" font-family="Noto Serif SC,Songti SC,SimSun,serif" font-size="52" font-weight="700" letter-spacing="3">${esc(titleText)}</text>
  <text x="88" y="284" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="22">${esc(poem)}</text>

  <!-- Hairline Divider -->
  <line x1="88" y1="326" x2="${W - 88}" y2="326" stroke="#1A1C1A" stroke-opacity="0.14" stroke-width="1"/>

  <!-- KPI Trio -->
  <g transform="translate(88, 366)">
    <rect x="0" y="0" width="224" height="160" rx="6" fill="#F4F1EB" stroke="#1A1C1A" stroke-opacity="0.08"/>
    <text x="24" y="42" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="16">${lang === 'zh' ? '今日专注时长' : 'TODAY FOCUS'}</text>
    <text x="24" y="108" fill="#1A1C1A" font-family="Noto Serif SC,Georgia,serif" font-size="52" font-weight="700">${summary.todayMinutes}</text>
    <text x="24" y="138" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="15">${lang === 'zh' ? `分钟 · ${summary.todayCount} 柱香` : `min · ${summary.todayCount} sessions`}</text>

    <rect x="250" y="0" width="224" height="160" rx="6" fill="#FBF9F4" stroke="${pal.accent}" stroke-opacity="0.34"/>
    <polygon points="462,0 474,0 474,12" fill="${pal.accent}"/>
    <text x="274" y="42" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="16">${lang === 'zh' ? '连续修习' : 'STREAK'}</text>
    <text x="274" y="108" fill="${pal.accent}" font-family="Noto Serif SC,Georgia,serif" font-size="52" font-weight="700">${summary.streakDays}</text>
    <text x="274" y="138" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="15">${lang === 'zh' ? '天不辍' : 'days running'}</text>

    <rect x="500" y="0" width="224" height="160" rx="6" fill="#F4F1EB" stroke="#1A1C1A" stroke-opacity="0.08"/>
    <text x="524" y="42" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="16">${lang === 'zh' ? '累计功课' : 'LIFETIME'}</text>
    <text x="524" y="108" fill="#1A1C1A" font-family="Noto Serif SC,Georgia,serif" font-size="52" font-weight="700">${summary.totalMinutes}</text>
    <text x="524" y="138" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="15">${lang === 'zh' ? `分钟 · 共 ${summary.totalSessions} 次` : `min · ${summary.totalSessions} total`}</text>
  </g>

  <!-- Active Intention -->
  <rect x="88" y="560" width="724" height="74" rx="4" fill="#F4F1EB" stroke="#1A1C1A" stroke-opacity="0.08"/>
  <rect x="88" y="560" width="4" height="74" fill="${pal.accent}"/>
  <text x="114" y="590" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="14">${lang === 'zh' ? '当前铭牌' : 'FOCUS INTENTION'}</text>
  <text x="114" y="618" fill="#1A1C1A" font-family="Noto Serif SC,Microsoft YaHei,sans-serif" font-size="21" font-weight="600">${esc(taskLine)}</text>

  <!-- 12-Week Ink Heatmap -->
  <text x="88" y="672" fill="#4A504C" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="15">${lang === 'zh' ? '十二周静心热力印谱（84 日）' : '12-WEEK FOCUS CHRONICLE (84 DAYS)'}</text>
  ${cells}

  <!-- Bottom Colophon -->
  <line x1="88" y1="${H - 118}" x2="${W - 88}" y2="${H - 118}" stroke="#1A1C1A" stroke-opacity="0.12" stroke-width="1"/>
  <text x="88" y="${H - 64}" fill="#4A504C" font-family="Noto Serif SC,Songti SC,serif" font-size="18" letter-spacing="4">墨分五色 · 气韵生动</text>
  ${watermark}
</svg>`;
}
