const CHART_DEFAULTS = {
  GRID: 'rgba(255,255,255,0.06)',
  AXIS: '#475569',
  TOOLTIP: '#1A2638',
  LEGEND: '#94A3B8',
};

// Advisor segment colors (R-series)
const SEG = {
  oc: '#2563EB', ecco: '#16A34A',
  agg: '#D97706', tamp: '#7C3AED'
};

// Compliance operator colors (CO-series)
const CO = {
  agg: '#0891B2', ecco: '#0D9488',
  tamp: '#6366F1', icco: '#BE185D'
};

const SOFT = {
  oc: 'rgba(37,99,235,', ecco: 'rgba(22,163,74,',
  agg: 'rgba(217,119,6,', tamp: 'rgba(124,58,237,'
};

const GRID_COLOR = CHART_DEFAULTS.GRID;
const AXIS_COLOR = CHART_DEFAULTS.AXIS;
const LEGEND_COLOR = CHART_DEFAULTS.LEGEND;

const darkTooltip = {
  backgroundColor: CHART_DEFAULTS.TOOLTIP,
  borderColor: 'rgba(255,255,255,0.12)',
  borderWidth: 1,
  titleColor: '#F1F5F9',
  bodyColor: '#94A3B8',
  padding: 12,
  cornerRadius: 8,
  displayColors: true,
  boxWidth: 10,
  boxHeight: 10,
  boxPadding: 4,
};

// Apply Chart.js global defaults
if (typeof Chart !== 'undefined') {
  Chart.defaults.color = CHART_DEFAULTS.AXIS;
  Chart.defaults.borderColor = CHART_DEFAULTS.GRID;
  Chart.defaults.font.family = "'DM Sans', system-ui, sans-serif";
  Chart.defaults.font.size = 11;
  Chart.defaults.animation = { duration: 900, easing: 'easeInOutQuart' };
  Chart.defaults.responsive = true;
  Chart.defaults.maintainAspectRatio = false;
}

// Global scope to store chart instances for modals
window.atlasCharts = {};

function hexToRgb(hex) {
  const r = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return r ? [parseInt(r[1], 16), parseInt(r[2], 16), parseInt(r[3], 16)] : [37, 99, 235];
}

function formatValue(v, type = 'number') {
  if (v === null || v === undefined) return 'N/A';
  if (type === 'pct') return (v * 100).toFixed(1) + '%';
  if (type === 'usd') return '$' + (v >= 1e6 ? (v / 1e6).toFixed(0) + 'M' : (v / 1e3).toFixed(0) + 'K');
  if (type === 'bps') return (v * 10000).toFixed(0) + ' bps';
  if (type === 'score') return v.toFixed(1);
  return v;
}

function formatDelta(a, b, type = 'number') {
  if (a === null || b === null) return `<span class="delta-neutral">N/A</span>`;
  const d = a - b;
  const str = Math.abs(d) > 0 ? (d > 0 ? '+' : '') + formatValue(d, type) : '0';
  return `<span class="${d > 0 ? 'delta-positive' : d < 0 ? 'delta-negative' : 'delta-neutral'}">${str}</span>`;
}

function calcPercentile(value, distribution) {
  const sorted = [...distribution].filter(v => v !== null).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const below = sorted.filter(v => v < value).length;
  return Math.round((below / sorted.length) * 100);
}

// Chart visual enhancers
function createAreaGradient(ctx, color, height = 300) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  const [r, g, b] = hexToRgb(color);
  gradient.addColorStop(0, `rgba(${r},${g},${b},0.25)`);
  gradient.addColorStop(0.6, `rgba(${r},${g},${b},0.08)`);
  gradient.addColorStop(1, `rgba(${r},${g},${b},0.00)`);
  return gradient;
}

function createBarGradient(ctx, color, chartArea) {
  if (!chartArea) return color; // Fallback during init
  const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  const [r, g, b] = hexToRgb(color);
  gradient.addColorStop(0, `rgba(${r},${g},${b},0.90)`);
  gradient.addColorStop(1, `rgba(${r},${g},${b},0.55)`);
  return gradient;
}

// Heat grid color logic (5-stop ramp)
function heatCellStyle(value, max) {
  const pct = value / max;
  if (pct > 0.80) return { bg: `rgba(239,68,68,0.88)`, text: '#fff' };
  if (pct > 0.60) return { bg: `rgba(249,115,22,0.78)`, text: '#fff' };
  if (pct > 0.40) return { bg: `rgba(234,179,8,0.70)`, text: '#1A2638' };
  if (pct > 0.20) return { bg: `rgba(59,130,246,0.55)`, text: '#fff' };
  return { bg: `rgba(148,163,184,0.18)`, text: '#94A3B8' };
}

const glowPlugin = {
  id: 'segmentGlow',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    chart.data.datasets.forEach((ds, i) => {
      if (ds._isActive && ds.borderColor && chart.isDatasetVisible(i)) {
        ctx.save();
        ctx.shadowColor = ds.borderColor;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = ds.borderColor;
        ctx.lineWidth = ds.borderWidth || 2;
        ctx.stroke();
        ctx.restore();
      }
    });
  }
};
if (typeof Chart !== 'undefined') Chart.register(glowPlugin);

// Filter Controller
function createChartFilter(chartInstance, filterBarEl, dataMap, defaultFilters = ['all']) {
  let activeFilters = new Set(defaultFilters);

  filterBarEl.addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    const key = pill.dataset.segment || pill.dataset.range || pill.dataset.view;
    if (!key) return;

    if (key === 'all') {
      activeFilters = new Set(['all']);
      filterBarEl.querySelectorAll('.filter-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.segment === 'all' || !p.dataset.segment);
      });
    } else {
      activeFilters.delete('all');
      filterBarEl.querySelector('[data-segment="all"]')?.classList.remove('active');
      if (activeFilters.has(key)) activeFilters.delete(key);
      else activeFilters.add(key);
      pill.classList.toggle('active');
    }

    chartInstance.data.datasets.forEach((ds, i) => {
      const dsKey = ds._filterKey;
      if (!dsKey || dsKey === 'yourfirm') return; // never hide Your Firm
      const show = activeFilters.has('all') || activeFilters.has(dsKey);
      chartInstance.setDatasetVisibility(i, show);
      ds._isActive = show && !activeFilters.has('all'); // for glow plugin
    });
    chartInstance.update('active');
  });
}

// Table logic
function renderChartTable(tableId, columns, rows, yourFirmPredicate) {
  const table = document.getElementById(tableId);
  if (!table) return;
  const thead = table.querySelector('thead tr');
  const tbody = table.querySelector('tbody');

  thead.innerHTML = columns.map(col =>
    `<th ${col.sortable ? 'class="sortable" data-sort="' + col.key + '"' : ''}>
       ${col.label} ${col.sortable ? '<span class="sort-icon">↕</span>' : ''}
     </th>`
  ).join('');

  tbody.innerHTML = rows.map(row => {
    const isYourFirm = yourFirmPredicate(row);
    return `<tr class="${isYourFirm ? 'your-firm-row' : ''}">
      ${columns.map(col => {
      let val = row[col.key];
      if (col.format === 'pct') val = (val * 100).toFixed(1) + '%';
      if (col.format === 'usd') val = '$' + (val / 1000).toFixed(0) + 'K';
      if (col.format === 'bps') val = (val * 10000).toFixed(0) + ' bps';
      if (col.delta && row[col.peerKey]) {
        const diff = row[col.key] - row[col.peerKey];
        const cls = diff > 0 ? 'delta-positive' : diff < 0 ? 'delta-negative' : 'delta-neutral';
        val += ` <span class="${cls}">${diff > 0 ? '+' : ''}${diff.toFixed(1)}</span>`;
      }
      if (col.key === 'segment') {
        val = `<div class="segment-dot-cell">
            <div class="seg-dot" style="background:${SEG[row.segKey] || CO[row.segKey] || row.color || '#fff'}"></div>
            ${val}
            ${isYourFirm ? '<span class="your-firm-tag" style="font-size:9px;padding:1px 5px">Your Firm</span>' : ''}
          </div>`;
      }
      return `<td>${val}</td>`;
    }).join('')}
    </tr>`;
  }).join('');

  makeSortable(tableId);
  updateTableFooter(tableId, rows.length);
}

function updateTableFooter(tableId, total, showing = total) {
  const table = document.getElementById(tableId);
  if (!table) return;
  const footer = table.closest('.chart-card-wrapper')?.querySelector('.table-meta');
  if (footer) footer.textContent = `Showing ${showing} of ${total} rows`;
}

function toggleDataTable(chartId) {
  const wrap = document.getElementById(`${chartId}-table`);
  if (!wrap) return;
  const btn = wrap.previousElementSibling.querySelector('[onclick*="toggleDataTable"]');
  const isOpen = wrap.classList.contains('open');
  wrap.classList.toggle('open');
  wrap.setAttribute('aria-hidden', isOpen);
  if (btn) btn.innerHTML = isOpen ? '⊞ View Data Table' : '⊟ Hide Data Table';
}

function makeSortable(tableId) {
  const table = document.getElementById(tableId);
  if (!table) return;
  table.querySelectorAll('th.sortable').forEach(th => {
    // avoid attaching multiple listeners
    const newTh = th.cloneNode(true);
    th.parentNode.replaceChild(newTh, th);
    newTh.addEventListener('click', () => {
      const col = [...newTh.parentElement.children].indexOf(newTh);
      const tbody = table.querySelector('tbody');
      const rows = [...tbody.querySelectorAll('tr')];
      const isAsc = newTh.classList.contains('sorted-asc');
      table.querySelectorAll('th').forEach(t => t.classList.remove('sorted-asc', 'sorted-desc'));
      newTh.classList.add(isAsc ? 'sorted-desc' : 'sorted-asc');
      rows.sort((a, b) => {
        const av = a.cells[col].textContent.replace(/[%$,+\sa-zA-Z]/g, '').trim();
        const bv = b.cells[col].textContent.replace(/[%$,+\sa-zA-Z]/g, '').trim();
        const n = isAsc ? -1 : 1;
        return isNaN(av - bv) ? a.cells[col].textContent.localeCompare(b.cells[col].textContent) * n : (av - bv) * n;
      });
      rows.forEach(r => tbody.appendChild(r));
    });
  });
}

function exportCSV(chartId) {
  const table = document.getElementById(`${chartId}-tbl`);
  if (!table) return;
  const rows = [...table.querySelectorAll('tr')];
  const csv = rows.map(r =>
    [...r.querySelectorAll('th,td')]
      .map(c => `"${c.textContent.trim().replace(/"/g, '""')}"`)
      .join(',')
  ).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), {
    href: url, download: `atlas-${chartId}-data.csv`
  });
  a.click();
  URL.revokeObjectURL(url);
}

// Modal logic
let modalChartInstance = null;

function openChartModal(chartId) {
  const overlay = document.getElementById('chartModal');
  if (!overlay) return;

  const originalChart = window.atlasCharts[chartId];
  if (!originalChart) return;

  const card = document.getElementById(chartId).closest('.card, .chart-card-wrapper');
  const title = card?.querySelector('.card-title')?.textContent || 'Chart Detail';
  const sub = card?.querySelector('.card-sub')?.textContent || '';
  const insight = card?.querySelector('.insight-strip')?.cloneNode(true);

  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalSub').textContent = sub;

  const insightContainer = document.getElementById('modalInsight');
  insightContainer.innerHTML = '';
  if (insight) {
    insight.style.marginBottom = '0';
    insightContainer.appendChild(insight);
    insightContainer.style.display = 'flex';
  } else {
    insightContainer.style.display = 'none';
  }

  const tableWrap = document.getElementById(`${chartId}-table`)?.cloneNode(true);
  const modalTableContainer = document.getElementById('modalTableContainer');
  modalTableContainer.innerHTML = '';
  if (tableWrap) {
    tableWrap.classList.add('open');
    tableWrap.style.marginTop = '24px';
    modalTableContainer.appendChild(tableWrap);
  }

  const ctx = document.getElementById('modalCanvas').getContext('2d');
  if (modalChartInstance) modalChartInstance.destroy();

  // Clone config
  const config = {
    type: originalChart.config.type,
    data: JSON.parse(JSON.stringify(originalChart.data)),
    options: Object.assign({}, originalChart.options, {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 0 } // no animate on open
    })
  };

  modalChartInstance = new Chart(ctx, config);
  overlay.classList.add('open');
  overlay.setAttribute('aria-hidden', 'false');
}

function closeChartModal() {
  const overlay = document.getElementById('chartModal');
  if (overlay) {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }
}

function downloadChartPNG() {
  const canvas = document.getElementById('modalCanvas');
  const link = document.createElement('a');
  link.download = 'atlas-chart.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function copyModalLink() {
  navigator.clipboard.writeText(window.location.href);
  alert('Link copied to clipboard');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeChartModal();
});

function toggleInsightPanel() {
  const body = document.querySelector('.insight-ai-body');
  if (!body) return;
  body.classList.toggle('open');
  const toggle = document.querySelector('.insight-ai-toggle');
  if (toggle) toggle.textContent = body.classList.contains('open') ? '▲' : '▼';
}

function renderSparkline(canvasId, data, color) {
  const el = document.getElementById(canvasId);
  if (!el || typeof Chart === 'undefined') return;
  new Chart(el, {
    type: 'line',
    data: {
      labels: data.map((_, i) => i), datasets: [{
        data, borderColor: color, borderWidth: 1.5,
        pointRadius: 0, tension: 0.4, fill: false
      }]
    },
    options: {
      animation: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: { x: { display: false }, y: { display: false } },
      responsive: false,
      maintainAspectRatio: false
    }
  });
}

/**
 * ATLAS CROSS-SEGMENT TOGGLE SYSTEM v2.0
 */
const AtlasSegmentState = {
  mode: 'within',           // 'within' | 'cross'
  activeSegment: 'oc',      // subscriber's segment
  charts: new Map(),        // chartId → Chart instance
  listeners: new Set(),     // registered update callbacks

  setMode(newMode) {
    this.mode = newMode;
    this.notifyAll();
  },

  register(chartId, chartInstance, dataConfig) {
    this.charts.set(chartId, { chart: chartInstance, config: dataConfig });
  },

  notifyAll() {
    document.querySelectorAll('.chart-area canvas').forEach(c => {
      c.style.transition = 'opacity 0.2s ease';
      c.style.opacity = '0';
    });

    setTimeout(() => {
      this.charts.forEach(({ chart, config }) => {
        const newDatasets = this.mode === 'within'
          ? config.withinSegment
          : config.crossSegment;

        chart.data.datasets = newDatasets;
        if (chart.options.scales && chart.options.scales.y) {
          chart.options.scales.y.min = undefined;
          chart.options.scales.y.max = undefined;
        }

        chart.update('active');
      });

      document.querySelectorAll('[data-legend-for]').forEach(legendEl => {
        const chartId = legendEl.dataset.legendFor;
        const entry = this.charts.get(chartId);
        if (entry) AtlasLegend.rebuild(legendEl, entry.chart, this.mode);
      });

      const pill = document.querySelector('.segment-mode-label');
      if (pill) {
        pill.textContent = this.mode === 'within'
          ? 'Within Segment — OC'
          : 'Cross-Segment — All 4';
      }

      document.querySelectorAll('.chart-area canvas').forEach(c => {
        c.style.opacity = '1';
      });
    }, 220);
  }
};

const AtlasLegend = {
  rebuild(container, chart, mode) {
    const SEG_LABELS = { oc: 'OC', ecco: 'eCCO', agg: 'AGG', tamp: 'TAMP' };
    container.innerHTML = '';
    chart.data.datasets.forEach(ds => {
      if (ds.label === 'Your Firm') {
        container.innerHTML += `
          <div class="legend-item">
            <span class="your-firm-dot"></span>
            <span style="color:#F1F5F9;font-size:12px">Your Firm</span>
          </div>`;
      } else if (ds.label === 'Peer Median' || ds.label === 'Peer Median (All)') {
        container.innerHTML += `
          <div class="legend-item">
            <div class="legend-dash"></div>
            <span style="color:#94A3B8;font-size:12px">Peer Median</span>
          </div>`;
      } else {
        const dotColor = ds.borderColor || ds.backgroundColor;
        container.innerHTML += `
          <div class="legend-item">
            <div class="legend-dot" style="background:${dotColor}"></div>
            <span style="color:#94A3B8;font-size:12px">${ds.label}</span>
          </div>`;
      }
    });
  }
};

function initSegmentToggle() {
  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      AtlasSegmentState.setMode(this.dataset.mode);
    });
  });
}

function initCardInteractions() {
  document.querySelectorAll('.card').forEach(card => {
    card.addEventListener('mouseenter', () => {
      card.style.borderColor = 'rgba(255,255,255,0.14)';
      card.style.boxShadow = '0 0 0 1px rgba(37,99,235,0.18), 0 8px 24px rgba(0,0,0,0.32)';
      card.style.transform = 'translateY(-1px)';
    });
    card.addEventListener('mouseleave', () => {
      card.style.borderColor = '';
      card.style.boxShadow = '';
      card.style.transform = '';
    });
  });
}

function initStatDrill() {
  document.querySelectorAll('.stat-tile').forEach(tile => {
    tile.style.cursor = 'pointer';
    tile.setAttribute('aria-expanded', 'false');

    tile.addEventListener('click', function () {
      const isOpen = this.getAttribute('aria-expanded') === 'true';
      document.querySelectorAll('.stat-tile').forEach(t => {
        t.setAttribute('aria-expanded', 'false');
        const panel = t.nextElementSibling;
        if (panel && panel.classList.contains('drill-panel')) {
          panel.style.maxHeight = '0';
          panel.style.opacity = '0';
        }
      });

      if (!isOpen) {
        this.setAttribute('aria-expanded', 'true');
        let panel = this.nextElementSibling;
        if (!panel || !panel.classList.contains('drill-panel')) {
          panel = document.createElement('div');
          panel.className = 'drill-panel';
          panel.innerHTML = `
            <div class="drill-inner">
              <span class="drill-label">Trend context loading…</span>
              <div class="drill-sparkline" id="spark-${Date.now()}"></div>
            </div>`;
          this.parentNode.insertBefore(panel, this.nextSibling);
        }
        panel.style.maxHeight = '120px';
        panel.style.opacity = '1';
      }
    });
  });
}

function initNavAnimations() {
  document.querySelectorAll('.nav-link:not([aria-disabled="true"])').forEach(link => {
    link.addEventListener('click', function (e) {
      const ripple = document.createElement('span');
      ripple.style.cssText = `
        position:absolute; border-radius:50%;
        background:rgba(37,99,235,0.25);
        width:100%; height:100%; top:0; left:0;
        transform:scale(0); animation:navRipple 0.4s ease-out forwards;
        pointer-events:none;
      `;
      this.style.position = 'relative';
      this.style.overflow = 'hidden';
      this.appendChild(ripple);
      setTimeout(() => ripple.remove(), 450);
    });
  });
}

function initTickerInteraction() {
  const track = document.querySelector('.ticker-track');
  if (!track) return;
  track.addEventListener('mouseenter', () => track.style.animationPlayState = 'paused');
  track.addEventListener('mouseleave', () => track.style.animationPlayState = 'running');
}

const AtlasPopover = {
  el: null,
  show({ x, y, title, lines }) {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = 'atlas-popover';
      this.el.style.cssText = `
        position:fixed; z-index:9999; pointer-events:none;
        background:#1A2638; border:1px solid rgba(255,255,255,0.12);
        border-radius:10px; padding:14px 16px; min-width:200px;
        box-shadow:0 8px 32px rgba(0,0,0,0.5);
        font-family:'DM Sans',sans-serif; font-size:12px;
        transition:opacity 0.15s ease, transform 0.15s ease;
      `;
      document.body.appendChild(this.el);
    }
    const html = `
      <div style="color:#F1F5F9;font-weight:600;margin-bottom:8px;font-size:13px">${title}</div>
      ${lines.map(l => `
        <div style="display:flex;justify-content:space-between;gap:16px;margin-bottom:4px">
          <span style="color:#475569">${l.label}</span>
          <span style="color:#94A3B8">${l.value}</span>
        </div>`).join('')}`;
    this.el.innerHTML = html;
    this.el.style.left = `${Math.min(x + 12, window.innerWidth - 240)}px`;
    this.el.style.top = `${Math.min(y - 20, window.innerHeight - 180)}px`;
    this.el.style.opacity = '1';
    this.el.style.transform = 'scale(1)';
    clearTimeout(this._hide);
    this._hide = setTimeout(() => this.hide(), 4000);
  },
  hide() {
    if (this.el) {
      this.el.style.opacity = '0';
      this.el.style.transform = 'scale(0.96)';
    }
  }
};
document.addEventListener('click', () => AtlasPopover.hide());

const AtlasCommandPalette = {
  items: [
    { label: 'Dashboard', path: 'index.html', icon: '⬡', tag: 'Home' },
    { label: 'R-1 · AUM Concentration', path: 'firm-benchmarks.html', icon: '▣', tag: 'R-series' },
    { label: 'R-2 · Compliance', path: 'firm-benchmarks.html#r2', icon: '▣', tag: 'R-series' },
    { label: 'R-3 · Technology Stack', path: 'firm-benchmarks.html#r3', icon: '▣', tag: 'R-series' },
    { label: 'R-4 · Compliance Cost', path: 'firm-benchmarks.html#r4', icon: '▣', tag: 'R-series' },
    { label: 'CO-1 · Compliance Practice', path: 'compliance-practice.html', icon: '◈', tag: 'CO-series' },
    { label: 'CO-4 · Advisor-CO Alignment', path: 'compliance-practice.html#co4', icon: '◈', tag: 'CO-series' },
    { label: 'CO-6 · Marketing Review', path: 'compliance-practice.html#co6', icon: '◈', tag: 'CO-series' },
    { label: 'Insights Explorer', path: 'atlas-insights-explorer.html', icon: '✦', tag: 'New' }
  ],

  render() {
    const el = document.getElementById('atlas-cmd');
    if (!el) return;
    const q = document.getElementById('atlas-cmd-input').value.toLowerCase();
    const filtered = this.items.filter(i =>
      i.label.toLowerCase().includes(q) || i.tag.toLowerCase().includes(q)
    );
    document.getElementById('atlas-cmd-list').innerHTML = filtered.map((item, idx) => `
      <a href="${item.path}" class="cmd-item" data-idx="${idx}">
        <span class="cmd-icon">${item.icon}</span>
        <span class="cmd-label">${item.label}</span>
        <span class="cmd-tag">${item.tag}</span>
      </a>`).join('');
  },

  open() {
    const el = document.getElementById('atlas-cmd');
    if (!el) return;
    el.style.display = 'flex';
    document.getElementById('atlas-cmd-input').value = '';
    document.getElementById('atlas-cmd-input').focus();
    this.render();
  },

  close() {
    const el = document.getElementById('atlas-cmd');
    if (el) el.style.display = 'none';
  },

  init() {
    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        this.open();
      }
      if (e.key === 'Escape') this.close();
    });
    document.getElementById('atlas-cmd-input')
      ?.addEventListener('input', () => this.render());
    document.getElementById('atlas-cmd-overlay')
      ?.addEventListener('click', () => this.close());
  }
};

const AtlasAnnotations = {
  notes: new Map(),

  addNote(chartId, dataIndex, text) {
    const key = `${chartId}:${dataIndex}`;
    this.notes.set(key, { text, timestamp: new Date().toLocaleString(), author: 'Your Firm Analyst' });
    this.renderBadges(chartId);
  },

  renderBadges(chartId) {
    const entry = AtlasSegmentState.charts.get(chartId);
    if (!entry) return;
  },

  promptNote(chartId, dataIndex, label) {
    const existing = this.notes.get(`${chartId}:${dataIndex}`);
    const text = prompt(
      `Add analyst note for ${label}:\n(Existing: ${existing?.text || 'none'})`,
      existing?.text || ''
    );
    if (text !== null) this.addNote(chartId, dataIndex, text.trim());
  }
};

function renderBenchmarkSparkline(containerId, data, color) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const W = 120, H = 36;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * W;
    const y = H - ((v - min) / range) * (H - 6) - 3;
    return `${x},${y}`;
  }).join(' ');

  const lastPt = points.split(' ').pop().split(',');

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:${W}px;height:${H}px;overflow:visible">
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="1.5"
        stroke-linejoin="round" opacity="0.7"/>
      <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="3"
        fill="${color}" stroke="#111827" stroke-width="1.5"/>
    </svg>
    <span style="font-size:10px;color:#475569;margin-top:2px;display:block">
      6-quarter trend
    </span>`;
}

const AtlasExport = {
  toCSV(chartId, filename) {
    const entry = AtlasSegmentState.charts.get(chartId);
    if (!entry) return;
    const { chart } = entry;
    const labels = chart.data.labels;
    const datasets = chart.data.datasets.filter(ds => ds.label !== 'Your Firm');

    const header = ['Period', ...datasets.map(ds => ds.label)].join(',');
    const rows = labels.map((label, i) =>
      [label, ...datasets.map(ds => ds.data[i] ?? '')].join(',')
    );

    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atlas-${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
};

const AtlasConfidenceTier = {
  current: 2,
  thresholds: { 1: 25, 2: 100, 3: 300, 4: 999 },
  current_n: 67,
  next_n: 100,

  render(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const pct = Math.round((this.current_n / this.next_n) * 100);
    el.innerHTML = `
      <div class="tier-banner">
        <div class="tier-badge tier-${this.current}">
          ${this.current === 4 ? '✓ High Confidence' : `Tier ${this.current}`}
        </div>
        <div class="tier-progress-wrap">
          <div class="tier-progress-bar" style="width:${pct}%"></div>
        </div>
        <span class="tier-note">${this.current_n} of ${this.next_n} respondents for Tier ${this.current + 1}</span>
      </div>`;
  }
};

// Global Initialization
document.addEventListener('DOMContentLoaded', () => {
  initSegmentToggle();
  initCardInteractions();
  initStatDrill();
  initNavAnimations();
  initTickerInteraction();
  AtlasCommandPalette.init();
});

// Enhanced Tooltip (used globally by Charts)
const enhancedTooltip = {
  ...darkTooltip,
  usePointStyle: true,
  callbacks: {
    title: (items) => {
      const label = items[0].label;
      return `Period: ${label}`;
    },
    label: (ctx) => {
      const val = ctx.parsed.y ?? ctx.parsed.x;
      const formatted = typeof val === 'number' ? val.toFixed(1) + '%' : val;
      return `  ${ctx.dataset.label}: ${formatted}`;
    },
    afterBody: (items) => {
      return ['', '  Hover a dot for firm-level detail'];
    },
    footer: (items) => {
      if (AtlasSegmentState.mode === 'cross') {
        return 'Cross-segment view — all 4 advisor types';
      }
      return 'Within-segment view — OC firms only';
    }
  },
  footerColor: '#475569',
  footerFont: { size: 10, style: 'italic' }
};

const enhancedOnClick = (event, elements, chart) => {
  if (!elements.length) return;
  const el = elements[0];
  const ds = chart.data.datasets[el.datasetIndex];
  const label = chart.data.labels[el.index];
  const value = ds.data[el.index];

  let chartId = null;
  for (const [id, entry] of AtlasSegmentState.charts.entries()) {
    if (entry.chart === chart) { chartId = id; break; }
  }

  if (event.native && event.native.shiftKey && chartId) {
    AtlasAnnotations.promptNote(chartId, el.index, label);
  } else {
    AtlasPopover.show({
      x: event.x,
      y: event.y,
      title: ds.label === 'Your Firm' ? 'Your Firm Detail' : `${ds.label} — ${label}`,
      lines: [
        { label: 'Value', value: typeof value === 'number' ? `${Number(value).toFixed(2)}%` : value },
        { label: 'Segment', value: ds.label },
        { label: 'Period', value: label },
        { label: 'vs Peer Median', value: 'Click cross-reference for drill-down' }
      ]
    });
  }
};
