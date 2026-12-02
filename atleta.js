/* =========================================================
   TRACKERGYM - SEZIONE ATLETA:
   STATISTICHE, STORICO CALENDARIO, INSERIMENTO MANUALE,
   MISURE, PLICHE E BACKUP
   ========================================================= */

const AtletaManager = {
  activeTab: 'statistiche', // 'statistiche' | 'storico' | 'misure'
  statsCategory: 'Sala Pesi',
  historyCategory: 'Tutti',
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(), // 0 - 11
  selectedDateKey: null,
  historySearch: '',
  selectedExerciseChart: '',
  chartMetric: 'maxWeight', // 'maxWeight' | 'est1RM'
  volumeRange: 'all',       // '30d' | 'all'

  _renderCategoryChips(items, activeId, attrName) {
    return `
      <div class="category-filter-row" style="margin-bottom:0;">
        ${items.map(item => {
          const isActive = activeId === item.id;
          const activeStyle = isActive && item.color
            ? `background:${item.softBg}; border-color:${item.border}; color:${item.textColor};`
            : '';
          return `
            <button type="button" class="category-chip ${isActive ? 'active' : ''}" ${attrName}="${escapeHTML(item.id)}" style="${activeStyle}">
              ${item.color ? `<span class="category-badge-dot" style="background:${item.color};"></span>` : ''}
              <span>${escapeHTML(item.label)}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  },

  /* 1. AGGIORNA HEADER PROFILO E CONTENUTO DEL TAB ATTIVO */
  render() {
    this._renderProfileHeader();
    this._syncTabButtons();

    if (this.activeTab === 'statistiche') {
      this._renderStatistiche();
    } else if (this.activeTab === 'storico') {
      this._renderStorico();
    } else if (this.activeTab === 'misure') {
      this._renderMisure();
    }
  },

  setTab(tabName) {
    this.activeTab = tabName;
    this.render();
  },

  _renderProfileHeader() {
    const p = DB.state.profile;
    const nameEl = document.getElementById('profile-name');
    const subEl = document.getElementById('profile-subtitle');
    if (nameEl) nameEl.textContent = p.name || 'Atleta';
    if (subEl) {
      const nWorkouts = DB.state.workouts.length;
      const label = nWorkouts === 1 ? '1 allenamento' : `${nWorkouts} allenamenti`;
      subEl.textContent = `TrackerGym • ${label}`;
    }
  },

  _syncTabButtons() {
    document.querySelectorAll('.atleta-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === this.activeTab);
    });
  },

  /* =========================================================
     TAB 1: STATISTICHE (Grafici, Record Massimali, Volume)
     ========================================================= */
  _renderStatistiche() {
    const container = document.getElementById('atleta-content');
    if (!container) return;

    const allWorkouts = DB.state.workouts;
    if (!allWorkouts || allWorkouts.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>Nessuna statistica ancora</h3>
          <p>Completa il tuo primo allenamento per vedere grafici di progressione, massimali e volume muscolare.</p>
          <button id="stats-start-btn" class="btn-primary-pill" style="max-width:260px;">
            Avvia allenamento
          </button>
        </div>
      `;
      const btn = document.getElementById('stats-start-btn');
      if (btn) btn.onclick = () => SchedeManager.openStartWorkoutSelector();
      return;
    }

    if (!DB.CATEGORIES.some(c => c.id === this.statsCategory)) {
      this.statsCategory = DB.DEFAULT_CATEGORY;
    }

    const catInfo = DB.getCategoryInfo(this.statsCategory);
    const catSwitcherHTML = this._renderCategoryChips(DB.CATEGORIES, this.statsCategory, 'data-stats-cat');
    const workouts = allWorkouts.filter(w => DB.normalizeCategory(w.categoria) === this.statsCategory);

    if (workouts.length === 0) {
      container.innerHTML = `
        ${catSwitcherHTML}
        <div class="empty-state">
          <h3>Nessuna statistica per ${escapeHTML(catInfo.label)}</h3>
          <p>Completa almeno un allenamento nella categoria ${escapeHTML(catInfo.label)} per visualizzare grafici, massimali e volumi dedicati.</p>
          <button id="stats-start-btn" class="btn-primary-pill" style="max-width:260px;">
            Avvia allenamento
          </button>
        </div>
      `;
      container.querySelectorAll('[data-stats-cat]').forEach(btn => {
        btn.onclick = () => {
          this.statsCategory = btn.dataset.statsCat;
          this._renderStatistiche();
        };
      });
      const btn = document.getElementById('stats-start-btn');
      if (btn) btn.onclick = () => SchedeManager.openStartWorkoutSelector();
      return;
    }

    const exerciseMap = new Map();
    const sortedWorkouts = [...workouts].sort((a, b) => new Date(a.date) - new Date(b.date));

    sortedWorkouts.forEach(w => {
      (w.esercizi || []).forEach(ex => {
        const done = (ex.sets || []).filter(s => s.completed && (parseFloat(s.peso) > 0 || parseInt(s.reps, 10) > 0));
        if (done.length === 0) return;

        const key = ex.nome.trim();
        if (!exerciseMap.has(key)) {
          exerciseMap.set(key, {
            nome: key,
            gruppo: ex.gruppo || 'Altro',
            history: [],
            bestWeight: 0,
            bestRepsAtBestWeight: 0,
            best1RM: 0,
            bestDate: w.date
          });
        }

        const entry = exerciseMap.get(key);
        let sessionMaxWeight = 0;
        let sessionBest1RM = 0;
        let sessionBestReps = 0;

        done.forEach(st => {
          const p = parseFloat(st.peso) || 0;
          const r = parseInt(st.reps, 10) || 0;
          const e1rm = DB.estimate1RM(p, r);

          if (p > sessionMaxWeight || (p === sessionMaxWeight && r > sessionBestReps)) {
            sessionMaxWeight = p;
            sessionBestReps = r;
          }
          if (e1rm > sessionBest1RM) sessionBest1RM = e1rm;

          if (p > entry.bestWeight || (p === entry.bestWeight && r > entry.bestRepsAtBestWeight)) {
            entry.bestWeight = p;
            entry.bestRepsAtBestWeight = r;
            entry.bestDate = w.date;
          }
          if (e1rm > entry.best1RM) {
            entry.best1RM = e1rm;
          }
        });

        entry.history.push({
          date: w.date,
          dateKey: w.dateKey,
          maxWeight: sessionMaxWeight,
          est1RM: sessionBest1RM
        });
      });
    });

    const exerciseNames = Array.from(exerciseMap.keys()).sort((a, b) => a.localeCompare(b, 'it'));
    if (!this.selectedExerciseChart || !exerciseMap.has(this.selectedExerciseChart)) {
      this.selectedExerciseChart = exerciseNames[0] || '';
    }

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const filteredForVolume = this.volumeRange === '30d'
      ? workouts.filter(w => new Date(w.date) >= cutoff)
      : workouts;

    const volumeByGroup = {};
    const setsByGroup = {};
    filteredForVolume.forEach(w => {
      (w.esercizi || []).forEach(ex => {
        const g = ex.gruppo || 'Altro';
        const done = (ex.sets || []).filter(s => s.completed);
        if (done.length === 0) return;

        if (!volumeByGroup[g]) volumeByGroup[g] = 0;
        if (!setsByGroup[g]) setsByGroup[g] = 0;

        done.forEach(st => {
          const p = parseFloat(st.peso) || 0;
          const r = parseInt(st.reps, 10) || 0;
          volumeByGroup[g] += p * r;
          setsByGroup[g] += 1;
        });
      });
    });

    const volumeEntries = Object.keys(setsByGroup)
      .map(g => ({ gruppo: g, volume: Math.round(volumeByGroup[g]), sets: setsByGroup[g] }))
      .sort((a, b) => b.volume - a.volume || b.sets - a.sets);

    const maxVol = volumeEntries.length > 0 ? Math.max(...volumeEntries.map(v => v.volume), 1) : 1;

    const selectedExData = exerciseMap.get(this.selectedExerciseChart);
    const chartHTML = selectedExData
      ? this._buildExerciseChartSVG(selectedExData.history, this.chartMetric, catInfo)
      : '<p style="color:var(--text-secondary); font-size:13px;">Completa serie con peso per generare il grafico.</p>';

    const prList = Array.from(exerciseMap.values())
      .filter(e => e.bestWeight > 0)
      .sort((a, b) => b.best1RM - a.best1RM);

    container.innerHTML = `
      ${catSwitcherHTML}

      <div class="card">
        <div class="card-header-row">
          <div class="card-title">Andamento esercizio</div>
          <div style="display:flex; gap:6px;">
            <button class="filter-chip ${this.chartMetric === 'maxWeight' ? 'active' : ''}" data-chart-metric="maxWeight" style="padding:5px 10px; font-size:11px;">Carico max</button>
            <button class="filter-chip ${this.chartMetric === 'est1RM' ? 'active' : ''}" data-chart-metric="est1RM" style="padding:5px 10px; font-size:11px;">1RM stimato</button>
          </div>
        </div>

        ${exerciseNames.length > 0 ? `
          <select id="stats-ex-select" class="form-select" style="padding:10px 12px; font-size:14px;">
            ${exerciseNames.map(name => `
              <option value="${escapeHTML(name)}" ${name === this.selectedExerciseChart ? 'selected' : ''}>
                ${escapeHTML(name)}
              </option>
            `).join('')}
          </select>
          <div class="chart-container">${chartHTML}</div>
        ` : `<p style="color:var(--text-secondary); font-size:13px;">Nessuna serie registrata finora.</p>`}
      </div>

      <div class="card">
        <div class="card-header-row">
          <div class="card-title">Volume per gruppo muscolare</div>
          <div style="display:flex; gap:6px;">
            <button class="filter-chip ${this.volumeRange === '30d' ? 'active' : ''}" data-vol-range="30d" style="padding:5px 10px; font-size:11px;">30 gg</button>
            <button class="filter-chip ${this.volumeRange === 'all' ? 'active' : ''}" data-vol-range="all" style="padding:5px 10px; font-size:11px;">Tutto</button>
          </div>
        </div>

        ${volumeEntries.length > 0 ? volumeEntries.map(item => {
          const pct = Math.max(6, Math.round((item.volume / maxVol) * 100));
          return `
            <div class="volume-bar-row">
              <div class="volume-bar-label">
                <span style="font-weight:700; display:flex; align-items:center; gap:6px;">
                  <span class="tag-dot" style="background:${DB.getTagColor(item.gruppo)};"></span>
                  ${escapeHTML(item.gruppo)}
                </span>
                <span style="color:var(--text-secondary);">
                  <strong style="color:var(--text-primary);">${item.volume.toLocaleString('it-IT')} kg</strong> (${item.sets} serie)
                </span>
              </div>
              <div class="volume-bar-track">
                <div class="volume-bar-fill" style="width:${pct}%; background:${catInfo.color};"></div>
              </div>
            </div>
          `;
        }).join('') : `<p style="color:var(--text-secondary); font-size:13px;">Nessun volume registrato in questo periodo.</p>`}
      </div>

      <div class="card">
        <div class="card-header-row">
          <div class="card-title">Record Massimali (PR)</div>
          <span style="font-size:12px; color:var(--text-secondary);">${prList.length} esercizi</span>
        </div>

        ${prList.length > 0 ? prList.map(item => `
          <div class="pr-row">
            <div>
              <div style="font-size:15px; font-weight:700;">${escapeHTML(item.nome)}</div>
              <div style="font-size:12px; color:var(--text-secondary);">
                ${escapeHTML(item.gruppo)} • Best: ${item.bestWeight} kg × ${item.bestRepsAtBestWeight}
              </div>
            </div>
            <div style="text-align:right;">
              <div class="pr-weight" style="color:${catInfo.textColor};">${item.best1RM} kg</div>
              <div style="font-size:11px; color:var(--text-secondary);">1RM stimato</div>
            </div>
          </div>
        `).join('') : `<p style="color:var(--text-secondary); font-size:13px;">Registra i pesi durante gli allenamenti per calcolare i tuoi massimali.</p>`}
      </div>
    `;

    container.querySelectorAll('[data-stats-cat]').forEach(btn => {
      btn.onclick = () => {
        this.statsCategory = btn.dataset.statsCat;
        this._renderStatistiche();
      };
    });

    const sel = document.getElementById('stats-ex-select');
    if (sel) {
      sel.onchange = (e) => {
        this.selectedExerciseChart = e.target.value;
        this._renderStatistiche();
      };
    }

    container.querySelectorAll('[data-chart-metric]').forEach(btn => {
      btn.onclick = () => {
        this.chartMetric = btn.dataset.chartMetric;
        this._renderStatistiche();
      };
    });

    container.querySelectorAll('[data-vol-range]').forEach(btn => {
      btn.onclick = () => {
        this.volumeRange = btn.dataset.volRange;
        this._renderStatistiche();
      };
    });
  },

  _buildExerciseChartSVG(history, metric, catInfo = DB.getCategoryInfo(DB.DEFAULT_CATEGORY)) {
    const data = history.map(h => ({
      date: h.date,
      val: metric === 'est1RM' ? h.est1RM : h.maxWeight
    })).filter(d => d.val > 0);

    if (data.length === 0) {
      return '<p style="color:var(--text-secondary); font-size:13px; padding:12px 0;">Nessun carico registrato per questo esercizio.</p>';
    }

    const W = 320;
    const H = 175;
    const padL = 38;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;

    const vals = data.map(d => d.val);
    let minVal = Math.min(...vals);
    let maxVal = Math.max(...vals);
    if (minVal === maxVal) {
      minVal = Math.max(0, minVal - 5);
      maxVal = maxVal + 5;
    } else {
      const margin = (maxVal - minVal) * 0.15;
      minVal = Math.max(0, minVal - margin);
      maxVal = maxVal + margin;
    }

    const getX = (i) => data.length === 1
      ? padL + chartW / 2
      : padL + (i / (data.length - 1)) * chartW;
    const getY = (v) => padT + chartH - ((v - minVal) / (maxVal - minVal)) * chartH;

    const points = data.map((d, i) => ({ x: getX(i), y: getY(d.val), ...d }));
    const polylinePts = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPts = `${points[0].x.toFixed(1)},${(padT + chartH).toFixed(1)} ${polylinePts} ${points[points.length - 1].x.toFixed(1)},${(padT + chartH).toFixed(1)}`;

    const gridLevels = [maxVal, (maxVal + minVal) / 2, minVal];
    const gridHTML = gridLevels.map(lv => {
      const y = getY(lv).toFixed(1);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3,3" />
        <text x="${padL - 6}" y="${Number(y) + 4}" fill="#98989f" font-size="10" text-anchor="end">${Math.round(lv)}</text>
      `;
    }).join('');

    const firstDate = formatDateIT(data[0].date).slice(0, 6);
    const lastDate = formatDateIT(data[data.length - 1].date).slice(0, 6);

    const latestVal = data[data.length - 1].val;
    const diff = data.length > 1 ? Math.round((latestVal - data[0].val) * 10) / 10 : 0;
    const diffColor = diff >= 0 ? 'var(--success)' : 'var(--danger)';
    const diffSign = diff > 0 ? '+' : '';

    const lineColor = catInfo.color || '#ff3b30';
    const textAccent = catInfo.textColor || 'var(--accent-bright)';

    return `
      <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:6px;">
        <div>
          <span style="font-size:22px; font-weight:900; color:${textAccent};">${latestVal} kg</span>
          <span style="font-size:12px; color:var(--text-secondary); margin-left:6px;">ultima seduta</span>
        </div>
        ${data.length > 1 ? `
          <span style="font-size:12px; font-weight:700; color:${diffColor};">
            ${diffSign}${diff} kg dal ${firstDate}
          </span>
        ` : ''}
      </div>

      <svg class="chart-svg" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="tgChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="${lineColor}" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${gridHTML}
        ${points.length > 1 ? `<polygon points="${areaPts}" fill="url(#tgChartGrad)" />` : ''}
        ${points.length > 1 ? `<polyline fill="none" stroke="${lineColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${polylinePts}" />` : ''}
        ${points.map(p => `
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="#000000" stroke="${lineColor}" stroke-width="2.4" />
        `).join('')}
        <text x="${padL}" y="${H - 6}" fill="#98989f" font-size="10" text-anchor="start">${firstDate}</text>
        ${data.length > 1 ? `<text x="${W - padR}" y="${H - 6}" fill="#98989f" font-size="10" text-anchor="end">${lastDate}</text>` : ''}
      </svg>
    `;
  },

  /* =========================================================
     TAB 2: STORICO (Ricerca + Inserimento manuale + Calendario)
     ========================================================= */
  _renderStorico() {
    const container = document.getElementById('atleta-content');
    if (!container) return;

    const workouts = DB.state.workouts;
    const historyFilterItems = [
      { id: 'Tutti', label: 'Tutti', color: null },
      ...DB.CATEGORIES
    ];
    const historyFilterHTML = this._renderCategoryChips(historyFilterItems, this.historyCategory, 'data-history-cat');

    const workoutsByCat = this.historyCategory === 'Tutti'
      ? workouts
      : workouts.filter(w => DB.normalizeCategory(w.categoria) === this.historyCategory);

    const catOrder = DB.CATEGORIES.map(c => c.id);
    const dateCategoriesMap = new Map();
    workoutsByCat.forEach(w => {
      if (!w.dateKey) return;
      const cat = DB.normalizeCategory(w.categoria);
      if (!dateCategoriesMap.has(w.dateKey)) {
        dateCategoriesMap.set(w.dateKey, new Set());
      }
      dateCategoriesMap.get(w.dateKey).add(cat);
    });

    const todayKey = getTodayYMD();

    const firstOfMonth = new Date(this.calYear, this.calMonth, 1);
    const daysInMonth = new Date(this.calYear, this.calMonth + 1, 0).getDate();
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const monthLabel = firstOfMonth.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });

    let calCells = '';
    for (let i = 0; i < startOffset; i++) {
      calCells += `<div class="calendar-day empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(this.calMonth + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      const key = `${this.calYear}-${mStr}-${dStr}`;
      const catsOnDay = dateCategoriesMap.has(key)
        ? Array.from(dateCategoriesMap.get(key)).sort((a, b) => {
            const ia = catOrder.indexOf(a);
            const ib = catOrder.indexOf(b);
            return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
          })
        : [];
      const isTrained = catsOnDay.length > 0;
      const isMulti = catsOnDay.length > 1;
      const isToday = key === todayKey;
      const isSelected = key === this.selectedDateKey;

      let dayStyle = '';
      if (catsOnDay.length === 1) {
        dayStyle = `background:${DB.getCategoryInfo(catsOnDay[0]).color};`;
      } else if (catsOnDay.length === 2) {
        const c0 = DB.getCategoryInfo(catsOnDay[0]).color;
        const c1 = DB.getCategoryInfo(catsOnDay[1]).color;
        dayStyle = `background:linear-gradient(135deg, ${c0} 0%, ${c0} 48%, ${c1} 52%, ${c1} 100%);`;
      } else if (catsOnDay.length > 2) {
        const step = 100 / catsOnDay.length;
        const stops = catsOnDay.map((cid, idx) => {
          const col = DB.getCategoryInfo(cid).color;
          return `${col} ${(idx * step).toFixed(1)}% ${((idx + 1) * step).toFixed(1)}%`;
        }).join(', ');
        dayStyle = `background:conic-gradient(${stops});`;
      }

      calCells += `
        <button type="button"
          class="calendar-day ${isTrained ? 'trained' : ''} ${isMulti ? 'trained-multi' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}"
          style="${dayStyle}"
          data-cal-date="${key}">
          ${d}
        </button>
      `;
    }

    const q = this.historySearch.trim().toLowerCase();
    const filteredWorkouts = [...workoutsByCat]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .filter(w => {
        if (this.selectedDateKey && w.dateKey !== this.selectedDateKey) return false;
        if (!q) return true;
        const inTitle = (w.dayNome || '').toLowerCase().includes(q) || (w.schedaNome || '').toLowerCase().includes(q);
        const inCat = DB.normalizeCategory(w.categoria).toLowerCase().includes(q);
        const inFeedback = (w.feedback || '').toLowerCase().includes(q);
        const inEx = (w.esercizi || []).some(e => (e.nome || '').toLowerCase().includes(q));
        return inTitle || inCat || inFeedback || inEx;
      });

    const listHTML = filteredWorkouts.length > 0
      ? filteredWorkouts.map(w => {
          const wCatInfo = DB.getCategoryInfo(w.categoria);
          const tagsHTML = (w.tags || []).map(tag => `
            <span class="tag-mini">
              <span class="tag-dot" style="background:${DB.getTagColor(tag)};"></span>
              ${escapeHTML(tag)}
            </span>
          `).join('');

          return `
            <div class="card" style="padding:16px; cursor:pointer;" data-open-workout="${w.id}">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                <div style="min-width:0;">
                  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <div style="font-size:16px; font-weight:800;">${escapeHTML(w.dayNome)}</div>
                    ${DB.renderCategoryBadge(w.categoria)}
                    ${(w.source === 'garmin' || w.avgHr > 0 || w.maxHr > 0 || w.calories > 0) ? `<span class="garmin-badge">Garmin</span>` : ''}
                  </div>
                  <div style="font-size:12px; color:var(--text-secondary); margin-top:3px;">
                    ${escapeHTML(w.schedaNome)} • ${formatDateIT(w.date)}
                  </div>
                </div>
                <div style="text-align:right; flex-shrink:0;">
                  <div style="font-size:14px; font-weight:800; color:${wCatInfo.textColor};">
                    ${(w.totalVolume || 0).toLocaleString('it-IT')} kg
                  </div>
                  <div style="font-size:11px; color:var(--text-secondary);">
                    ${formatSeconds(w.durationSec || 0)} • ${w.totalSets || 0} serie
                  </div>
                </div>
              </div>
              ${tagsHTML ? `<div class="day-tags-row" style="margin-top:10px;">${tagsHTML}</div>` : ''}
            </div>
          `;
        }).join('')
      : `
        <div class="card" style="text-align:center; padding:24px 16px;">
          <p style="color:var(--text-secondary); font-size:14px;">
            ${this.selectedDateKey
              ? `Nessun allenamento registrato il ${formatDateIT(this.selectedDateKey)}${this.historyCategory !== 'Tutti' ? ` (${escapeHTML(this.historyCategory)})` : ''}.`
              : 'Nessun allenamento trovato nello storico.'}
          </p>
        </div>
      `;

    const legendHTML = `
      <div class="calendar-legend">
        ${DB.CATEGORIES.map(c => `
          <span class="calendar-legend-item">
            <span class="category-badge-dot" style="background:${c.color}; width:8px; height:8px;"></span>
            <span>${escapeHTML(c.label)}</span>
          </span>
        `).join('')}
        ${DB.CATEGORIES.length >= 2 ? `
          <span class="calendar-legend-item">
            <span class="category-badge-dot" style="width:8px; height:8px; background:linear-gradient(135deg, ${DB.CATEGORIES[0].color} 50%, ${DB.CATEGORIES[1].color} 50%);"></span>
            <span>Entrambi</span>
          </span>
        ` : ''}
      </div>
    `;

    container.innerHTML = `
      <button id="btn-add-past-workout" class="btn-dashed-card" style="padding:14px;">
        <span class="plus-circle">+</span>
        <span>Registra allenamento passato</span>
      </button>

      ${historyFilterHTML}

      <div class="search-bar">
        <span style="color:var(--text-secondary);">🔍</span>
        <input id="history-search-input" type="search" placeholder="Cerca allenamenti, esercizi o note..."
          value="${escapeHTML(this.historySearch)}" autocomplete="off">
      </div>

      <div class="card">
        <div class="calendar-nav">
          <button id="cal-prev-month" class="icon-circle-btn" style="width:36px; height:36px;">‹</button>
          <div class="calendar-month-title">${escapeHTML(monthLabel)}</div>
          <button id="cal-next-month" class="icon-circle-btn" style="width:36px; height:36px;">›</button>
        </div>

        <div class="calendar-grid">
          <div class="calendar-dow">L</div>
          <div class="calendar-dow">M</div>
          <div class="calendar-dow">M</div>
          <div class="calendar-dow">G</div>
          <div class="calendar-dow">V</div>
          <div class="calendar-dow">S</div>
          <div class="calendar-dow">D</div>
          ${calCells}
        </div>

        ${legendHTML}

        ${this.selectedDateKey ? `
          <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center; font-size:13px;">
            <span style="color:var(--text-secondary);">Filtro giorno: <strong>${formatDateIT(this.selectedDateKey)}</strong></span>
            <button id="cal-clear-filter" class="btn-link-accent">Mostra tutti</button>
          </div>
        ` : ''}
      </div>

      <div style="display:flex; flex-direction:column; gap:10px;">
        ${listHTML}
      </div>
    `;

    container.querySelectorAll('[data-history-cat]').forEach(btn => {
      btn.onclick = () => {
        this.historyCategory = btn.dataset.historyCat;
        this._renderStorico();
      };
    });

    document.getElementById('btn-add-past-workout').onclick = () => {
      this.openManualWorkoutModal(this.selectedDateKey || getTodayYMD());
    };

    const searchEl = document.getElementById('history-search-input');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        this.historySearch = e.target.value;
        this._renderStorico();
        const refocused = document.getElementById('history-search-input');
        if (refocused) {
          refocused.focus();
          refocused.setSelectionRange(refocused.value.length, refocused.value.length);
        }
      });
    }

    document.getElementById('cal-prev-month').onclick = () => {
      this.calMonth -= 1;
      if (this.calMonth < 0) { this.calMonth = 11; this.calYear -= 1; }
      this._renderStorico();
    };

    document.getElementById('cal-next-month').onclick = () => {
      this.calMonth += 1;
      if (this.calMonth > 11) { this.calMonth = 0; this.calYear += 1; }
      this._renderStorico();
    };

    const clearBtn = document.getElementById('cal-clear-filter');
    if (clearBtn) {
      clearBtn.onclick = () => {
        this.selectedDateKey = null;
        this._renderStorico();
      };
    }

    container.querySelectorAll('[data-cal-date]').forEach(dayBtn => {
      dayBtn.onclick = () => {
        const key = dayBtn.dataset.calDate;
        this.selectedDateKey = (this.selectedDateKey === key) ? null : key;
        this._renderStorico();
      };
    });

    container.querySelectorAll('[data-open-workout]').forEach(card => {
      card.onclick = () => this.openWorkoutDetailModal(card.dataset.openWorkout);
    });
  },

  /* =========================================================
     INSERIMENTO MANUALE ALLENAMENTO PASSATO
     ========================================================= */
  openManualWorkoutModal(prefillDate = getTodayYMD()) {
    const schede = [...DB.state.schede].sort(
      (a, b) => new Date(b.dataInizio || 0) - new Date(a.dataInizio || 0)
    );

    if (schede.length === 0) {
      openModal(`
        <div class="modal-header">
          <span class="modal-title">Registra allenamento</span>
          <button class="icon-circle-btn" id="m-close">✕</button>
        </div>
        <div class="modal-body" style="text-align:center; padding:26px 16px;">
          <p style="color:var(--text-secondary); margin-bottom:16px; line-height:1.5;">
            Crea prima una scheda con almeno un giorno di allenamento per poter registrare una seduta passata.
          </p>
          <button id="m-go-new-scheda" class="btn-primary">+ Crea scheda</button>
        </div>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('m-go-new-scheda').onclick = () => SchedeManager.openSchedaForm();
      return;
    }

    // Stato temporaneo della finestra di inserimento manuale
    const draft = {
      dateKey: prefillDate || getTodayYMD(),
      schedaId: schede[0].id,
      dayId: (schede[0].giorni && schede[0].giorni[0]) ? schede[0].giorni[0].id : '',
      durationMin: 60,
      warmupMin: 10,
      stretchMin: 10,
      feedback: '',
      esercizi: []
    };

    const buildExercisesFromSelection = () => {
      const scheda = schede.find(s => s.id === draft.schedaId);
      const categoria = DB.normalizeCategory(scheda && scheda.categoria);
      const day = scheda && (scheda.giorni || []).find(d => d.id === draft.dayId);
      if (!day || !day.esercizi) {
        draft.esercizi = [];
        return;
      }

      const makeItem = (baseEx, tecnica, recupero, nSerie, note) => {
        const prev = DB.getLastExercisePerformance(baseEx.exerciseId, baseEx.nome, categoria);
        const sets = [];
        for (let i = 0; i < nSerie; i++) {
          const prevSet = prev && prev.sets && prev.sets[i] ? prev.sets[i] : null;
          sets.push({
            peso: '',
            reps: '',
            rpe: '',
            completed: false,
            placeholderPeso: prevSet ? String(prevSet.peso) : 'kg',
            placeholderReps: prevSet ? String(prevSet.reps) : (baseEx.ripetizioni || 'rep')
          });
        }
        return {
          exerciseId: baseEx.exerciseId,
          nome: baseEx.nome,
          gruppo: baseEx.gruppo || 'Altro',
          tecnica: tecnica || 'Serie Classica',
          recupero: Math.max(10, parseInt(recupero, 10) || 90),
          ripetizioniTarget: baseEx.ripetizioni || '10',
          note: note || '',
          sets: sets
        };
      };

      const expanded = [];
      day.esercizi.forEach(ex => {
        const nSerie = Math.max(1, parseInt(ex.serie, 10) || 3);
        expanded.push(makeItem(ex, ex.tecnica, ex.recupero, nSerie, ex.note));
        if (Array.isArray(ex.subExercises) && ex.subExercises.length > 0) {
          ex.subExercises.forEach(sub => {
            expanded.push(makeItem(sub, ex.tecnica, ex.recupero, nSerie, ex.note));
          });
        }
      });

      draft.esercizi = expanded;
    };

    buildExercisesFromSelection();

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Registra allenamento passato</span>
        <button class="icon-circle-btn" id="m-close" aria-label="Chiudi">✕</button>
      </div>
      <div class="modal-body" id="manual-wk-body">
        <div class="input-row">
          <div class="form-group">
            <label class="form-label" for="mw-date">Data allenamento</label>
            <input id="mw-date" class="form-input" type="date" value="${escapeHTML(draft.dateKey)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="mw-scheda">Scheda</label>
            <select id="mw-scheda" class="form-select">
              ${schede.map(s => `<option value="${s.id}" ${s.id === draft.schedaId ? 'selected' : ''}>${escapeHTML(s.nome)} (${escapeHTML(DB.normalizeCategory(s.categoria))})</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="mw-day">Giorno allenato</label>
          <select id="mw-day" class="form-select"></select>
        </div>

        <div class="input-row-3">
          <div class="form-group">
            <label class="form-label" for="mw-dur">Durata (min)</label>
            <input id="mw-dur" class="form-input" type="number" min="1" max="300" value="${draft.durationMin}">
          </div>
          <div class="form-group">
            <label class="form-label" for="mw-warmup">Riscald. (min)</label>
            <input id="mw-warmup" class="form-input" type="number" min="0" max="120" value="${draft.warmupMin}">
          </div>
          <div class="form-group">
            <label class="form-label" for="mw-stretch">Stretch. (min)</label>
            <input id="mw-stretch" class="form-input" type="number" min="0" max="120" value="${draft.stretchMin}">
          </div>
        </div>

        <div style="font-size:13px; color:var(--text-secondary); line-height:1.4;">
          Compila <strong>Kg</strong> e <strong>Reps</strong> svolte: ogni riga compilata si spunta in automatico in verde.
        </div>

        <div id="mw-exercises-container" style="display:flex; flex-direction:column; gap:12px;"></div>

        <div class="form-group">
          <label class="form-label" for="mw-feedback">Feedback allenamento (facoltativo)</label>
          <textarea id="mw-feedback" class="form-textarea" placeholder="Sensazioni, energia, carichi da aumentare..."></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button id="m-cancel" class="btn-secondary" style="flex:0.45;">Annulla</button>
        <button id="mw-save" class="btn-primary">Salva nello storico</button>
      </div>
    `, { fullHeight: true });

    const renderDayDropdown = () => {
      const scheda = schede.find(s => s.id === draft.schedaId);
      const daySel = document.getElementById('mw-day');
      if (!daySel) return;

      const giorni = (scheda && scheda.giorni) ? scheda.giorni : [];
      if (giorni.length === 0) {
        draft.dayId = '';
        daySel.innerHTML = `<option value="">Nessun giorno in questa scheda</option>`;
        return;
      }

      if (!giorni.some(d => d.id === draft.dayId)) {
        draft.dayId = giorni[0].id;
      }

      daySel.innerHTML = giorni.map(d =>
        `<option value="${d.id}" ${d.id === draft.dayId ? 'selected' : ''}>${escapeHTML(d.nome)}</option>`
      ).join('');
    };

    const renderSingleExerciseSets = (exIdx) => {
      const wrap = document.getElementById(`mw-sets-wrap-${exIdx}`);
      const ex = draft.esercizi[exIdx];
      if (!wrap || !ex) return;

      wrap.innerHTML = `
        <div class="sets-header">
          <span>Set</span>
          <span>Kg</span>
          <span>Reps</span>
          <span>RPE</span>
          <span>OK</span>
        </div>
        ${ex.sets.map((st, sIdx) => `
          <div class="set-row ${st.completed ? 'completed' : ''}" id="mw-row-${exIdx}-${sIdx}">
            <div class="set-num">${sIdx + 1}</div>
            <input class="set-input" type="text" inputmode="decimal"
              placeholder="${escapeHTML(st.placeholderPeso)}"
              value="${escapeHTML(st.peso)}"
              data-mw-ex="${exIdx}" data-mw-set="${sIdx}" data-mw-field="peso">
            <input class="set-input" type="text" inputmode="numeric"
              placeholder="${escapeHTML(st.placeholderReps)}"
              value="${escapeHTML(st.reps)}"
              data-mw-ex="${exIdx}" data-mw-set="${sIdx}" data-mw-field="reps">
            <input class="set-input" type="text" inputmode="decimal"
              placeholder="RPE"
              value="${escapeHTML(st.rpe)}"
              data-mw-ex="${exIdx}" data-mw-set="${sIdx}" data-mw-field="rpe">
            <button type="button" class="set-check-btn" data-mw-toggle-ex="${exIdx}" data-mw-toggle-set="${sIdx}">✓</button>
          </div>
        `).join('')}
        <div style="display:flex; gap:8px; margin-top:4px;">
          <button type="button" class="btn-secondary btn-sm" style="flex:1;" data-mw-add-set="${exIdx}">+ Serie</button>
          ${ex.sets.length > 1 ? `<button type="button" class="btn-secondary btn-sm" style="flex:0 0 auto; color:var(--text-secondary);" data-mw-rem-set="${exIdx}">- Rimuovi</button>` : ''}
        </div>
      `;

      // Input senza ricaricare la card (mantiene aperta la tastiera su iPhone)
      wrap.querySelectorAll('[data-mw-field]').forEach(inp => {
        inp.addEventListener('input', (e) => {
          const eIdx = parseInt(inp.dataset.mwEx, 10);
          const sIdx = parseInt(inp.dataset.mwSet, 10);
          const field = inp.dataset.mwField;
          const setObj = draft.esercizi[eIdx].sets[sIdx];
          setObj[field] = e.target.value.replace(',', '.');

          // Spunta automaticamente la riga appena inserisci peso o ripetizioni
          if ((field === 'peso' || field === 'reps') && (setObj.peso.trim() !== '' || setObj.reps.trim() !== '')) {
            setObj.completed = true;
            const rowEl = document.getElementById(`mw-row-${eIdx}-${sIdx}`);
            if (rowEl) rowEl.classList.add('completed');
          }
        });
      });

      wrap.querySelectorAll('[data-mw-toggle-set]').forEach(btn => {
        btn.onclick = () => {
          const eIdx = parseInt(btn.dataset.mwToggleEx, 10);
          const sIdx = parseInt(btn.dataset.mwToggleSet, 10);
          const setObj = draft.esercizi[eIdx].sets[sIdx];
          setObj.completed = !setObj.completed;
          const rowEl = document.getElementById(`mw-row-${eIdx}-${sIdx}`);
          if (rowEl) rowEl.classList.toggle('completed', setObj.completed);
        };
      });

      const addBtn = wrap.querySelector(`[data-mw-add-set="${exIdx}"]`);
      if (addBtn) {
        addBtn.onclick = () => {
          const last = ex.sets[ex.sets.length - 1];
          ex.sets.push({
            peso: last ? last.peso : '',
            reps: last ? last.reps : '',
            rpe: '',
            completed: false,
            placeholderPeso: last ? last.placeholderPeso : 'kg',
            placeholderReps: last ? last.placeholderReps : (ex.ripetizioniTarget || 'rep')
          });
          renderSingleExerciseSets(exIdx);
        };
      }

      const remBtn = wrap.querySelector(`[data-mw-rem-set="${exIdx}"]`);
      if (remBtn) {
        remBtn.onclick = () => {
          if (ex.sets.length > 1) {
            ex.sets.pop();
            renderSingleExerciseSets(exIdx);
          }
        };
      }
    };

    const renderExercisesList = () => {
      const container = document.getElementById('mw-exercises-container');
      if (!container) return;

      if (draft.esercizi.length === 0) {
        container.innerHTML = `
          <div class="card" style="text-align:center; padding:18px;">
            <p style="color:var(--text-secondary); font-size:14px;">
              Questo giorno non contiene esercizi. Seleziona un altro giorno oppure aggiungili dalla scheda.
            </p>
          </div>
        `;
        return;
      }

      container.innerHTML = draft.esercizi.map((ex, exIdx) => `
        <div class="card" style="padding:14px; display:flex; flex-direction:column; gap:10px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <div style="font-size:15px; font-weight:800;">${exIdx + 1}. ${escapeHTML(ex.nome)}</div>
              <div style="font-size:12px; color:var(--text-secondary);">${escapeHTML(ex.gruppo)} • Target ${escapeHTML(ex.ripetizioniTarget)}</div>
            </div>
            <span class="technique-badge">${escapeHTML(ex.tecnica)}</span>
          </div>

          <div id="mw-sets-wrap-${exIdx}" style="display:flex; flex-direction:column; gap:6px;"></div>

          <input class="form-input" style="padding:9px 12px; font-size:13px;" type="text"
            placeholder="Note tecniche esercizio (facoltative)"
            value="${escapeHTML(ex.note)}" data-mw-note="${exIdx}">
        </div>
      `).join('');

      draft.esercizi.forEach((_, idx) => renderSingleExerciseSets(idx));

      container.querySelectorAll('[data-mw-note]').forEach(inp => {
        inp.addEventListener('input', (e) => {
          const idx = parseInt(inp.dataset.mwNote, 10);
          draft.esercizi[idx].note = e.target.value;
        });
      });
    };

    renderDayDropdown();
    renderExercisesList();

    // Listeners modale inserimento manuale
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;

    document.getElementById('mw-date').onchange = (e) => {
      draft.dateKey = e.target.value || getTodayYMD();
    };

    document.getElementById('mw-scheda').onchange = (e) => {
      draft.schedaId = e.target.value;
      const sc = schede.find(s => s.id === draft.schedaId);
      draft.dayId = (sc && sc.giorni && sc.giorni[0]) ? sc.giorni[0].id : '';
      renderDayDropdown();
      buildExercisesFromSelection();
      renderExercisesList();
    };

    document.getElementById('mw-day').onchange = (e) => {
      draft.dayId = e.target.value;
      buildExercisesFromSelection();
      renderExercisesList();
    };

    document.getElementById('mw-dur').oninput = (e) => {
      draft.durationMin = parseInt(e.target.value, 10) || 0;
    };

    document.getElementById('mw-warmup').oninput = (e) => {
      draft.warmupMin = parseInt(e.target.value, 10) || 0;
    };

    document.getElementById('mw-stretch').oninput = (e) => {
      draft.stretchMin = parseInt(e.target.value, 10) || 0;
    };

    document.getElementById('mw-feedback').oninput = (e) => {
      draft.feedback = e.target.value;
    };

    document.getElementById('mw-save').onclick = () => {
      const scheda = schede.find(s => s.id === draft.schedaId);
      const day = scheda && (scheda.giorni || []).find(d => d.id === draft.dayId);
      if (!scheda || !day) {
        showToast('Seleziona una scheda e un giorno validi');
        return;
      }

      let completedSets = 0;
      let totalVolume = 0;

      const mappedEsercizi = draft.esercizi.map(ex => {
        const sets = ex.sets.map(st => {
          const peso = parseFloat(st.peso) || 0;
          const reps = parseInt(st.reps, 10) || 0;
          const rpe = parseFloat(st.rpe) || null;
          const completed = Boolean(st.completed);
          if (completed) {
            completedSets++;
            totalVolume += peso * reps;
          }
          return { peso, reps, rpe, completed };
        });

        return {
          exerciseId: ex.exerciseId,
          nome: ex.nome,
          gruppo: ex.gruppo,
          tecnica: ex.tecnica,
          recupero: ex.recupero,
          note: (ex.note || '').trim(),
          sets
        };
      });

      if (completedSets === 0) {
        showToast('Compila e spunta almeno una serie prima di salvare');
        return;
      }

      const dateKey = draft.dateKey || getTodayYMD();
      const isoDate = new Date(`${dateKey}T12:00:00`).toISOString();

      const record = {
        id: DB.uid('wrk'),
        schedaId: scheda.id,
        schedaNome: scheda.nome,
        categoria: DB.normalizeCategory(scheda.categoria),
        dayId: day.id,
        dayNome: day.nome,
        tags: day.tags || [],
        date: isoDate,
        dateKey: dateKey,
        durationSec: Math.max(0, (parseInt(draft.durationMin, 10) || 0) * 60),
        warmupSec: Math.max(0, (parseInt(draft.warmupMin, 10) || 0) * 60),
        stretchSec: Math.max(0, (parseInt(draft.stretchMin, 10) || 0) * 60),
        totalVolume: Math.round(totalVolume),
        totalSets: completedSets,
        feedback: (draft.feedback || '').trim(),
        manualEntry: true,
        esercizi: mappedEsercizi
      };

      DB.state.workouts.push(record);
      DB.save();

      // Porta il calendario sul mese dell'allenamento inserito
      const parts = dateKey.split('-');
      if (parts.length === 3) {
        this.calYear = parseInt(parts[0], 10);
        this.calMonth = parseInt(parts[1], 10) - 1;
        this.selectedDateKey = dateKey;
      }

      closeModal();
      SchedeManager.renderHome();
      this.activeTab = 'storico';
      this.render();
      showToast('Allenamento salvato nello storico!');
    };
  },

  /* Dettaglio completo di una vecchia sessione salvata */
  openWorkoutDetailModal(workoutId) {
    const w = DB.state.workouts.find(item => item.id === workoutId);
    if (!w) return;

    const hasGarminMetrics = (w.avgHr > 0 || w.maxHr > 0 || w.calories > 0);
    const isGarmin = w.source === 'garmin' || hasGarminMetrics;

    const exHTML = (w.esercizi || []).map(ex => {
      const done = (ex.sets || []).filter(s => s.completed);
      if (done.length === 0) return '';
      return `
        <div class="card" style="padding:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
            <strong style="font-size:15px;">${escapeHTML(ex.nome)}</strong>
            <span class="technique-badge">${escapeHTML(ex.tecnica || 'Serie Classica')}</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:5px;">
            ${done.map((s, idx) => `
              <div style="display:flex; justify-content:space-between; font-size:13px; color:var(--text-secondary);">
                <span>Serie ${idx + 1}</span>
                <strong style="color:var(--text-primary);">${s.peso || 0} kg × ${s.reps || 0}${s.rpe ? ` • RPE ${s.rpe}` : ''}</strong>
              </div>
            `).join('')}
          </div>
          ${ex.note ? `<div style="margin-top:8px; font-size:12px; color:var(--text-secondary); font-style:italic;">Nota: ${escapeHTML(ex.note)}</div>` : ''}
        </div>
      `;
    }).join('');

    openModal(`
      <div class="modal-header">
        <div style="min-width:0;">
          <div class="modal-title">${escapeHTML(w.dayNome)}</div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px; color:var(--text-secondary); margin-top:3px;">
            ${DB.renderCategoryBadge(w.categoria)}
            ${isGarmin ? `<span class="garmin-badge">Garmin</span>` : ''}
            <span>${escapeHTML(w.schedaNome)} • ${formatDateIT(w.date)}</span>
          </div>
        </div>
        <div class="modal-header-actions">
          <button type="button" class="btn-edit-pill" id="m-edit-workout" aria-label="Modifica allenamento">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 20h9"/>
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
            </svg>
            <span>Modifica</span>
          </button>
          <button class="icon-circle-btn" id="m-close" aria-label="Chiudi">✕</button>
        </div>
      </div>
      <div class="modal-body">
        <div class="summary-grid">
          <div class="summary-stat-card">
            <div class="summary-value">${formatSeconds(w.durationSec || 0)}</div>
            <div class="summary-label">Durata totale</div>
          </div>
          <div class="summary-stat-card">
            <div class="summary-value">${(w.totalVolume || 0).toLocaleString('it-IT')} kg</div>
            <div class="summary-label">Volume</div>
          </div>
          <div class="summary-stat-card">
            <div class="summary-value">${formatSeconds(w.warmupSec || 0)}</div>
            <div class="summary-label">Riscaldamento</div>
          </div>
          <div class="summary-stat-card">
            <div class="summary-value">${formatSeconds(w.stretchSec || 0)}</div>
            <div class="summary-label">Stretching</div>
          </div>
        </div>

        ${hasGarminMetrics ? `
          <div class="garmin-stats-grid">
            ${w.avgHr > 0 ? `
              <div class="summary-stat-card">
                <div class="summary-value garmin-stat-value">${escapeHTML(w.avgHr)} <span style="font-size:13px; font-weight:600; color:var(--text-secondary);">bpm</span></div>
                <div class="summary-label">FC media</div>
              </div>
            ` : ''}
            ${w.maxHr > 0 ? `
              <div class="summary-stat-card">
                <div class="summary-value garmin-stat-value">${escapeHTML(w.maxHr)} <span style="font-size:13px; font-weight:600; color:var(--text-secondary);">bpm</span></div>
                <div class="summary-label">FC max</div>
              </div>
            ` : ''}
            ${w.calories > 0 ? `
              <div class="summary-stat-card">
                <div class="summary-value garmin-stat-value">${escapeHTML(w.calories)} <span style="font-size:13px; font-weight:600; color:var(--text-secondary);">kcal</span></div>
                <div class="summary-label">Calorie</div>
              </div>
            ` : ''}
          </div>
        ` : ''}

        ${w.feedback ? `
          <div class="card" style="padding:14px;">
            <div style="font-size:12px; color:var(--accent-bright); font-weight:800; text-transform:uppercase; margin-bottom:4px;">Feedback sessione</div>
            <p style="font-size:14px; line-height:1.45;">${escapeHTML(w.feedback)}</p>
          </div>
        ` : ''}

        ${exHTML}

        <button id="m-del-workout" class="btn-danger" style="margin-top:6px;">
          Elimina allenamento dallo storico
        </button>
      </div>
    `, { fullHeight: true });

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-edit-workout').onclick = () => this._openWorkoutEditModal(w.id);
    document.getElementById('m-del-workout').onclick = () => {
      if (confirm('Vuoi eliminare questo allenamento dallo storico?')) {
        DB.state.workouts = DB.state.workouts.filter(item => item.id !== w.id);
        DB.save();
        closeModal();
        SchedeManager.renderHome();
        this.render();
        showToast('Allenamento eliminato');
      }
    };
  },

  /* Modalità modifica di una seduta già salvata nello storico */
  _openWorkoutEditModal(workoutId) {
    const w = DB.state.workouts.find(item => item.id === workoutId);
    if (!w) return;

    const hasGarminMetrics = (w.avgHr > 0 || w.maxHr > 0 || w.calories > 0);
    const isGarmin = w.source === 'garmin' || hasGarminMetrics;

    const draft = {
      durationMin: Math.round((w.durationSec || 0) / 60),
      warmupMin: Math.round((w.warmupSec || 0) / 60),
      stretchMin: Math.round((w.stretchSec || 0) / 60),
      feedback: w.feedback || '',
      esercizi: (w.esercizi || []).map(ex => ({
        exerciseId: ex.exerciseId || '',
        nome: ex.nome || 'Esercizio',
        gruppo: ex.gruppo || 'Altro',
        tecnica: ex.tecnica || 'Serie Classica',
        recupero: ex.recupero || 90,
        note: ex.note || '',
        sets: (ex.sets || []).map(st => ({
          peso: (st.peso !== undefined && st.peso !== null) ? String(st.peso) : '',
          reps: (st.reps !== undefined && st.reps !== null) ? String(st.reps) : '',
          rpe: (st.rpe !== undefined && st.rpe !== null) ? String(st.rpe) : '',
          completed: Boolean(st.completed)
        }))
      }))
    };

    openModal(`
      <div class="modal-header">
        <div style="min-width:0;">
          <div class="modal-title">Modifica: ${escapeHTML(w.dayNome)}</div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px; color:var(--text-secondary); margin-top:3px;">
            ${DB.renderCategoryBadge(w.categoria)}
            ${isGarmin ? `<span class="garmin-badge">Garmin</span>` : ''}
            <span>${escapeHTML(w.schedaNome)} • ${formatDateIT(w.date)}</span>
          </div>
        </div>
        <button class="icon-circle-btn" id="m-close" aria-label="Chiudi">✕</button>
      </div>
      <div class="modal-body">
        <div class="input-row-3">
          <div class="form-group">
            <label class="form-label" for="ew-dur">Durata (min)</label>
            <input id="ew-dur" class="form-input" type="number" min="0" max="600" value="${escapeHTML(draft.durationMin)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="ew-warmup">Riscald. (min)</label>
            <input id="ew-warmup" class="form-input" type="number" min="0" max="180" value="${escapeHTML(draft.warmupMin)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="ew-stretch">Stretch. (min)</label>
            <input id="ew-stretch" class="form-input" type="number" min="0" max="180" value="${escapeHTML(draft.stretchMin)}">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="ew-feedback">Feedback sessione</label>
          <textarea id="ew-feedback" class="form-textarea" style="min-height:72px;"
            placeholder="Sensazioni, energia, carichi da aumentare...">${escapeHTML(draft.feedback)}</textarea>
        </div>

        <div id="ew-exercises-container" style="display:flex; flex-direction:column; gap:12px;"></div>
      </div>
      <div class="modal-footer">
        <button type="button" id="ew-cancel" class="btn-secondary" style="flex:0.45;">Annulla</button>
        <button type="button" id="ew-save" class="btn-primary">Salva modifiche</button>
      </div>
    `, { fullHeight: true });

    const renderExerciseSets = (exIdx) => {
      const wrap = document.getElementById(`ew-sets-wrap-${exIdx}`);
      const ex = draft.esercizi[exIdx];
      if (!wrap || !ex) return;

      wrap.innerHTML = `
        ${ex.sets.length > 0 ? `
          <div class="sets-header sets-header-edit">
            <span>Set</span>
            <span>Kg</span>
            <span>Reps</span>
            <span>RPE</span>
            <span>OK</span>
            <span></span>
          </div>
          ${ex.sets.map((st, sIdx) => `
            <div class="set-row set-row-edit ${st.completed ? 'completed' : ''}" id="ew-row-${exIdx}-${sIdx}">
              <div class="set-num">${sIdx + 1}</div>
              <input class="set-input" type="text" inputmode="decimal"
                placeholder="kg"
                value="${escapeHTML(st.peso)}"
                data-ew-ex="${exIdx}" data-ew-set="${sIdx}" data-ew-field="peso"
                aria-label="Kg serie ${sIdx + 1}">
              <input class="set-input" type="text" inputmode="numeric"
                placeholder="rep"
                value="${escapeHTML(st.reps)}"
                data-ew-ex="${exIdx}" data-ew-set="${sIdx}" data-ew-field="reps"
                aria-label="Ripetizioni serie ${sIdx + 1}">
              <input class="set-input" type="text" inputmode="decimal"
                placeholder="RPE"
                value="${escapeHTML(st.rpe)}"
                data-ew-ex="${exIdx}" data-ew-set="${sIdx}" data-ew-field="rpe"
                aria-label="RPE serie ${sIdx + 1}">
              <button type="button" class="set-check-btn" data-ew-toggle-ex="${exIdx}" data-ew-toggle-set="${sIdx}" aria-label="Completa serie ${sIdx + 1}">✓</button>
              <button type="button" class="set-remove-btn" data-ew-del-ex="${exIdx}" data-ew-del-set="${sIdx}" aria-label="Rimuovi serie ${sIdx + 1}">✕</button>
            </div>
          `).join('')}
        ` : `
          <div style="font-size:12px; color:var(--text-secondary); padding:6px 0;">
            Nessuna serie presente per questo esercizio.
          </div>
        `}
        <button type="button" class="btn-secondary btn-sm" style="width:100%; margin-top:4px;" data-ew-add-set="${exIdx}">
          + Aggiungi serie
        </button>
      `;

      wrap.querySelectorAll('[data-ew-field]').forEach(inp => {
        inp.addEventListener('input', (e) => {
          const eIdx = parseInt(inp.dataset.ewEx, 10);
          const sIdx = parseInt(inp.dataset.ewSet, 10);
          const field = inp.dataset.ewField;
          draft.esercizi[eIdx].sets[sIdx][field] = e.target.value.replace(',', '.');
        });
      });

      wrap.querySelectorAll('[data-ew-toggle-set]').forEach(btn => {
        btn.onclick = () => {
          const eIdx = parseInt(btn.dataset.ewToggleEx, 10);
          const sIdx = parseInt(btn.dataset.ewToggleSet, 10);
          const setObj = draft.esercizi[eIdx].sets[sIdx];
          setObj.completed = !setObj.completed;
          const rowEl = document.getElementById(`ew-row-${eIdx}-${sIdx}`);
          if (rowEl) rowEl.classList.toggle('completed', setObj.completed);
        };
      });

      wrap.querySelectorAll('[data-ew-del-set]').forEach(btn => {
        btn.onclick = () => {
          const eIdx = parseInt(btn.dataset.ewDelEx, 10);
          const sIdx = parseInt(btn.dataset.ewDelSet, 10);
          draft.esercizi[eIdx].sets.splice(sIdx, 1);
          renderExerciseSets(eIdx);
        };
      });

      const addBtn = wrap.querySelector(`[data-ew-add-set="${exIdx}"]`);
      if (addBtn) {
        addBtn.onclick = () => {
          const last = ex.sets[ex.sets.length - 1];
          ex.sets.push({
            peso: last ? last.peso : '',
            reps: last ? last.reps : '',
            rpe: '',
            completed: true
          });
          renderExerciseSets(exIdx);
        };
      }
    };

    const exContainer = document.getElementById('ew-exercises-container');
    if (draft.esercizi.length === 0) {
      exContainer.innerHTML = `
        <div class="card" style="text-align:center; padding:18px;">
          <p style="color:var(--text-secondary); font-size:14px;">Nessun esercizio registrato in questa seduta.</p>
        </div>
      `;
    } else {
      exContainer.innerHTML = draft.esercizi.map((ex, exIdx) => `
        <div class="card" style="padding:14px; display:flex; flex-direction:column; gap:10px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <div style="font-size:15px; font-weight:800;">${exIdx + 1}. ${escapeHTML(ex.nome)}</div>
              <div style="font-size:12px; color:var(--text-secondary);">${escapeHTML(ex.gruppo || 'Altro')}</div>
            </div>
            <span class="technique-badge">${escapeHTML(ex.tecnica || 'Serie Classica')}</span>
          </div>

          <div id="ew-sets-wrap-${exIdx}" style="display:flex; flex-direction:column; gap:6px;"></div>

          <div class="form-group" style="gap:4px;">
            <label class="form-label" style="font-size:12px;">Note tecniche</label>
            <input class="form-input" style="padding:9px 12px; font-size:13px;" type="text"
              placeholder="Note tecniche esercizio (facoltative)"
              value="${escapeHTML(ex.note)}" data-ew-note="${exIdx}">
          </div>
        </div>
      `).join('');

      draft.esercizi.forEach((_, idx) => renderExerciseSets(idx));

      exContainer.querySelectorAll('[data-ew-note]').forEach(inp => {
        inp.addEventListener('input', (e) => {
          const idx = parseInt(inp.dataset.ewNote, 10);
          draft.esercizi[idx].note = e.target.value;
        });
      });
    }

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('ew-cancel').onclick = () => this.openWorkoutDetailModal(w.id);

    document.getElementById('ew-dur').oninput = (e) => {
      draft.durationMin = e.target.value;
    };
    document.getElementById('ew-warmup').oninput = (e) => {
      draft.warmupMin = e.target.value;
    };
    document.getElementById('ew-stretch').oninput = (e) => {
      draft.stretchMin = e.target.value;
    };
    document.getElementById('ew-feedback').oninput = (e) => {
      draft.feedback = e.target.value;
    };

    document.getElementById('ew-save').onclick = () => {
      const durMin = Math.max(0, parseFloat(String(draft.durationMin).replace(',', '.')) || 0);
      const warmMin = Math.max(0, parseFloat(String(draft.warmupMin).replace(',', '.')) || 0);
      const strMin = Math.max(0, parseFloat(String(draft.stretchMin).replace(',', '.')) || 0);

      let totalVolume = 0;
      let totalSets = 0;

      const updatedExercises = draft.esercizi.map(ex => {
        const sets = ex.sets.map(st => {
          const peso = parseFloat(String(st.peso).replace(',', '.')) || 0;
          const reps = parseInt(st.reps, 10) || 0;
          const rpeRaw = String(st.rpe || '').replace(',', '.').trim();
          const rpeParsed = rpeRaw !== '' ? parseFloat(rpeRaw) : NaN;
          const rpe = (!isNaN(rpeParsed) && rpeParsed > 0) ? rpeParsed : null;
          const completed = Boolean(st.completed);

          if (completed) {
            totalSets += 1;
            totalVolume += peso * reps;
          }
          return { peso, reps, rpe, completed };
        });

        return {
          exerciseId: ex.exerciseId,
          nome: ex.nome,
          gruppo: ex.gruppo,
          tecnica: ex.tecnica,
          recupero: ex.recupero,
          note: (ex.note || '').trim(),
          sets
        };
      });

      w.durationSec = Math.round(durMin * 60);
      w.warmupSec = Math.round(warmMin * 60);
      w.stretchSec = Math.round(strMin * 60);
      w.feedback = (draft.feedback || '').trim();
      w.totalVolume = Math.round(totalVolume);
      w.totalSets = totalSets;
      w.esercizi = updatedExercises;

      DB.save();
      if (typeof SchedeManager !== 'undefined') SchedeManager.renderHome();
      this.render();
      this.openWorkoutDetailModal(w.id);
      showToast('Allenamento aggiornato!');
    };
  },

  /* =========================================================
     TAB 3: MISURE (Fondamentali, Circonferenze, Pliche e % BF)
     ========================================================= */
  _renderMisure() {
    const container = document.getElementById('atleta-content');
    if (!container) return;

    const p = DB.state.profile;
    const f = p.fundamentals || {};

    const logs = [...DB.state.measurements].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );
    const latest = logs[0] || {};
    const bf = DB.calculateBodyFat(latest, p.sex, p.age);

    const fmtVal = (val, unit) =>
      (val !== undefined && val !== null && val !== '')
        ? `${escapeHTML(val)}<span class="measure-box-unit">${unit}</span>`
        : '—';

    const bfHint = p.sex === 'F'
      ? 'Inserisci le pliche Tricipite, Soprailiaca e Coscia per calcolare la % di massa grassa.'
      : 'Inserisci le pliche Pettorale, Addominale e Coscia per calcolare la % di massa grassa.';

    container.innerHTML = `
      <div>
        <div class="measures-section-title">
          <span>Fondamentali</span>
          <button id="btn-edit-fundamentals" class="btn-link-accent">Modifica</button>
        </div>
        <div class="measures-grid">
          <div class="measure-box">
            <span class="measure-box-label">Squat</span>
            <span class="measure-box-value">${fmtVal(f.squat, 'kg')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Panca</span>
            <span class="measure-box-value">${fmtVal(f.panca, 'kg')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Stacco</span>
            <span class="measure-box-value">${fmtVal(f.stacco, 'kg')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Military Press</span>
            <span class="measure-box-value">${fmtVal(f.military, 'kg')}</span>
          </div>
        </div>
      </div>

      <div class="bf-result-card">
        <div>
          <div style="font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:var(--accent-bright);">
            Stima Massa Grassa
          </div>
          ${bf.bodyFat !== null ? `
            <div class="bf-percentage">${bf.bodyFat}%</div>
            <div class="bf-meta">${escapeHTML(bf.formula)}</div>
            <div class="bf-meta">Somma ${bf.countPliche} pliche: <strong>${bf.sommaPliche} mm</strong></div>
          ` : `
            <div style="font-size:18px; font-weight:800; margin-top:4px;">Dati incompleti</div>
            <div class="bf-meta" style="max-width:250px;">${bfHint}</div>
          `}
        </div>
        <button id="btn-add-measurement" class="btn-primary btn-sm" style="flex:0 0 auto;">
          + Rileva
        </button>
      </div>

      <div>
        <div class="measures-section-title">
          <span>Misurazioni</span>
          <span style="font-size:12px; font-weight:600; color:var(--text-secondary);">
            ${latest.date ? formatDateIT(latest.date) : 'Nessuna rilevazione'}
          </span>
        </div>
        <div class="measures-grid">
          <div class="measure-box">
            <span class="measure-box-label">Peso</span>
            <span class="measure-box-value">${fmtVal(latest.peso, 'kg')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Altezza</span>
            <span class="measure-box-value">${fmtVal(latest.altezza, 'cm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Torace</span>
            <span class="measure-box-value">${fmtVal(latest.torace, 'cm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Braccio</span>
            <span class="measure-box-value">${fmtVal(latest.braccio, 'cm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Vita</span>
            <span class="measure-box-value">${fmtVal(latest.vita, 'cm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Ombelico</span>
            <span class="measure-box-value">${fmtVal(latest.ombelico, 'cm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Fianchi</span>
            <span class="measure-box-value">${fmtVal(latest.fianchi, 'cm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Coscia</span>
            <span class="measure-box-value">${fmtVal(latest.coscia, 'cm')}</span>
          </div>
        </div>
      </div>

      <div>
        <div class="measures-section-title">
          <span>Pliche Antropometriche</span>
          <span style="font-size:12px; font-weight:600; color:var(--text-secondary);">in mm</span>
        </div>
        <div class="measures-grid">
          <div class="measure-box">
            <span class="measure-box-label">Tricipite</span>
            <span class="measure-box-value">${fmtVal(latest.plica_tricipite, 'mm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Soprailiaca</span>
            <span class="measure-box-value">${fmtVal(latest.plica_soprailiaca, 'mm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Coscia</span>
            <span class="measure-box-value">${fmtVal(latest.plica_coscia, 'mm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Pettorale</span>
            <span class="measure-box-value">${fmtVal(latest.plica_pettorale, 'mm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Addominale</span>
            <span class="measure-box-value">${fmtVal(latest.plica_addominale, 'mm')}</span>
          </div>
          <div class="measure-box">
            <span class="measure-box-label">Sottoscapolare</span>
            <span class="measure-box-value">${fmtVal(latest.plica_sottoscapolare, 'mm')}</span>
          </div>
        </div>
      </div>

      ${logs.length > 0 ? `
        <div class="card">
          <div class="card-title" style="margin-bottom:8px;">Storico misurazioni (${logs.length})</div>
          ${logs.map(log => {
            const logBf = DB.calculateBodyFat(log, p.sex, p.age);
            return `
              <div class="pr-row">
                <div>
                  <div style="font-size:14px; font-weight:700;">${formatDateIT(log.date)}</div>
                  <div style="font-size:12px; color:var(--text-secondary);">
                    ${log.peso ? `${log.peso} kg` : 'Peso —'}
                    ${logBf.bodyFat !== null ? ` • BF ${logBf.bodyFat}%` : ''}
                    ${logBf.sommaPliche !== null ? ` • Σ ${logBf.sommaPliche} mm` : ''}
                  </div>
                </div>
                <button class="icon-circle-btn" style="width:34px; height:34px; font-size:13px; color:var(--danger);" data-del-measure="${log.id}" title="Elimina">✕</button>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}
    `;

    document.getElementById('btn-edit-fundamentals').onclick = () => this.openFundamentalsModal();
    document.getElementById('btn-add-measurement').onclick = () => this.openNewMeasurementModal(latest);

    container.querySelectorAll('[data-del-measure]').forEach(btn => {
      btn.onclick = () => {
        if (confirm('Vuoi eliminare questa misurazione dallo storico?')) {
          DB.state.measurements = DB.state.measurements.filter(m => m.id !== btn.dataset.delMeasure);
          DB.save();
          this._renderMisure();
          showToast('Misurazione eliminata');
        }
      };
    });
  },

  openFundamentalsModal() {
    const f = DB.state.profile.fundamentals || {};
    openModal(`
      <div class="modal-header">
        <span class="modal-title">Pesi Fondamentali (kg)</span>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Squat (kg)</label>
            <input id="f-squat" class="form-input" type="text" inputmode="decimal" value="${escapeHTML(f.squat || '')}" placeholder="Es. 120">
          </div>
          <div class="form-group">
            <label class="form-label">Panca (kg)</label>
            <input id="f-panca" class="form-input" type="text" inputmode="decimal" value="${escapeHTML(f.panca || '')}" placeholder="Es. 90">
          </div>
        </div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Stacco (kg)</label>
            <input id="f-stacco" class="form-input" type="text" inputmode="decimal" value="${escapeHTML(f.stacco || '')}" placeholder="Es. 150">
          </div>
          <div class="form-group">
            <label class="form-label">Military Press (kg)</label>
            <input id="f-military" class="form-input" type="text" inputmode="decimal" value="${escapeHTML(f.military || '')}" placeholder="Es. 60">
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button id="m-cancel" class="btn-secondary">Annulla</button>
        <button id="m-save-f" class="btn-primary">Salva</button>
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('m-save-f').onclick = () => {
      DB.state.profile.fundamentals = {
        squat: document.getElementById('f-squat').value.replace(',', '.').trim(),
        panca: document.getElementById('f-panca').value.replace(',', '.').trim(),
        stacco: document.getElementById('f-stacco').value.replace(',', '.').trim(),
        military: document.getElementById('f-military').value.replace(',', '.').trim()
      };
      DB.save();
      closeModal();
      this._renderMisure();
      showToast('Fondamentali aggiornati!');
    };
  },

  openNewMeasurementModal(prev = {}) {
    openModal(`
      <div class="modal-header">
        <span class="modal-title">Nuova rilevazione</span>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">Data rilevazione</label>
          <input id="ms-date" class="form-input" type="date" value="${getTodayYMD()}">
        </div>

        <div style="font-size:14px; font-weight:800; color:var(--accent-bright); margin-top:4px;">Base & Circonferenze</div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Peso (kg)</label>
            <input id="ms-peso" class="form-input" type="text" inputmode="decimal" placeholder="${escapeHTML(prev.peso || 'Es. 75.5')}">
          </div>
          <div class="form-group">
            <label class="form-label">Altezza (cm)</label>
            <input id="ms-altezza" class="form-input" type="text" inputmode="decimal" value="${escapeHTML(prev.altezza || '')}" placeholder="Es. 178">
          </div>
        </div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Torace (cm)</label>
            <input id="ms-torace" class="form-input" type="text" inputmode="decimal" placeholder="${escapeHTML(prev.torace || 'cm')}">
          </div>
          <div class="form-group">
            <label class="form-label">Braccio (cm)</label>
            <input id="ms-braccio" class="form-input" type="text" inputmode="decimal" placeholder="${escapeHTML(prev.braccio || 'cm')}">
          </div>
        </div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Vita (cm)</label>
            <input id="ms-vita" class="form-input" type="text" inputmode="decimal" placeholder="${escapeHTML(prev.vita || 'cm')}">
          </div>
          <div class="form-group">
            <label class="form-label">Ombelico (cm)</label>
            <input id="ms-ombelico" class="form-input" type="text" inputmode="decimal" placeholder="${escapeHTML(prev.ombelico || 'cm')}">
          </div>
        </div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Fianchi (cm)</label>
            <input id="ms-fianchi" class="form-input" type="text" inputmode="decimal" placeholder="${escapeHTML(prev.fianchi || 'cm')}">
          </div>
          <div class="form-group">
            <label class="form-label">Coscia (cm)</label>
            <input id="ms-coscia" class="form-input" type="text" inputmode="decimal" placeholder="${escapeHTML(prev.coscia || 'cm')}">
          </div>
        </div>

        <div style="font-size:14px; font-weight:800; color:var(--accent-bright); margin-top:8px;">Pliche Antropometriche (mm)</div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Tricipite (mm)</label>
            <input id="ms-p-tri" class="form-input" type="text" inputmode="decimal" placeholder="mm">
          </div>
          <div class="form-group">
            <label class="form-label">Soprailiaca (mm)</label>
            <input id="ms-p-sop" class="form-input" type="text" inputmode="decimal" placeholder="mm">
          </div>
        </div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Coscia (mm)</label>
            <input id="ms-p-cos" class="form-input" type="text" inputmode="decimal" placeholder="mm">
          </div>
          <div class="form-group">
            <label class="form-label">Pettorale (mm)</label>
            <input id="ms-p-pet" class="form-input" type="text" inputmode="decimal" placeholder="mm">
          </div>
        </div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Addominale (mm)</label>
            <input id="ms-p-add" class="form-input" type="text" inputmode="decimal" placeholder="mm">
          </div>
          <div class="form-group">
            <label class="form-label">Sottoscapolare (mm)</label>
            <input id="ms-p-sot" class="form-input" type="text" inputmode="decimal" placeholder="mm">
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button id="m-cancel" class="btn-secondary">Annulla</button>
        <button id="m-save-ms" class="btn-primary">Salva rilevazione</button>
      </div>
    `, { fullHeight: true });

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('m-save-ms').onclick = () => {
      const val = (id) => document.getElementById(id).value.replace(',', '.').trim();
      const entry = {
        id: DB.uid('ms'),
        date: document.getElementById('ms-date').value || getTodayYMD(),
        peso: val('ms-peso'),
        altezza: val('ms-altezza'),
        torace: val('ms-torace'),
        braccio: val('ms-braccio'),
        vita: val('ms-vita'),
        ombelico: val('ms-ombelico'),
        fianchi: val('ms-fianchi'),
        coscia: val('ms-coscia'),
        plica_tricipite: val('ms-p-tri'),
        plica_soprailiaca: val('ms-p-sop'),
        plica_coscia: val('ms-p-cos'),
        plica_pettorale: val('ms-p-pet'),
        plica_addominale: val('ms-p-add'),
        plica_sottoscapolare: val('ms-p-sot')
      };

      DB.state.measurements.push(entry);
      DB.save();
      closeModal();
      this._renderMisure();
      showToast('Misurazioni salvate!');
    };
  },

  openEditProfileModal() {
    const p = DB.state.profile;
    openModal(`
      <div class="modal-header">
        <span class="modal-title">Modifica profilo</span>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">Nome atleta</label>
          <input id="prof-name" class="form-input" type="text" value="${escapeHTML(p.name || '')}" placeholder="Il tuo nome">
        </div>
        <div class="input-row">
          <div class="form-group">
            <label class="form-label">Età (per calcolo % BF)</label>
            <input id="prof-age" class="form-input" type="number" min="12" max="99" value="${p.age || 25}">
          </div>
          <div class="form-group">
            <label class="form-label">Sesso (formula BF)</label>
            <select id="prof-sex" class="form-select">
              <option value="M" ${p.sex !== 'F' ? 'selected' : ''}>Uomo</option>
              <option value="F" ${p.sex === 'F' ? 'selected' : ''}>Donna</option>
            </select>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button id="m-cancel" class="btn-secondary">Annulla</button>
        <button id="m-save-prof" class="btn-primary">Salva</button>
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('m-save-prof').onclick = () => {
      DB.state.profile.name = document.getElementById('prof-name').value.trim() || 'Atleta';
      DB.state.profile.age = parseInt(document.getElementById('prof-age').value, 10) || 25;
      DB.state.profile.sex = document.getElementById('prof-sex').value;
      DB.save();
      closeModal();
      this.render();
      showToast('Profilo aggiornato!');
    };
  },

  openSettingsModal() {
    const isCloudActive = typeof CloudSync !== 'undefined' && CloudSync.user;
    const garminCfg = (DB.state.profile && DB.state.profile.garmin) || { rtdbUrl: '', pairKey: '' };

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Impostazioni & Backup</span>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="card">
          <div class="card-header-row" style="margin-bottom:8px;">
            <div class="card-title">Garmin Forerunner 255</div>
            <span class="garmin-badge">Bridge RTDB</span>
          </div>
          <p style="font-size:13px; color:var(--text-secondary); line-height:1.45; margin-bottom:14px;">
            Collega il tuo Firebase Realtime Database privato per inviare le giornate all'orologio e importare automaticamente gli allenamenti svolti.
          </p>
          <div style="display:flex; flex-direction:column; gap:12px;">
            <div class="form-group">
              <label class="form-label" for="garmin-rtdb-url">URL Realtime Database</label>
              <input id="garmin-rtdb-url" class="form-input" type="url"
                placeholder="https://...-rtdb.europe-west1.firebasedatabase.app"
                value="${escapeHTML(garminCfg.rtdbUrl || '')}" autocomplete="off">
            </div>
            <div class="form-group">
              <label class="form-label" for="garmin-pair-key">Chiave di abbinamento (pairKey)</label>
              <div class="input-action-row">
                <input id="garmin-pair-key" class="form-input" type="password"
                  placeholder="La tua chiave privata"
                  value="${escapeHTML(garminCfg.pairKey || '')}" autocomplete="off">
                <button type="button" id="btn-toggle-pairkey" class="btn-secondary btn-sm" style="flex:0 0 auto;">Mostra</button>
              </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:10px; margin-top:2px;">
              <button type="button" id="btn-garmin-test" class="btn-secondary">Testa connessione</button>
              <button type="button" id="btn-garmin-sync" class="btn-primary">Controlla allenamenti dal Garmin</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title" style="margin-bottom:6px;">Backup manuale (.json)</div>
          <p style="font-size:13px; color:var(--text-secondary); line-height:1.45; margin-bottom:14px;">
            Esporta una copia di sicurezza su file o ripristina un backup precedente (il ripristino aggiornerà automaticamente anche il Cloud).
          </p>
          <div style="display:flex; flex-direction:column; gap:10px;">
            <button id="btn-export-backup" class="btn-primary">⬇ Scarica Backup (.json)</button>
            <button id="btn-import-trigger" class="btn-secondary">⬆ Ripristina da Backup</button>
            <input id="input-import-file" type="file" accept=".json,application/json" class="hidden">
          </div>
        </div>

        <div class="card" style="border-color: rgba(255, 69, 58, 0.35);">
          <div class="card-title" style="color:var(--danger); margin-bottom:6px;">Reimposta app</div>
          <p style="font-size:13px; color:var(--text-secondary); line-height:1.45; margin-bottom:14px;">
            Cancella tutte le schede, lo storico allenamenti, le misure e gli esercizi personalizzati
            ${isCloudActive ? '<strong>sia dal telefono che dal Cloud</strong>.' : 'dalla memoria del dispositivo.'}
          </p>
          <button id="btn-reset-all" class="btn-danger" style="width:100%;">
            Reimposta memoria e Cloud
          </button>
        </div>
      </div>
    `, { fullHeight: true });

    const urlInput = document.getElementById('garmin-rtdb-url');
    const keyInput = document.getElementById('garmin-pair-key');

    const saveGarminConfig = (normalizeInput = false) => {
      if (!urlInput || !keyInput) return;
      const cleanUrl = GarminBridge.normalizeUrl(urlInput.value);
      if (normalizeInput && urlInput.value !== cleanUrl) {
        urlInput.value = cleanUrl;
      }
      const cleanKey = keyInput.value.trim();
      const prev = (DB.state.profile && DB.state.profile.garmin) || {};
      if (prev.rtdbUrl === cleanUrl && prev.pairKey === cleanKey) return;
      DB.state.profile.garmin = {
        rtdbUrl: cleanUrl,
        pairKey: cleanKey
      };
      DB.save();
    };

    urlInput.addEventListener('change', () => saveGarminConfig(true));
    urlInput.addEventListener('blur', () => saveGarminConfig(true));
    keyInput.addEventListener('change', () => saveGarminConfig(false));
    keyInput.addEventListener('blur', () => saveGarminConfig(false));

    document.getElementById('btn-toggle-pairkey').onclick = (e) => {
      const showing = keyInput.type === 'text';
      keyInput.type = showing ? 'password' : 'text';
      e.currentTarget.textContent = showing ? 'Mostra' : 'Nascondi';
    };

    document.getElementById('btn-garmin-test').onclick = async (e) => {
      const btn = e.currentTarget;
      saveGarminConfig(true);
      btn.disabled = true;
      btn.textContent = 'Verifica in corso...';
      await GarminBridge.testConnection();
      btn.disabled = false;
      btn.textContent = 'Testa connessione';
    };

    document.getElementById('btn-garmin-sync').onclick = async (e) => {
      const btn = e.currentTarget;
      saveGarminConfig(true);
      btn.disabled = true;
      btn.textContent = 'Controllo in corso...';
      await checkGarminCompletedWorkouts(false);
      btn.disabled = false;
      btn.textContent = 'Controlla allenamenti dal Garmin';
    };

    document.getElementById('m-close').onclick = () => {
      saveGarminConfig(true);
      closeModal();
    };
    document.getElementById('btn-export-backup').onclick = () => DB.exportBackup();

    const fileInput = document.getElementById('input-import-file');
    document.getElementById('btn-import-trigger').onclick = () => fileInput.click();
    fileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (DB.importBackup(reader.result)) {
          closeModal();
          SchedeManager.renderHome();
          this.render();
        }
      };
      reader.readAsText(file);
    };

    document.getElementById('btn-reset-all').onclick = () => {
      this.openConfirmResetModal();
    };
  },

  openConfirmResetModal() {
    const isCloudActive = typeof CloudSync !== 'undefined' && CloudSync.user;

    openModal(`
      <div class="modal-header">
        <span class="modal-title" style="color:var(--danger);">Conferma azzeramento</span>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <p style="font-size:14px; line-height:1.5; color:var(--text-primary);">
          Stai per eliminare definitivamente <strong>tutti i dati</strong> (schede, allenamenti, record, misure e pliche)
          ${isCloudActive ? 'sia da questo dispositivo che dal tuo account Cloud.' : 'da questo dispositivo.'}
        </p>
        <p style="font-size:13px; color:var(--text-secondary); line-height:1.45;">
          L'operazione non può essere annullata. Se vuoi tenere una copia, scarica prima un backup.
        </p>
      </div>
      <div class="modal-footer">
        <button id="m-cancel-reset" class="btn-secondary">Annulla</button>
        <button id="m-confirm-reset" class="btn-danger" style="flex:1;">Sì, azzera tutto</button>
      </div>
    `);

    document.getElementById('m-close').onclick = () => this.openSettingsModal();
    document.getElementById('m-cancel-reset').onclick = () => this.openSettingsModal();

    document.getElementById('m-confirm-reset').onclick = async () => {
      const btn = document.getElementById('m-confirm-reset');
      btn.disabled = true;
      btn.textContent = 'Azzeramento...';

      let ok = false;
      if (typeof CloudSync !== 'undefined' && typeof CloudSync.resetAllData === 'function') {
        ok = await CloudSync.resetAllData();
      } else {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem('trackergym_active_session_v1');
        DB.state = createDefaultState();
        DB.save(true);
        ok = true;
      }

      if (ok) {
        closeModal();
        SchedeManager.renderHome();
        this.render();
        showToast(isCloudActive ? 'Memoria locale e Cloud azzerati!' : 'Memoria azzerata!');
      } else {
        btn.disabled = false;
        btn.textContent = 'Sì, azzera tutto';
      }
    };
  }
};