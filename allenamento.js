/* =========================================================
   TRACKERGYM - ALLENAMENTO LIVE, RISCALDAMENTO, SUPERSET,
   TRISET, TIMER RECUPERO, STRETCHING E AUTOSALVATAGGIO
   ========================================================= */

const ACTIVE_SESSION_KEY = 'trackergym_active_session_v1';

const AllenamentoManager = {
  session: null,
  elapsedInterval: null,
  _listenersBound: false,

  // Gestione Timer Riscaldamento
  warmupInterval: null,
  warmupStartTime: null,
  warmupElapsedSec: 0,

  // Gestione Timer di Recupero
  restInterval: null,
  restEndTime: null,
  restContext: null,

  // Gestione Timer Stretching
  stretchInterval: null,
  stretchStartTime: null,
  stretchElapsedSec: 0,

  // Stato editor inline nel riepilogo e audio timer recupero
  summaryEditingKey: null,
  _activeAudioCtx: null,
  _activeOsc: null,

  /* --- HELPER INTERNI PER ESERCIZI SINGOLI E COMPOSTI (SuperSet / TriSet) --- */
  _getRoundCount(ex) {
    if (ex.isCompound && Array.isArray(ex.members) && ex.members[0]) {
      return ex.members[0].sets.length;
    }
    return (ex.sets || []).length;
  },

  _isRoundCompleted(ex, rIdx) {
    if (ex.isCompound && Array.isArray(ex.members)) {
      return ex.members.every(m => m.sets[rIdx] && m.sets[rIdx].completed);
    }
    return Boolean(ex.sets[rIdx] && ex.sets[rIdx].completed);
  },

  _isExerciseAllDone(ex) {
    const count = this._getRoundCount(ex);
    if (count === 0) return false;
    for (let i = 0; i < count; i++) {
      if (!this._isRoundCompleted(ex, i)) return false;
    }
    return true;
  },

  _getExerciseDisplayName(ex) {
    if (ex.isCompound && Array.isArray(ex.members)) {
      return ex.members.map(m => m.nome).join(' + ');
    }
    return ex.nome;
  },

  _buildRestPrevList(ex) {
    if (ex.isCompound && Array.isArray(ex.members)) {
      return ex.members.map(m => ({ nome: m.nome, prev: m.prev }));
    }
    return [{ nome: ex.nome, prev: ex.prev }];
  },

  /* Espande eventuali SuperSet/TriSet nei singoli esercizi per resoconto e statistiche */
  _flattenSessionExercises(s) {
    const list = [];
    (s.esercizi || []).forEach((ex, exIdx) => {
      if (ex.isCompound && Array.isArray(ex.members)) {
        ex.members.forEach((m, mIdx) => {
          list.push({
            summaryKey: `${exIdx}-${mIdx}`,
            sourceRef: m,
            exerciseId: m.exerciseId,
            nome: m.nome,
            gruppo: m.gruppo || 'Altro',
            tecnica: ex.tecnica,
            recupero: ex.recupero,
            note: m.note !== undefined ? m.note : (ex.note || ''),
            sets: m.sets || []
          });
        });
      } else {
        list.push({
          ...ex,
          summaryKey: `${exIdx}`,
          sourceRef: ex,
          note: ex.note || '',
          sets: ex.sets || []
        });
      }
    });
    return list;
  },

  _computeSummaryStats(flatExercises) {
    let completedSets = 0;
    let totalVolume = 0;
    let totalExercisesDone = 0;

    flatExercises.forEach(ex => {
      const done = (ex.sets || []).filter(st => st.completed);
      if (done.length > 0) totalExercisesDone++;
      done.forEach(st => {
        completedSets++;
        const p = parseFloat(String(st.peso).replace(',', '.')) || 0;
        const r = parseInt(st.reps, 10) || 0;
        totalVolume += p * r;
      });
    });

    return {
      completedSets,
      totalVolume: Math.round(totalVolume),
      totalExercisesDone
    };
  },

  /* 0. ATTIVA IL SALVATAGGIO AUTOMATICO QUANDO CAMBI APP SU IPHONE */
  initPersistence() {
    if (this._listenersBound) return;
    this._listenersBound = true;

    const flush = () => {
      if (this.session) this._persistSession();
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flush();
      } else if (document.visibilityState === 'visible' && this.session) {
        this._refreshLiveTimers();
      }
    });

    window.addEventListener('pagehide', flush);
  },

  _persistSession() {
    if (!this.session) {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
      return;
    }
    try {
      const payload = {
        session: this.session,
        warmupStartTime: this.warmupStartTime,
        warmupElapsedSec: this.warmupElapsedSec,
        stretchStartTime: this.stretchStartTime,
        stretchElapsedSec: this.stretchElapsedSec,
        restEndTime: this.restEndTime,
        restContext: this.restContext
      };
      localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(payload));
    } catch (err) {
      console.error('Errore autosalvataggio sessione:', err);
    }
  },

  restoreIfNeeded() {
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!saved || !saved.session) {
        localStorage.removeItem(ACTIVE_SESSION_KEY);
        return false;
      }

      this._clearAllTimers();
      this.summaryEditingKey = null;
      this.session = saved.session;
      this.session.categoria = DB.normalizeCategory(this.session.categoria);
      this.warmupStartTime = saved.warmupStartTime || null;
      this.warmupElapsedSec = saved.warmupElapsedSec || 0;
      this.stretchStartTime = saved.stretchStartTime || null;
      this.stretchElapsedSec = saved.stretchElapsedSec || 0;
      this.restEndTime = saved.restEndTime || null;
      this.restContext = saved.restContext || null;

      const overlay = document.getElementById('workout-overlay');
      if (overlay) overlay.classList.remove('hidden');

      if (this.session.phase !== 'summary') {
        this._startElapsedTicker();
      }

      if (this.session.phase === 'warmup') {
        if (!this.warmupStartTime) this.warmupStartTime = Date.now();
        this.warmupElapsedSec = Math.max(0, Math.floor((Date.now() - this.warmupStartTime) / 1000));
        this._renderWarmup();
        this._startWarmupTicker();
      } else if (this.session.phase === 'stretching') {
        if (!this.stretchStartTime) this.stretchStartTime = Date.now();
        this.stretchElapsedSec = Math.max(0, Math.floor((Date.now() - this.stretchStartTime) / 1000));
        this._renderStretching();
        this._startStretchTicker();
      } else if (this.session.phase === 'summary') {
        this._renderSummary();
      } else {
        if (this.restEndTime && this.restContext) {
          const remainingMs = this.restEndTime - Date.now();
          if (remainingMs > 1000) {
            this._renderWorkoutExercise();
            this._openRestTimer(Math.ceil(remainingMs / 1000), this.restContext, this.restEndTime);
          } else {
            if (this.restContext.nextIndexOnFinish !== null) {
              this.session.currentIndex = this.restContext.nextIndexOnFinish;
            }
            this.restEndTime = null;
            this.restContext = null;
            this._persistSession();
            this._renderWorkoutExercise();
          }
        } else {
          this._renderWorkoutExercise();
        }
      }

      showToast('Allenamento ripristinato!');
      return true;
    } catch (err) {
      console.error('Errore ripristino sessione:', err);
      localStorage.removeItem(ACTIVE_SESSION_KEY);
      return false;
    }
  },

  _startElapsedTicker() {
    clearInterval(this.elapsedInterval);
    this.elapsedInterval = setInterval(() => {
      const el = document.getElementById('wk-elapsed-display');
      if (el && this.session) {
        const sec = Math.floor((Date.now() - this.session.startTime) / 1000);
        el.textContent = formatSeconds(sec);
      }
    }, 1000);
  },

  _startWarmupTicker() {
    clearInterval(this.warmupInterval);
    this.warmupInterval = setInterval(() => {
      if (!this.warmupStartTime) return;
      this.warmupElapsedSec = Math.max(0, Math.floor((Date.now() - this.warmupStartTime) / 1000));
      const timerEl = document.getElementById('warmup-timer-text');
      if (timerEl) {
        timerEl.textContent = formatSeconds(this.warmupElapsedSec);
      }
    }, 500);
  },

  _startStretchTicker() {
    clearInterval(this.stretchInterval);
    this.stretchInterval = setInterval(() => {
      if (!this.stretchStartTime) return;
      this.stretchElapsedSec = Math.max(0, Math.floor((Date.now() - this.stretchStartTime) / 1000));
      const timerEl = document.getElementById('stretch-timer-text');
      if (timerEl) {
        timerEl.textContent = formatSeconds(this.stretchElapsedSec);
      }
    }, 500);
  },

  _refreshLiveTimers() {
    if (!this.session) return;
    const elapsedEl = document.getElementById('wk-elapsed-display');
    if (elapsedEl && this.session.phase !== 'summary') {
      elapsedEl.textContent = formatSeconds(Math.floor((Date.now() - this.session.startTime) / 1000));
    }
    if (this.session.phase === 'warmup' && this.warmupStartTime) {
      this.warmupElapsedSec = Math.max(0, Math.floor((Date.now() - this.warmupStartTime) / 1000));
      const warmupEl = document.getElementById('warmup-timer-text');
      if (warmupEl) warmupEl.textContent = formatSeconds(this.warmupElapsedSec);
    }
    if (this.session.phase === 'stretching' && this.stretchStartTime) {
      this.stretchElapsedSec = Math.max(0, Math.floor((Date.now() - this.stretchStartTime) / 1000));
      const stretchEl = document.getElementById('stretch-timer-text');
      if (stretchEl) stretchEl.textContent = formatSeconds(this.stretchElapsedSec);
    }
  },

  /* 1. AVVIA UNA NUOVA SESSIONE (PARTE DAL RISCALDAMENTO) */
  start(schedaId, dayId) {
    const scheda = DB.state.schede.find(s => s.id === schedaId);
    const day = scheda && scheda.giorni.find(d => d.id === dayId);
    if (!scheda || !day || !day.esercizi || day.esercizi.length === 0) {
      showToast('Impossibile avviare: controlla gli esercizi del giorno.');
      return;
    }

    this._clearAllTimers();
    this.summaryEditingKey = null;
    this.restEndTime = null;
    this.restContext = null;
    this.stretchStartTime = null;
    this.stretchElapsedSec = 0;

    const now = Date.now();
    const categoria = DB.normalizeCategory(scheda.categoria);
    this.warmupStartTime = now;
    this.warmupElapsedSec = 0;

    const buildSetsArray = (nSerie, prev, targetReps) => {
      const arr = [];
      for (let i = 0; i < nSerie; i++) {
        const prevSet = prev && prev.sets && prev.sets[i] ? prev.sets[i] : null;
        arr.push({
          peso: '',
          reps: '',
          rpe: '',
          completed: false,
          placeholderPeso: prevSet ? String(prevSet.peso) : 'kg',
          placeholderReps: prevSet ? String(prevSet.reps) : (targetReps || 'rep')
        });
      }
      return arr;
    };

    const eserciziSessione = day.esercizi.map(ex => {
      const nSerie = Math.max(1, parseInt(ex.serie, 10) || 3);
      const subs = Array.isArray(ex.subExercises) ? ex.subExercises : [];

      if (subs.length > 0) {
        const rawMembers = [
          {
            exerciseId: ex.exerciseId,
            nome: ex.nome,
            gruppo: ex.gruppo || 'Altro',
            ripetizioniTarget: ex.ripetizioni || '10'
          },
          ...subs.map(sub => ({
            exerciseId: sub.exerciseId,
            nome: sub.nome,
            gruppo: sub.gruppo || 'Altro',
            ripetizioniTarget: sub.ripetizioni || '10'
          }))
        ];

        const members = rawMembers.map(m => {
          const prev = DB.getLastExercisePerformance(m.exerciseId, m.nome, categoria);
          return {
            ...m,
            prev: prev,
            sets: buildSetsArray(nSerie, prev, m.ripetizioniTarget)
          };
        });

        return {
          itemId: ex.id,
          isCompound: true,
          nome: members.map(m => m.nome).join(' + '),
          serieTarget: nSerie,
          recupero: Math.max(10, parseInt(ex.recupero, 10) || 90),
          tecnica: ex.tecnica || 'SuperSet',
          noteScheda: ex.note || '',
          note: ex.note || '',
          members: members
        };
      }

      const prev = DB.getLastExercisePerformance(ex.exerciseId, ex.nome, categoria);
      return {
        itemId: ex.id,
        isCompound: false,
        exerciseId: ex.exerciseId,
        nome: ex.nome,
        gruppo: ex.gruppo || 'Altro',
        serieTarget: nSerie,
        ripetizioniTarget: ex.ripetizioni || '10',
        recupero: Math.max(10, parseInt(ex.recupero, 10) || 90),
        tecnica: ex.tecnica || 'Serie Classica',
        noteScheda: ex.note || '',
        note: ex.note || '',
        prev: prev,
        sets: buildSetsArray(nSerie, prev, ex.ripetizioni)
      };
    });

    this.session = {
      schedaId: scheda.id,
      schedaNome: scheda.nome,
      categoria: categoria,
      dayId: day.id,
      dayNome: day.nome,
      tags: day.tags || [],
      startTime: now,
      currentIndex: 0,
      phase: 'warmup', // 'warmup' | 'workout' | 'stretching' | 'summary'
      warmupDurationSec: 0,
      esercizi: eserciziSessione,
      feedback: ''
    };

    this._persistSession();

    const overlay = document.getElementById('workout-overlay');
    overlay.classList.remove('hidden');

    this._startElapsedTicker();
    this._startWarmupTicker();
    this.renderCurrentPhase();
  },

  /* 2. RENDERIZZA LA FASE CORRENTE */
  renderCurrentPhase() {
    if (!this.session) return;
    if (this.session.phase === 'warmup') {
      this._renderWarmup();
    } else if (this.session.phase === 'workout') {
      this._renderWorkoutExercise();
    } else if (this.session.phase === 'stretching') {
      this._renderStretching();
    } else if (this.session.phase === 'summary') {
      this._renderSummary();
    }
  },

  /* 2B. SCHERMATA INIZIALE RISCALDAMENTO & MOBILITÀ */
  _renderWarmup() {
    const overlay = document.getElementById('workout-overlay');
    const s = this.session;
    const elapsedSec = Math.floor((Date.now() - s.startTime) / 1000);

    const tagsHTML = (s.tags || []).map(tag => `
      <span class="tag-mini">
        <span class="tag-dot" style="background:${DB.getTagColor(tag)};"></span>
        ${escapeHTML(tag)}
      </span>
    `).join('');

    overlay.innerHTML = `
      <div class="workout-topbar">
        <button id="wk-abort" class="btn-danger btn-sm" style="padding:7px 12px; font-size:12px;">Esci</button>
        <div style="text-align:center; min-width:0;">
          <div style="font-size:15px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${escapeHTML(s.dayNome)}
          </div>
          <div style="font-size:11px; color:var(--text-secondary);">Riscaldamento</div>
        </div>
        <div id="wk-elapsed-display" class="workout-timer-elapsed">${formatSeconds(elapsedSec)}</div>
      </div>

      <div class="stretch-screen">
        <div style="font-size:13px; text-transform:uppercase; letter-spacing:1.4px; color:var(--accent-bright); font-weight:800;">
          Fase iniziale
        </div>
        <h2 style="font-size:30px; font-weight:900;">Riscaldamento & Mobilità</h2>
        <p style="font-size:14px; color:var(--text-secondary); max-width:300px; line-height:1.5;">
          Attiva articolazioni e muscoli coinvolti oggi prima di iniziare con i carichi.
          Il tempo verrà registrato come riscaldamento nello storico.
        </p>

        ${tagsHTML ? `<div class="day-tags-row" style="justify-content:center;">${tagsHTML}</div>` : ''}

        <div id="warmup-timer-text" class="stretch-timer">
          ${formatSeconds(this.warmupElapsedSec)}
        </div>

        <button id="btn-finish-warmup" class="btn-primary-pill" style="margin-top:16px; max-width:340px;">
          Inizia gli esercizi ›
        </button>

        <button id="btn-skip-warmup" class="btn-link-accent" style="margin-top:6px;">
          Salta riscaldamento
        </button>
      </div>
    `;

    document.getElementById('wk-abort').onclick = () => {
      if (confirm('Vuoi annullare l\'allenamento in corso? I dati di questa sessione non verranno salvati.')) {
        this._closeWorkoutOverlay();
      }
    };

    document.getElementById('btn-finish-warmup').onclick = () => {
      clearInterval(this.warmupInterval);
      this.warmupInterval = null;
      this.warmupElapsedSec = this.warmupStartTime
        ? Math.max(0, Math.floor((Date.now() - this.warmupStartTime) / 1000))
        : this.warmupElapsedSec;
      this.session.warmupDurationSec = this.warmupElapsedSec;
      this.warmupStartTime = null;
      this.session.phase = 'workout';
      this._persistSession();
      this.renderCurrentPhase();
    };

    document.getElementById('btn-skip-warmup').onclick = () => {
      clearInterval(this.warmupInterval);
      this.warmupInterval = null;
      this.warmupElapsedSec = 0;
      this.warmupStartTime = null;
      this.session.warmupDurationSec = 0;
      this.session.phase = 'workout';
      this._persistSession();
      this.renderCurrentPhase();
    };
  },

  /* 3. SCHERMATA ESERCIZIO CORRENTE (Singolo o SuperSet/TriSet) */
  _renderWorkoutExercise() {
    const overlay = document.getElementById('workout-overlay');
    const s = this.session;
    const ex = s.esercizi[s.currentIndex];
    const totalEx = s.esercizi.length;
    const progressPct = Math.round(((s.currentIndex + 1) / totalEx) * 100);
    const elapsedSec = Math.floor((Date.now() - s.startTime) / 1000);
    const letters = ['A', 'B', 'C', 'D'];

    const exPillsHTML = s.esercizi.map((item, idx) => {
      const allDone = this._isExerciseAllDone(item);
      const isCurrent = idx === s.currentIndex;
      const border = allDone ? 'border: 1px solid var(--success);' : '';
      const shortLabel = item.isCompound
        ? `${item.tecnica}: ${item.members[0].nome.slice(0, 12)}…`
        : `${item.nome.slice(0, 18)}${item.nome.length > 18 ? '…' : ''}`;
      return `
        <button type="button" class="filter-chip ${isCurrent ? 'active' : ''}"
          style="${border}" data-jump-ex="${idx}">
          ${idx + 1}. ${allDone ? '✓ ' : ''}${escapeHTML(shortLabel)}
        </button>
      `;
    }).join('');

    let headerCardHTML = '';
    let prevBannerHTML = '';
    let setsSectionHTML = '';

    if (ex.isCompound) {
      const roundCount = this._getRoundCount(ex);

      headerCardHTML = `
        <div class="card" style="padding:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
            <span class="technique-badge">${escapeHTML(ex.tecnica)}</span>
            <span style="font-size:13px; color:var(--text-secondary);">
              <strong>${ex.serieTarget} serie</strong> • Rec. <strong>${formatSeconds(ex.recupero)}</strong>
            </span>
          </div>
          <div style="display:flex; flex-direction:column; gap:7px; border-left:3px solid var(--accent-bright); padding-left:10px;">
            ${ex.members.map((m, mIdx) => `
              <div>
                <div style="font-size:16px; font-weight:800; line-height:1.25;">
                  <span style="color:var(--accent-bright);">${letters[mIdx] || (mIdx + 1)})</span>
                  ${escapeHTML(m.nome)}
                </div>
                <div style="font-size:12px; color:var(--text-secondary);">
                  ${escapeHTML(m.gruppo)} • Target: <strong>${escapeHTML(m.ripetizioniTarget)} rep</strong>
                </div>
              </div>
            `).join('')}
          </div>
          <button id="wk-manual-rest" class="btn-secondary btn-sm" style="width:100%; margin-top:12px;">
            ⏱ Avvia recupero (${formatSeconds(ex.recupero)})
          </button>
        </div>
      `;

      const hasAnyPrev = ex.members.some(m => m.prev);
      prevBannerHTML = hasAnyPrev
        ? `
          <div class="set-prev-banner" style="display:flex; flex-direction:column; gap:8px;">
            <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.5px; color:var(--accent-bright); font-weight:800;">
              Riferimento ultima volta
            </div>
            ${ex.members.map((m, mIdx) => `
              <div>
                <div style="font-size:12px; font-weight:700; color:var(--text-primary); margin-bottom:3px;">
                  ${letters[mIdx] || (mIdx + 1)}) ${escapeHTML(m.nome)}
                  ${m.prev ? `<span style="color:var(--text-secondary); font-weight:500;"> (${formatDateIT(m.prev.date)})</span>` : ''}
                </div>
                ${m.prev ? `
                  <div style="display:flex; flex-wrap:wrap; gap:5px;">
                    ${m.prev.sets.map((ps, i) => `
                      <span style="background:rgba(255,255,255,0.06); padding:2px 7px; border-radius:7px; font-size:11px;">
                        <strong>S${i + 1}:</strong> ${ps.peso || 0}kg × ${ps.reps || 0}${ps.rpe ? ` (${ps.rpe})` : ''}
                      </span>
                    `).join('')}
                  </div>
                ` : `<span style="font-size:12px; color:var(--text-secondary);">Nessun dato precedente</span>`}
              </div>
            `).join('')}
          </div>
        `
        : `
          <div class="set-prev-banner">
            Prima volta che registri questa <strong>${escapeHTML(ex.tecnica)}</strong>. I carichi di oggi diventeranno il tuo riferimento!
          </div>
        `;

      let roundsHTML = '';
      for (let rIdx = 0; rIdx < roundCount; rIdx++) {
        const done = this._isRoundCompleted(ex, rIdx);
        const cardStyle = done
          ? 'background:rgba(48, 209, 88, 0.1); border-color:rgba(48, 209, 88, 0.45);'
          : '';
        const btnStyle = done
          ? 'background:var(--success); color:#000000;'
          : '';

        roundsHTML += `
          <div class="card" style="padding:12px 14px; display:flex; flex-direction:column; gap:10px; ${cardStyle}">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:14px; font-weight:800; color:${done ? 'var(--success)' : 'var(--text-primary)'};">
                Serie ${rIdx + 1} ${done ? '• Completata' : ''}
              </span>
              <button type="button" class="set-check-btn" style="margin:0; ${btnStyle}"
                data-toggle-set="${rIdx}" aria-label="Completa serie ${rIdx + 1}">
                ✓
              </button>
            </div>

            ${ex.members.map((m, mIdx) => {
              const st = m.sets[rIdx];
              return `
                <div style="display:flex; flex-direction:column; gap:5px; padding-top:${mIdx > 0 ? '8px' : '0'}; border-top:${mIdx > 0 ? '1px solid var(--border-subtle)' : 'none'};">
                  <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                    <span style="font-weight:700; color:var(--text-primary);">
                      <span style="color:var(--accent-bright);">${letters[mIdx] || (mIdx + 1)})</span> ${escapeHTML(m.nome)}
                    </span>
                    <span style="color:var(--text-secondary);">Target ${escapeHTML(m.ripetizioniTarget)}</span>
                  </div>
                  <div class="input-row-3">
                    <input class="set-input" type="text" inputmode="decimal"
                      placeholder="${escapeHTML(st.placeholderPeso)}"
                      value="${escapeHTML(st.peso)}"
                      data-compound-member="${mIdx}" data-set-idx="${rIdx}" data-set-field="peso"
                      aria-label="Kg ${escapeHTML(m.nome)} serie ${rIdx + 1}">
                    <input class="set-input" type="text" inputmode="numeric"
                      placeholder="${escapeHTML(st.placeholderReps)}"
                      value="${escapeHTML(st.reps)}"
                      data-compound-member="${mIdx}" data-set-idx="${rIdx}" data-set-field="reps"
                      aria-label="Reps ${escapeHTML(m.nome)} serie ${rIdx + 1}">
                    <input class="set-input" type="text" inputmode="decimal"
                      placeholder="RPE"
                      value="${escapeHTML(st.rpe)}"
                      data-compound-member="${mIdx}" data-set-idx="${rIdx}" data-set-field="rpe"
                      aria-label="RPE ${escapeHTML(m.nome)} serie ${rIdx + 1}">
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      }

      setsSectionHTML = `
        <div style="display:flex; flex-direction:column; gap:10px;">
          <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; text-align:center; font-size:11px; font-weight:700; color:var(--text-secondary); text-transform:uppercase; padding:0 14px;">
            <span>Kg</span>
            <span>Reps</span>
            <span>RPE</span>
          </div>
          ${roundsHTML}
          <div style="display:flex; gap:8px; margin-top:2px;">
            <button id="wk-add-set" class="btn-secondary btn-sm" style="flex:1;">+ Aggiungi serie</button>
            ${roundCount > 1 ? `<button id="wk-rem-set" class="btn-secondary btn-sm" style="flex:0 0 auto; color:var(--text-secondary);">- Rimuovi</button>` : ''}
          </div>
        </div>
      `;
    } else {
      headerCardHTML = `
        <div class="card" style="padding:16px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
            <div>
              <div style="font-size:20px; font-weight:800; line-height:1.2;">${escapeHTML(ex.nome)}</div>
              <div style="font-size:13px; color:var(--text-secondary); margin-top:6px; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
                <span>Target: <strong>${ex.serieTarget} × ${escapeHTML(ex.ripetizioniTarget)}</strong></span>
                <span>• Rec. <strong>${formatSeconds(ex.recupero)}</strong></span>
              </div>
            </div>
            <span class="technique-badge">${escapeHTML(ex.tecnica)}</span>
          </div>

          <button id="wk-manual-rest" class="btn-secondary btn-sm" style="width:100%; margin-top:12px;">
            ⏱ Avvia recupero (${formatSeconds(ex.recupero)})
          </button>
        </div>
      `;

      prevBannerHTML = ex.prev
        ? `
          <div class="set-prev-banner">
            <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.5px; color:var(--accent-bright); font-weight:800; margin-bottom:4px;">
              Ultima volta (${formatDateIT(ex.prev.date)})
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:6px;">
              ${ex.prev.sets.map((ps, i) => `
                <span style="background:rgba(255,255,255,0.06); padding:3px 8px; border-radius:8px; font-size:12px;">
                  <strong>S${i + 1}:</strong> ${ps.peso || 0} kg × ${ps.reps || 0}${ps.rpe ? ` (RPE ${ps.rpe})` : ''}
                </span>
              `).join('')}
            </div>
            ${ex.prev.note ? `<div style="margin-top:6px; font-size:12px; font-style:italic;">Nota prec.: ${escapeHTML(ex.prev.note)}</div>` : ''}
          </div>
        `
        : `
          <div class="set-prev-banner">
            Prima volta che registri <strong>${escapeHTML(ex.nome)}</strong>. I carichi di oggi diventeranno il tuo riferimento!
          </div>
        `;

      const setsHTML = ex.sets.map((st, idx) => `
        <div class="set-row ${st.completed ? 'completed' : ''}" data-set-row="${idx}">
          <div class="set-num">${idx + 1}</div>
          <input class="set-input" type="text" inputmode="decimal"
            placeholder="${escapeHTML(st.placeholderPeso)}"
            value="${escapeHTML(st.peso)}"
            data-set-field="peso" data-set-idx="${idx}" aria-label="Peso serie ${idx + 1}">
          <input class="set-input" type="text" inputmode="numeric"
            placeholder="${escapeHTML(st.placeholderReps)}"
            value="${escapeHTML(st.reps)}"
            data-set-field="reps" data-set-idx="${idx}" aria-label="Ripetizioni serie ${idx + 1}">
          <input class="set-input" type="text" inputmode="decimal"
            placeholder="RPE"
            value="${escapeHTML(st.rpe)}"
            data-set-field="rpe" data-set-idx="${idx}" aria-label="RPE serie ${idx + 1}">
          <button type="button" class="set-check-btn" data-toggle-set="${idx}" aria-label="Completa serie ${idx + 1}">
            ✓
          </button>
        </div>
      `).join('');

      setsSectionHTML = `
        <div style="display:flex; flex-direction:column; gap:8px;">
          <div class="sets-header">
            <span>Set</span>
            <span>Kg</span>
            <span>Reps</span>
            <span>RPE</span>
            <span>OK</span>
          </div>
          ${setsHTML}
          <div style="display:flex; gap:8px; margin-top:4px;">
            <button id="wk-add-set" class="btn-secondary btn-sm" style="flex:1;">+ Aggiungi serie</button>
            ${ex.sets.length > 1 ? `<button id="wk-rem-set" class="btn-secondary btn-sm" style="flex:0 0 auto; color:var(--text-secondary);">- Rimuovi</button>` : ''}
          </div>
        </div>
      `;
    }

    const isLastExercise = s.currentIndex === totalEx - 1;

    overlay.innerHTML = `
      <div class="workout-topbar">
        <button id="wk-abort" class="btn-danger btn-sm" style="padding:7px 12px; font-size:12px;">Esci</button>
        <div style="text-align:center; min-width:0;">
          <div style="font-size:15px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${escapeHTML(s.dayNome)}
          </div>
          <div style="font-size:11px; color:var(--text-secondary);">
            Blocco ${s.currentIndex + 1} di ${totalEx}
          </div>
        </div>
        <div id="wk-elapsed-display" class="workout-timer-elapsed">${formatSeconds(elapsedSec)}</div>
      </div>

      <div class="workout-progress-bar">
        <div class="workout-progress-fill" style="width:${progressPct}%;"></div>
      </div>

      <div class="workout-body">
        <div class="filter-chips">${exPillsHTML}</div>
        ${headerCardHTML}
        ${prevBannerHTML}
        ${setsSectionHTML}

        <div class="form-group">
          <label class="form-label" for="wk-ex-note">Note tecniche</label>
          <textarea id="wk-ex-note" class="form-textarea" style="min-height:68px;"
            placeholder="Es. Altezza panca, sensazioni, tecnica...">${escapeHTML(ex.note)}</textarea>
        </div>
      </div>

      <div class="workout-footer">
        ${s.currentIndex > 0
          ? `<button id="wk-prev-ex" class="btn-secondary" style="flex:0.45;">‹ Prec.</button>`
          : ''}
        <button id="wk-next-ex" class="btn-primary">
          ${isLastExercise ? 'Fine esercizi → Stretching' : 'Prossimo esercizio ›'}
        </button>
      </div>
    `;

    // --- Event Listeners ---
    document.getElementById('wk-abort').onclick = () => {
      if (confirm('Vuoi annullare l\'allenamento in corso? I dati di questa sessione non verranno salvati.')) {
        this._closeWorkoutOverlay();
      }
    };

    overlay.querySelectorAll('[data-jump-ex]').forEach(btn => {
      btn.onclick = () => {
        s.currentIndex = parseInt(btn.dataset.jumpEx, 10);
        this._persistSession();
        this.renderCurrentPhase();
      };
    });

    overlay.querySelectorAll('[data-set-field]:not([data-compound-member])').forEach(input => {
      input.addEventListener('input', (e) => {
        const idx = parseInt(input.dataset.setIdx, 10);
        const field = input.dataset.setField;
        ex.sets[idx][field] = e.target.value.replace(',', '.');
        this._persistSession();
      });
    });

    overlay.querySelectorAll('[data-compound-member]').forEach(input => {
      input.addEventListener('input', (e) => {
        const mIdx = parseInt(input.dataset.compoundMember, 10);
        const rIdx = parseInt(input.dataset.setIdx, 10);
        const field = input.dataset.setField;
        ex.members[mIdx].sets[rIdx][field] = e.target.value.replace(',', '.');
        this._persistSession();
      });
    });

    const noteEl = document.getElementById('wk-ex-note');
    if (noteEl) {
      noteEl.addEventListener('input', (e) => {
        ex.note = e.target.value;
        this._persistSession();
      });
    }

    overlay.querySelectorAll('[data-toggle-set]').forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.toggleSet, 10);
        this._toggleSetCompleted(idx);
      };
    });

    document.getElementById('wk-manual-rest').onclick = () => {
      this._openRestTimer(ex.recupero, {
        exerciseName: this._getExerciseDisplayName(ex),
        prevList: this._buildRestPrevList(ex),
        nextIndexOnFinish: null,
        isTransition: false
      });
    };

    document.getElementById('wk-add-set').onclick = () => {
      if (ex.isCompound) {
        ex.members.forEach(m => {
          const last = m.sets[m.sets.length - 1];
          m.sets.push({
            peso: last ? last.peso : '',
            reps: last ? last.reps : '',
            rpe: '',
            completed: false,
            placeholderPeso: last ? last.placeholderPeso : 'kg',
            placeholderReps: last ? last.placeholderReps : (m.ripetizioniTarget || 'rep')
          });
        });
      } else {
        const last = ex.sets[ex.sets.length - 1];
        ex.sets.push({
          peso: last ? last.peso : '',
          reps: last ? last.reps : '',
          rpe: '',
          completed: false,
          placeholderPeso: last ? last.placeholderPeso : 'kg',
          placeholderReps: last ? last.placeholderReps : (ex.ripetizioniTarget || 'rep')
        });
      }
      this._persistSession();
      this._renderWorkoutExercise();
    };

    const remBtn = document.getElementById('wk-rem-set');
    if (remBtn) {
      remBtn.onclick = () => {
        if (this._getRoundCount(ex) > 1) {
          if (ex.isCompound) {
            ex.members.forEach(m => m.sets.pop());
          } else {
            ex.sets.pop();
          }
          this._persistSession();
          this._renderWorkoutExercise();
        }
      };
    }

    const prevBtn = document.getElementById('wk-prev-ex');
    if (prevBtn) {
      prevBtn.onclick = () => {
        s.currentIndex = Math.max(0, s.currentIndex - 1);
        this._persistSession();
        this.renderCurrentPhase();
      };
    }

    document.getElementById('wk-next-ex').onclick = () => {
      if (isLastExercise) {
        this._startStretching();
      } else {
        s.currentIndex += 1;
        this._persistSession();
        this.renderCurrentPhase();
      }
    };
  },

  /* 4. SPUNTA DI UNA SERIE + AVVIO AUTOMATICO RECUPERO O STRETCHING */
  _toggleSetCompleted(setIdx) {
    const s = this.session;
    const ex = s.esercizi[s.currentIndex];
    const alreadyDone = this._isRoundCompleted(ex, setIdx);

    if (alreadyDone) {
      if (ex.isCompound) {
        ex.members.forEach(m => { if (m.sets[setIdx]) m.sets[setIdx].completed = false; });
      } else {
        ex.sets[setIdx].completed = false;
      }
      this._persistSession();
      this._renderWorkoutExercise();
      return;
    }

    if (ex.isCompound) {
      ex.members.forEach(m => { if (m.sets[setIdx]) m.sets[setIdx].completed = true; });
    } else {
      ex.sets[setIdx].completed = true;
    }
    this._persistSession();

    const allSetsDone = this._isExerciseAllDone(ex);
    const hasNextExercise = s.currentIndex < s.esercizi.length - 1;

    this._renderWorkoutExercise();

    if (allSetsDone && !hasNextExercise) {
      showToast('Ultimo esercizio completato! Ora stretching.');
      setTimeout(() => this._startStretching(), 350);
      return;
    }

    const completedRef = {
      exerciseIndex: s.currentIndex,
      setIndex: setIdx
    };

    if (allSetsDone && hasNextExercise) {
      const nextEx = s.esercizi[s.currentIndex + 1];
      this._openRestTimer(ex.recupero, {
        exerciseName: this._getExerciseDisplayName(nextEx),
        prevList: this._buildRestPrevList(nextEx),
        nextIndexOnFinish: s.currentIndex + 1,
        isTransition: true,
        completedRef
      });
      return;
    }

    this._openRestTimer(ex.recupero, {
      exerciseName: this._getExerciseDisplayName(ex),
      prevList: this._buildRestPrevList(ex),
      nextIndexOnFinish: null,
      isTransition: false,
      completedRef
    });
  },

  /* 5. SCHERMATA DEDICATA TIMER DI RECUPERO */
  _openRestTimer(seconds, context, customEndTime = null) {
    this._clearRestTimer();
    this._stopRestAudio();
    this.restContext = context;
    this.restEndTime = customEndTime || (Date.now() + seconds * 1000);
    this._persistSession();

    const existing = document.getElementById('rest-screen-overlay');
    if (existing) existing.remove();

    const prevList = Array.isArray(context.prevList)
      ? context.prevList
      : [{ nome: context.exerciseName, prev: context.prevData || null }];

    const prevHTML = `
      <div class="rest-prev-card" style="max-height:34vh; overflow-y:auto;">
        <div class="rest-prev-title">
          ${context.isTransition ? 'Prossimo blocco • Ultima volta' : 'Ultima volta'}
        </div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          ${prevList.map(item => `
            <div>
              <div style="font-size:15px; font-weight:800; margin-bottom:6px;">
                ${escapeHTML(item.nome)}
                ${item.prev ? `<span style="font-size:11px; color:var(--text-secondary); font-weight:500;"> (${formatDateIT(item.prev.date)})</span>` : ''}
              </div>
              ${item.prev ? `
                <div style="display:flex; flex-direction:column; gap:5px;">
                  ${item.prev.sets.map((ps, idx) => `
                    <div style="display:flex; justify-content:space-between; font-size:13px; padding:5px 9px; background:rgba(255,255,255,0.04); border-radius:8px;">
                      <span style="color:var(--text-secondary);">Serie ${idx + 1}</span>
                      <strong>${ps.peso || 0} kg × ${ps.reps || 0} rep${ps.rpe ? ` • RPE ${ps.rpe}` : ''}</strong>
                    </div>
                  `).join('')}
                </div>
                ${item.prev.note ? `<div style="margin-top:5px; font-size:11px; color:var(--text-secondary); font-style:italic;">Nota prec.: ${escapeHTML(item.prev.note)}</div>` : ''}
              ` : `
                <div style="font-size:12px; color:var(--text-secondary);">Nessun dato precedente salvato.</div>
              `}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const hasCompletedRef = Boolean(context && context.completedRef);

    const restEl = document.createElement('div');
    restEl.id = 'rest-screen-overlay';
    restEl.className = 'rest-screen';
    restEl.innerHTML = `
      <div style="width:100%;">
        <div style="font-size:13px; text-transform:uppercase; letter-spacing:1.2px; color:var(--text-secondary); font-weight:700;">
          ${context.isTransition ? 'Recupero tra esercizi' : 'Recupero tra le serie'}
        </div>
        <div style="font-size:18px; font-weight:800; margin-top:6px;">
          ${escapeHTML(context.exerciseName)}
        </div>
      </div>

      <div class="rest-circle">
        <div id="rest-countdown-text" class="rest-countdown">${formatSeconds(seconds)}</div>
        <div style="font-size:12px; color:var(--text-secondary); margin-top:4px;">RECUPERO</div>
      </div>

      ${prevHTML}

      <div class="rest-actions-stack">
        <div class="rest-controls">
          <button id="rest-minus-15" class="btn-secondary" style="flex:0.65;">-15s</button>
          <button id="rest-plus-15" class="btn-secondary" style="flex:0.65;">+15s</button>
          <button id="rest-skip" class="btn-primary">Salta recupero</button>
        </div>
        ${hasCompletedRef ? `
          <button type="button" id="rest-cancel-set" class="btn-rest-cancel">
            Annulla serie
          </button>
        ` : ''}
      </div>
    `;

    document.getElementById('workout-overlay').appendChild(restEl);

    const updateTick = () => {
      const remainingMs = this.restEndTime - Date.now();
      const remainingSec = Math.ceil(remainingMs / 1000);
      const label = document.getElementById('rest-countdown-text');

      if (remainingSec <= 0) {
        this._playRestBeep();
        this._finishRestTimer();
        return;
      }
      if (label) {
        label.textContent = formatSeconds(remainingSec);
      }
    };

    this.restInterval = setInterval(updateTick, 250);

    document.getElementById('rest-minus-15').onclick = () => {
      this.restEndTime -= 15000;
      this._persistSession();
      updateTick();
    };

    document.getElementById('rest-plus-15').onclick = () => {
      this.restEndTime += 15000;
      this._persistSession();
      updateTick();
    };

    document.getElementById('rest-skip').onclick = () => {
      this._finishRestTimer();
    };

    const cancelSetBtn = document.getElementById('rest-cancel-set');
    if (cancelSetBtn) {
      cancelSetBtn.onclick = () => {
        this._cancelCompletedSetFromRest();
      };
    }
  },

  _cancelCompletedSetFromRest() {
    this._clearRestTimer();
    this._stopRestAudio();

    const el = document.getElementById('rest-screen-overlay');
    if (el) el.remove();

    const ref = this.restContext ? this.restContext.completedRef : null;
    this.restEndTime = null;
    this.restContext = null;

    if (this.session && ref && this.session.esercizi && this.session.esercizi[ref.exerciseIndex]) {
      this.session.currentIndex = ref.exerciseIndex;
      this.session.phase = 'workout';
      const targetEx = this.session.esercizi[ref.exerciseIndex];

      if (targetEx.isCompound && Array.isArray(targetEx.members)) {
        targetEx.members.forEach(m => {
          if (m.sets && m.sets[ref.setIndex]) {
            m.sets[ref.setIndex].completed = false;
          }
        });
      } else if (targetEx.sets && targetEx.sets[ref.setIndex]) {
        targetEx.sets[ref.setIndex].completed = false;
      }

      this._persistSession();
      this._renderWorkoutExercise();
      showToast('Serie annullata');
    } else {
      this._persistSession();
    }
  },

  _finishRestTimer() {
    this._clearRestTimer();
    const el = document.getElementById('rest-screen-overlay');
    if (el) el.remove();

    const nextIdx = this.restContext ? this.restContext.nextIndexOnFinish : null;
    this.restEndTime = null;
    this.restContext = null;

    if (nextIdx !== null && this.session) {
      this.session.currentIndex = nextIdx;
      this._persistSession();
      this.renderCurrentPhase();
    } else {
      this._persistSession();
    }
  },

  _stopRestAudio() {
    try {
      if (this._activeOsc) {
        this._activeOsc.stop();
        this._activeOsc.disconnect();
        this._activeOsc = null;
      }
    } catch (e) {}
    try {
      if (this._activeAudioCtx) {
        this._activeAudioCtx.close();
        this._activeAudioCtx = null;
      }
    } catch (e) {}
    if (navigator.vibrate) {
      try { navigator.vibrate(0); } catch (e) {}
    }
  },

  _playRestBeep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      this._activeAudioCtx = ctx;
      this._activeOsc = osc;
      osc.onended = () => {
        if (this._activeOsc === osc) this._activeOsc = null;
        if (this._activeAudioCtx === ctx) {
          this._activeAudioCtx = null;
          try { ctx.close(); } catch (e) {}
        }
      };
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch (e) {}
    if (navigator.vibrate) {
      navigator.vibrate([180, 80, 180]);
    }
  },

  /* 6. SCHERMATA STRETCHING */
  _startStretching() {
    if (!this.session) return;
    this._clearRestTimer();
    this._stopRestAudio();
    this.restEndTime = null;
    this.restContext = null;
    const restEl = document.getElementById('rest-screen-overlay');
    if (restEl) restEl.remove();

    this.session.phase = 'stretching';
    this.stretchStartTime = Date.now();
    this.stretchElapsedSec = 0;
    this._persistSession();

    this._renderStretching();
    this._startStretchTicker();
  },

  _backToLastExerciseFromStretching() {
    clearInterval(this.stretchInterval);
    this.stretchInterval = null;
    this.stretchStartTime = null;
    this.stretchElapsedSec = 0;
    if (!this.session) return;
    this.session.phase = 'workout';
    if (Array.isArray(this.session.esercizi) && this.session.esercizi.length > 0) {
      this.session.currentIndex = this.session.esercizi.length - 1;
    }
    this._persistSession();
    this.renderCurrentPhase();
  },

  _renderStretching() {
    const overlay = document.getElementById('workout-overlay');
    const s = this.session;
    const elapsedSec = Math.floor((Date.now() - s.startTime) / 1000);

    const tagsHTML = (s.tags || []).map(tag => `
      <span class="tag-mini">
        <span class="tag-dot" style="background:${DB.getTagColor(tag)};"></span>
        ${escapeHTML(tag)}
      </span>
    `).join('');

    overlay.innerHTML = `
      <div class="workout-topbar">
        <button id="stretch-back-workout" class="btn-secondary btn-sm" style="flex:0 0 auto; padding:7px 12px; font-size:12px;">
          ‹ Esercizi
        </button>
        <div style="font-size:15px; font-weight:800;">Defaticamento</div>
        <div id="wk-elapsed-display" class="workout-timer-elapsed">${formatSeconds(elapsedSec)}</div>
      </div>

      <div class="stretch-screen">
        <div style="font-size:13px; text-transform:uppercase; letter-spacing:1.4px; color:var(--accent-bright); font-weight:800;">
          Fase finale
        </div>
        <h2 style="font-size:30px; font-weight:900;">Stretching & Mobilità</h2>
        <p style="font-size:14px; color:var(--text-secondary); max-width:300px; line-height:1.5;">
          Prenditi il tuo tempo per allungare i muscoli allenati oggi e abbassare il battito.
          Il cronometro resterà attivo finché non concludi la sessione.
        </p>

        ${tagsHTML ? `<div class="day-tags-row" style="justify-content:center;">${tagsHTML}</div>` : ''}

        <div id="stretch-timer-text" class="stretch-timer">
          ${formatSeconds(this.stretchElapsedSec)}
        </div>

        <button id="btn-finish-workout" class="btn-primary-pill" style="margin-top:16px; max-width:340px;">
          Allenamento terminato
        </button>

        <button id="btn-skip-stretch" class="btn-link-accent" style="margin-top:6px;">
          Salta stretching
        </button>

        <button type="button" id="btn-stretch-back-workout" class="btn-subtle-ghost">
          ‹ Torna agli esercizi
        </button>
      </div>
    `;

    document.getElementById('stretch-back-workout').onclick = () => this._backToLastExerciseFromStretching();
    document.getElementById('btn-stretch-back-workout').onclick = () => this._backToLastExerciseFromStretching();

    document.getElementById('btn-finish-workout').onclick = () => {
      clearInterval(this.stretchInterval);
      clearInterval(this.elapsedInterval);
      this.stretchElapsedSec = this.stretchStartTime
        ? Math.max(0, Math.floor((Date.now() - this.stretchStartTime) / 1000))
        : this.stretchElapsedSec;
      this.session.totalDurationSec = Math.floor((Date.now() - this.session.startTime) / 1000);
      this.session.stretchDurationSec = this.stretchElapsedSec;
      this.session.phase = 'summary';
      this.summaryEditingKey = null;
      this._persistSession();
      this.renderCurrentPhase();
    };

    document.getElementById('btn-skip-stretch').onclick = () => {
      clearInterval(this.stretchInterval);
      clearInterval(this.elapsedInterval);
      this.stretchInterval = null;
      this.elapsedInterval = null;
      this.stretchElapsedSec = 0;
      this.stretchStartTime = null;
      this.session.totalDurationSec = Math.floor((Date.now() - this.session.startTime) / 1000);
      this.session.stretchDurationSec = 0;
      this.session.phase = 'summary';
      this.summaryEditingKey = null;
      this._persistSession();
      this.renderCurrentPhase();
    };
  },

  /* 7. SCHERMATA RESOCONTO FINALE E FEEDBACK */
  _updateSummaryLiveMetrics() {
    if (!this.session) return;
    const flatExercises = this._flattenSessionExercises(this.session);
    const { completedSets, totalVolume, totalExercisesDone } = this._computeSummaryStats(flatExercises);

    const volEl = document.getElementById('summary-total-volume');
    if (volEl) volEl.textContent = `${totalVolume.toLocaleString('it-IT')} kg`;

    const setsEl = document.getElementById('summary-completed-sets');
    if (setsEl) setsEl.textContent = String(completedSets);

    const exDoneEl = document.getElementById('summary-exercises-done');
    if (exDoneEl) exDoneEl.textContent = String(totalExercisesDone);

    const exTitleCountEl = document.getElementById('summary-exercises-title-count');
    if (exTitleCountEl) exTitleCountEl.textContent = String(totalExercisesDone);

    if (this.summaryEditingKey !== null) {
      const edited = flatExercises.find(item => item.summaryKey === this.summaryEditingKey);
      const edCountEl = document.getElementById(`summary-ed-count-${this.summaryEditingKey}`);
      if (edited && edCountEl) {
        const doneLen = (edited.sets || []).filter(st => st.completed).length;
        edCountEl.textContent = `${doneLen} ${doneLen === 1 ? 'serie completata' : 'serie completate'}`;
      }
    }
  },

  _renderSummary() {
    const overlay = document.getElementById('workout-overlay');
    const s = this.session;
    const flatExercises = this._flattenSessionExercises(s);
    const { completedSets, totalVolume, totalExercisesDone } = this._computeSummaryStats(flatExercises);

    const exSummaryHTML = flatExercises.map(ex => {
      const done = (ex.sets || []).filter(st => st.completed);
      const isEditing = this.summaryEditingKey === ex.summaryKey;
      if (done.length === 0 && !isEditing) return '';

      if (isEditing) {
        const setsList = ex.sets || [];
        return `
          <div class="summary-inline-editor" data-summary-editor="${escapeHTML(ex.summaryKey)}">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <div style="min-width:0;">
                <div style="font-size:15px; font-weight:800;">${escapeHTML(ex.nome)}</div>
                <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">
                  <span id="summary-ed-count-${escapeHTML(ex.summaryKey)}">${done.length} ${done.length === 1 ? 'serie completata' : 'serie completate'}</span> • ${escapeHTML(ex.tecnica)}
                </div>
              </div>
              <button type="button" id="summary-ed-done" class="btn-primary btn-sm" style="flex:0 0 auto;">Fatto</button>
            </div>

            ${setsList.length > 0 ? `
              <div class="sets-header sets-header-edit">
                <span>Set</span>
                <span>Kg</span>
                <span>Reps</span>
                <span>RPE</span>
                <span>OK</span>
                <span></span>
              </div>
              ${setsList.map((st, sIdx) => `
                <div class="set-row set-row-edit ${st.completed ? 'completed' : ''}" id="summary-ed-row-${sIdx}">
                  <div class="set-num">${sIdx + 1}</div>
                  <input class="set-input" type="text" inputmode="decimal"
                    placeholder="${escapeHTML(st.placeholderPeso || 'kg')}"
                    value="${escapeHTML(st.peso)}"
                    data-sum-set="${sIdx}" data-sum-field="peso"
                    aria-label="Kg serie ${sIdx + 1}">
                  <input class="set-input" type="text" inputmode="numeric"
                    placeholder="${escapeHTML(st.placeholderReps || 'rep')}"
                    value="${escapeHTML(st.reps)}"
                    data-sum-set="${sIdx}" data-sum-field="reps"
                    aria-label="Ripetizioni serie ${sIdx + 1}">
                  <input class="set-input" type="text" inputmode="decimal"
                    placeholder="RPE"
                    value="${escapeHTML(st.rpe)}"
                    data-sum-set="${sIdx}" data-sum-field="rpe"
                    aria-label="RPE serie ${sIdx + 1}">
                  <button type="button" class="set-check-btn" data-sum-toggle="${sIdx}" aria-label="Completa serie ${sIdx + 1}">✓</button>
                  <button type="button" class="set-remove-btn" data-sum-del="${sIdx}" aria-label="Rimuovi serie ${sIdx + 1}">✕</button>
                </div>
              `).join('')}
            ` : `
              <div style="font-size:12px; color:var(--text-secondary); padding:4px 0;">
                Nessuna serie presente. Aggiungine una qui sotto.
              </div>
            `}

            <button type="button" id="summary-ed-add-set" class="btn-secondary btn-sm" style="width:100%;">
              + Aggiungi serie
            </button>

            <div class="form-group" style="gap:4px;">
              <label class="form-label" for="summary-ed-note" style="font-size:12px;">Note tecniche</label>
              <input id="summary-ed-note" class="form-input" style="padding:9px 12px; font-size:13px;" type="text"
                placeholder="Note tecniche esercizio..." value="${escapeHTML(ex.note)}">
            </div>
          </div>
        `;
      }

      const bestSet = done.reduce((best, cur) => {
        const scoreCur = DB.estimate1RM(cur.peso, cur.reps);
        const scoreBest = DB.estimate1RM(best.peso, best.reps);
        return scoreCur > scoreBest ? cur : best;
      }, done[0]);

      return `
        <div class="pr-row summary-ex-row" data-summary-row="${escapeHTML(ex.summaryKey)}">
          <div style="min-width:0; flex:1;">
            <div style="font-size:14px; font-weight:700;">${escapeHTML(ex.nome)}</div>
            <div style="font-size:12px; color:var(--text-secondary);">
              ${done.length} serie • ${escapeHTML(ex.tecnica)}
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-shrink:0;">
            <div style="text-align:right;">
              <div style="font-size:14px; font-weight:800; color:var(--accent-bright);">
                ${bestSet.peso || 0} kg × ${bestSet.reps || 0}
              </div>
              <div style="font-size:11px; color:var(--text-secondary);">Miglior serie</div>
            </div>
            <button type="button" class="summary-edit-btn" data-summary-edit="${escapeHTML(ex.summaryKey)}" aria-label="Modifica ${escapeHTML(ex.nome)}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9"/>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join('');

    overlay.innerHTML = `
      <div class="workout-topbar">
        <div style="width:42px;"></div>
        <div style="font-size:16px; font-weight:800;">Resoconto Allenamento</div>
        <div style="width:42px;"></div>
      </div>

      <div class="workout-body">
        <div style="text-align:center; padding:8px 0 4px;">
          <div style="font-size:13px; color:var(--accent-bright); font-weight:800; text-transform:uppercase; letter-spacing:1px;">
            Ottimo lavoro!
          </div>
          <h2 style="font-size:26px; font-weight:900; margin-top:4px;">${escapeHTML(s.dayNome)}</h2>
          <div style="font-size:13px; color:var(--text-secondary); margin-top:2px;">
            ${escapeHTML(s.schedaNome)} • ${formatDateIT(getTodayYMD())}
          </div>
          <div style="margin-top:8px;">
            ${DB.renderCategoryBadge(s.categoria)}
          </div>
        </div>

        <div class="summary-grid">
          <div class="summary-stat-card">
            <div class="summary-value">${formatSeconds(s.totalDurationSec || 0)}</div>
            <div class="summary-label">Durata totale</div>
          </div>
          <div class="summary-stat-card">
            <div id="summary-total-volume" class="summary-value">${totalVolume.toLocaleString('it-IT')} kg</div>
            <div class="summary-label">Volume sollevato</div>
          </div>
          <div class="summary-stat-card">
            <div class="summary-value">${formatSeconds(s.warmupDurationSec || 0)}</div>
            <div class="summary-label">Riscaldamento</div>
          </div>
          <div class="summary-stat-card">
            <div class="summary-value">${formatSeconds(s.stretchDurationSec || 0)}</div>
            <div class="summary-label">Stretching</div>
          </div>
          <div class="summary-stat-card">
            <div id="summary-completed-sets" class="summary-value">${completedSets}</div>
            <div class="summary-label">Serie completate</div>
          </div>
          <div class="summary-stat-card">
            <div id="summary-exercises-done" class="summary-value">${totalExercisesDone}</div>
            <div class="summary-label">Esercizi svolti</div>
          </div>
        </div>

        ${exSummaryHTML ? `
          <div class="card">
            <div class="card-title" style="margin-bottom:8px;">
              Esercizi svolti (<span id="summary-exercises-title-count">${totalExercisesDone}</span>)
            </div>
            ${exSummaryHTML}
          </div>
        ` : ''}

        <div class="form-group">
          <label class="form-label" for="wk-feedback">Feedback di fine allenamento</label>
          <textarea id="wk-feedback" class="form-textarea"
            placeholder="Come ti sei sentito oggi? Energia, pump, carichi da aumentare la prossima settimana, eventuali fastidi...">${escapeHTML(s.feedback)}</textarea>
        </div>
      </div>

      <div class="workout-footer">
        <button id="wk-discard" class="btn-secondary" style="flex:0.45;">Scarta</button>
        <button id="wk-save-final" class="btn-primary">Salva nello storico</button>
      </div>
    `;

    overlay.querySelectorAll('[data-summary-edit]').forEach(btn => {
      btn.onclick = () => {
        this.summaryEditingKey = btn.dataset.summaryEdit;
        this._renderSummary();
      };
    });

    if (this.summaryEditingKey !== null) {
      const activeEx = flatExercises.find(item => item.summaryKey === this.summaryEditingKey);
      if (activeEx && activeEx.sourceRef) {
        const targetSets = activeEx.sourceRef.sets;

        overlay.querySelectorAll('[data-sum-set]').forEach(inp => {
          inp.addEventListener('input', (e) => {
            const sIdx = parseInt(inp.dataset.sumSet, 10);
            const field = inp.dataset.sumField;
            if (targetSets[sIdx]) {
              targetSets[sIdx][field] = e.target.value.replace(',', '.');
              this._persistSession();
              this._updateSummaryLiveMetrics();
            }
          });
        });

        overlay.querySelectorAll('[data-sum-toggle]').forEach(btn => {
          btn.onclick = () => {
            const sIdx = parseInt(btn.dataset.sumToggle, 10);
            if (targetSets[sIdx]) {
              targetSets[sIdx].completed = !targetSets[sIdx].completed;
              const rowEl = document.getElementById(`summary-ed-row-${sIdx}`);
              if (rowEl) rowEl.classList.toggle('completed', targetSets[sIdx].completed);
              this._persistSession();
              this._updateSummaryLiveMetrics();
            }
          };
        });

        overlay.querySelectorAll('[data-sum-del]').forEach(btn => {
          btn.onclick = () => {
            const sIdx = parseInt(btn.dataset.sumDel, 10);
            targetSets.splice(sIdx, 1);
            this._persistSession();
            this._renderSummary();
          };
        });

        const addBtn = document.getElementById('summary-ed-add-set');
        if (addBtn) {
          addBtn.onclick = () => {
            const last = targetSets[targetSets.length - 1];
            targetSets.push({
              peso: last ? last.peso : '',
              reps: last ? last.reps : '',
              rpe: '',
              completed: true,
              placeholderPeso: last ? last.placeholderPeso : 'kg',
              placeholderReps: last ? last.placeholderReps : 'rep'
            });
            this._persistSession();
            this._renderSummary();
          };
        }

        const noteEl = document.getElementById('summary-ed-note');
        if (noteEl) {
          noteEl.addEventListener('input', (e) => {
            activeEx.sourceRef.note = e.target.value;
            this._persistSession();
          });
        }

        const doneBtn = document.getElementById('summary-ed-done');
        if (doneBtn) {
          doneBtn.onclick = () => {
            this.summaryEditingKey = null;
            this._persistSession();
            this._renderSummary();
          };
        }
      }
    }

    document.getElementById('wk-feedback').addEventListener('input', (e) => {
      s.feedback = e.target.value;
      this._persistSession();
    });

    document.getElementById('wk-discard').onclick = () => {
      if (confirm('Sei sicuro di voler scartare questo allenamento senza salvarlo?')) {
        this._closeWorkoutOverlay();
      }
    };

    document.getElementById('wk-save-final').onclick = () => {
      this._saveSessionToDB();
    };
  },

  /* 8. SALVA DEFINITIVAMENTE L'ALLENAMENTO NELLO STORICO */
  _saveSessionToDB() {
    const s = this.session;
    const nowIso = new Date().toISOString();
    const flatExercises = this._flattenSessionExercises(s);
    const { totalVolume, completedSets } = this._computeSummaryStats(flatExercises);

    const record = {
      id: DB.uid('wrk'),
      schedaId: s.schedaId,
      schedaNome: s.schedaNome,
      categoria: DB.normalizeCategory(s.categoria),
      dayId: s.dayId,
      dayNome: s.dayNome,
      tags: s.tags || [],
      date: nowIso,
      dateKey: getTodayYMD(),
      durationSec: s.totalDurationSec || 0,
      warmupSec: s.warmupDurationSec || 0,
      stretchSec: s.stretchDurationSec || 0,
      totalVolume: totalVolume,
      totalSets: completedSets,
      feedback: (s.feedback || '').trim(),
      esercizi: flatExercises.map(ex => ({
        exerciseId: ex.exerciseId,
        nome: ex.nome,
        gruppo: ex.gruppo,
        tecnica: ex.tecnica,
        recupero: ex.recupero,
        note: (ex.note || '').trim(),
        sets: (ex.sets || []).map(st => {
          const rpeParsed = parseFloat(String(st.rpe || '').replace(',', '.'));
          return {
            peso: parseFloat(String(st.peso).replace(',', '.')) || 0,
            reps: parseInt(st.reps, 10) || 0,
            rpe: (!isNaN(rpeParsed) && rpeParsed > 0) ? rpeParsed : null,
            completed: Boolean(st.completed)
          };
        })
      }))
    };

    DB.state.workouts.push(record);
    DB.save();

    this._closeWorkoutOverlay();
    if (typeof SchedeManager !== 'undefined') SchedeManager.renderHome();
    if (typeof AtletaManager !== 'undefined') AtletaManager.render();

    showToast('Allenamento salvato nello storico!');
  },

  _clearRestTimer() {
    if (this.restInterval) {
      clearInterval(this.restInterval);
      this.restInterval = null;
    }
  },

  _clearAllTimers() {
    this._clearRestTimer();
    this._stopRestAudio();
    if (this.warmupInterval) {
      clearInterval(this.warmupInterval);
      this.warmupInterval = null;
    }
    if (this.elapsedInterval) {
      clearInterval(this.elapsedInterval);
      this.elapsedInterval = null;
    }
    if (this.stretchInterval) {
      clearInterval(this.stretchInterval);
      this.stretchInterval = null;
    }
  },

  _closeWorkoutOverlay() {
    this._clearAllTimers();
    this.session = null;
    this.summaryEditingKey = null;
    this.warmupStartTime = null;
    this.warmupElapsedSec = 0;
    this.restEndTime = null;
    this.restContext = null;
    this.stretchStartTime = null;
    this.stretchElapsedSec = 0;
    localStorage.removeItem(ACTIVE_SESSION_KEY);

    const overlay = document.getElementById('workout-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
    }
  }
};