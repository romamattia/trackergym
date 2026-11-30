/* =========================================================
   TRACKERGYM - GESTIONE SCHEDE, GIORNI, TAG, ESERCIZI
   E SUPPORTO SUPERSET
   ========================================================= */

/* --- HELPER MODALI GLOBALI --- */
function openModal(html, options = {}) {
  const container = document.getElementById('modal-container');
  if (!container) return;

  const fullClass = options.fullHeight ? 'full-height' : '';
  container.innerHTML = `
    <div class="modal-sheet ${fullClass}" role="dialog" aria-modal="true">
      <div class="sheet-handle"></div>
      ${html}
    </div>
  `;
  container.classList.remove('hidden');

  container.onclick = (e) => {
    if (e.target === container && options.closeOnBackdrop !== false) {
      closeModal();
    }
  };
}

function closeModal() {
  const container = document.getElementById('modal-container');
  if (!container) return;
  container.classList.add('hidden');
  container.innerHTML = '';
}

/* --- GESTORE SCHEDE --- */
const SchedeManager = {
  homeCategoryFilter: 'Tutte',

  /* Quanti esercizi extra richiede una tecnica (SuperSet = 1 extra) */
  getRequiredSubCount(tecnica) {
    if (tecnica === 'SuperSet') return 1;
    if (tecnica === 'TriSet') return 2;
    return 0;
  },

  /* 1. AGGIORNA LA HOME (fiammella + filtro categoria + lista schede) */
  renderHome() {
    const streakEl = document.getElementById('streak-count');
    if (streakEl) {
      streakEl.textContent = DB.getWeeklyCount();
    }

    const filterEl = document.getElementById('home-category-filter');
    const listEl = document.getElementById('schede-list');
    if (!listEl) return;

    const schede = DB.state.schede;

    if (!schede || schede.length === 0) {
      if (filterEl) filterEl.innerHTML = '';
      listEl.innerHTML = `
        <div class="card" style="text-align:center; padding: 24px 16px;">
          <p style="color: var(--text-secondary); font-size: 14px; line-height: 1.5;">
            Non hai ancora creato nessuna scheda.<br>
            Tocca <strong>+ Nuova scheda</strong> qui sotto per iniziare.
          </p>
        </div>
      `;
      return;
    }

    if (filterEl) {
      const filters = [
        { id: 'Tutte', label: 'Tutte', color: null },
        ...DB.CATEGORIES.map(c => ({ id: c.id, label: c.label, color: c.color, softBg: c.softBg, border: c.border, textColor: c.textColor }))
      ];

      filterEl.innerHTML = filters.map(f => {
        const isActive = this.homeCategoryFilter === f.id;
        const activeStyle = isActive && f.color
          ? `background:${f.softBg}; border-color:${f.border}; color:${f.textColor};`
          : '';
        return `
          <button type="button" class="category-chip ${isActive ? 'active' : ''}" data-home-cat="${escapeHTML(f.id)}" style="${activeStyle}">
            ${f.color ? `<span class="category-badge-dot" style="background:${f.color};"></span>` : ''}
            <span>${escapeHTML(f.label)}</span>
          </button>
        `;
      }).join('');

      filterEl.querySelectorAll('[data-home-cat]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.homeCategoryFilter = btn.dataset.homeCat;
          this.renderHome();
        });
      });
    }

    const sorted = [...schede]
      .filter(s => this.homeCategoryFilter === 'Tutte' || DB.normalizeCategory(s.categoria) === this.homeCategoryFilter)
      .sort((a, b) => new Date(b.dataInizio || 0) - new Date(a.dataInizio || 0));

    if (sorted.length === 0) {
      listEl.innerHTML = `
        <div class="card" style="text-align:center; padding: 22px 16px;">
          <p style="color: var(--text-secondary); font-size: 14px; line-height: 1.5;">
            Nessuna scheda nella categoria <strong>${escapeHTML(this.homeCategoryFilter)}</strong>.<br>
            Tocca <strong>+ Nuova scheda</strong> qui sotto per crearne una.
          </p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = sorted.map(scheda => {
      const nGiorni = (scheda.giorni || []).length;
      const labelGiorni = nGiorni === 1 ? '1 allenamento' : `${nGiorni} allenamenti`;
      const dataStr = scheda.dataInizio ? `Inizio: ${formatDateIT(scheda.dataInizio)}` : '';

      return `
        <div class="scheda-card" data-open-scheda="${scheda.id}">
          <div class="scheda-card-info">
            <div class="scheda-card-top">
              <div class="scheda-card-title">${escapeHTML(scheda.nome)}</div>
              ${DB.renderCategoryBadge(scheda.categoria)}
            </div>
            <div class="scheda-card-meta">
              ${labelGiorni}${dataStr ? ` • ${dataStr}` : ''}
            </div>
          </div>
          <div class="scheda-card-chevron">›</div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-open-scheda]').forEach(card => {
      card.addEventListener('click', () => {
        this.openSchedaDetail(card.dataset.openScheda);
      });
    });
  },

  /* 2. CREA O MODIFICA SCHEDA (Nome + Categoria + Data di inizio) */
  openSchedaForm(schedaId = null) {
    const existing = schedaId
      ? DB.state.schede.find(s => s.id === schedaId)
      : null;

    const titolo = existing ? 'Modifica scheda' : 'Nuova scheda';
    const nomeVal = existing ? existing.nome : '';
    const dataVal = existing ? (existing.dataInizio || getTodayYMD()) : getTodayYMD();
    let selectedCat = existing
      ? DB.normalizeCategory(existing.categoria)
      : (this.homeCategoryFilter !== 'Tutte' ? this.homeCategoryFilter : DB.DEFAULT_CATEGORY);

    const catOptionsHTML = DB.CATEGORIES.map(c => {
      const isSel = c.id === selectedCat;
      return `
        <button type="button"
          class="category-option ${isSel ? 'selected' : ''}"
          data-scheda-cat="${escapeHTML(c.id)}"
          style="${isSel ? `background:${c.softBg}; border-color:${c.border};` : ''}">
          <span class="tag-dot" style="background:${c.color};"></span>
          <span>${escapeHTML(c.label)}</span>
        </button>
      `;
    }).join('');

    openModal(`
      <div class="modal-header">
        <span class="modal-title">${titolo}</span>
        <button class="icon-circle-btn" id="m-close" aria-label="Chiudi">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label" for="scheda-nome">Nome della scheda</label>
          <input id="scheda-nome" class="form-input" type="text"
            placeholder="Es. Scheda Novembre, Preparazione Padel..."
            value="${escapeHTML(nomeVal)}" autocomplete="off">
        </div>
        <div class="form-group">
          <label class="form-label">Categoria</label>
          <div class="category-selector" id="scheda-category-selector">
            ${catOptionsHTML}
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="scheda-data">Data di inizio</label>
          <input id="scheda-data" class="form-input" type="date" value="${escapeHTML(dataVal)}">
        </div>
        ${existing ? `
          <button id="m-delete-scheda" class="btn-danger" style="margin-top: 8px;">
            Elimina questa scheda
          </button>
        ` : ''}
      </div>
      <div class="modal-footer">
        <button id="m-cancel" class="btn-secondary">Annulla</button>
        <button id="m-save" class="btn-primary">${existing ? 'Salva modifiche' : 'Crea e aggiungi giorni'}</button>
      </div>
    `);

    const inputNome = document.getElementById('scheda-nome');
    setTimeout(() => inputNome && inputNome.focus(), 120);

    document.querySelectorAll('#scheda-category-selector [data-scheda-cat]').forEach(btn => {
      btn.onclick = () => {
        selectedCat = btn.dataset.schedaCat;
        document.querySelectorAll('#scheda-category-selector [data-scheda-cat]').forEach(b => {
          const info = DB.getCategoryInfo(b.dataset.schedaCat);
          const isSel = b.dataset.schedaCat === selectedCat;
          b.classList.toggle('selected', isSel);
          b.style.background = isSel ? info.softBg : '';
          b.style.borderColor = isSel ? info.border : '';
        });
      };
    });

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = () => {
      if (existing) this.openSchedaDetail(existing.id);
      else closeModal();
    };

    if (existing) {
      document.getElementById('m-delete-scheda').onclick = () => {
        if (confirm(`Vuoi eliminare definitivamente la scheda "${existing.nome}"?`)) {
          DB.state.schede = DB.state.schede.filter(s => s.id !== existing.id);
          DB.save();
          this.renderHome();
          closeModal();
          showToast('Scheda eliminata');
        }
      };
    }

    document.getElementById('m-save').onclick = () => {
      const nome = document.getElementById('scheda-nome').value.trim();
      const dataInizio = document.getElementById('scheda-data').value || getTodayYMD();

      if (!nome) {
        showToast('Inserisci un nome per la scheda');
        inputNome.focus();
        return;
      }

      if (existing) {
        existing.nome = nome;
        existing.categoria = selectedCat;
        existing.dataInizio = dataInizio;
        DB.save();
        this.renderHome();
        showToast('Scheda aggiornata');
        this.openSchedaDetail(existing.id);
      } else {
        const nuova = {
          id: DB.uid('sch'),
          nome,
          categoria: selectedCat,
          dataInizio,
          giorni: []
        };
        DB.state.schede.push(nuova);
        DB.save();
        this.renderHome();
        showToast('Scheda creata!');
        this.openSchedaDetail(nuova.id);
      }
    };
  },

  /* 3. DETTAGLIO SCHEDA (Elenco giorni con tag e pulsante Play) */
  openSchedaDetail(schedaId) {
    const scheda = DB.state.schede.find(s => s.id === schedaId);
    if (!scheda) return closeModal();

    const giorniHTML = (scheda.giorni && scheda.giorni.length > 0)
      ? scheda.giorni.map(day => this._renderDayCardHTML(day, true)).join('')
      : `
        <div class="card" style="text-align:center; padding: 26px 16px;">
          <p style="color: var(--text-secondary); font-size: 14px; line-height: 1.5;">
            Nessun giorno ancora in questa scheda.<br>
            Aggiungi il tuo <strong>Giorno 1</strong> e seleziona i gruppi muscolari!
          </p>
        </div>
      `;

    openModal(`
      <div class="modal-header">
        <div style="min-width: 0;">
          <div class="modal-title" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${escapeHTML(scheda.nome)}
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size: 12px; color: var(--text-secondary); margin-top: 4px;">
            ${DB.renderCategoryBadge(scheda.categoria)}
            <span>Inizio: ${formatDateIT(scheda.dataInizio)}</span>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-shrink:0;">
          <button class="icon-circle-btn" id="m-edit-scheda" aria-label="Impostazioni scheda">⚙</button>
          <button class="icon-circle-btn" id="m-close" aria-label="Chiudi">✕</button>
        </div>
      </div>
      <div class="modal-body">
        ${giorniHTML}
        <button id="m-add-day" class="btn-dashed-card">
          <span class="plus-circle">+</span>
          <span>Aggiungi giorno di allenamento</span>
        </button>
      </div>
    `, { fullHeight: true });

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-edit-scheda').onclick = () => this.openSchedaForm(scheda.id);
    document.getElementById('m-add-day').onclick = () => this.openDaySettings(scheda.id, null);

    this._bindDayCardActions(scheda.id);
  },

  /* 4. IMPOSTAZIONI GIORNO CON TAG COLORATI */
  openDaySettings(schedaId, dayId = null) {
    const scheda = DB.state.schede.find(s => s.id === schedaId);
    if (!scheda) return;

    const existing = dayId
      ? scheda.giorni.find(d => d.id === dayId)
      : null;

    const defaultName = existing
      ? existing.nome
      : `Giorno ${scheda.giorni.length + 1}`;

    const selectedTags = new Set(existing ? (existing.tags || []) : []);

    const renderSelectedSummary = () => {
      const el = document.getElementById('selected-tags-summary');
      if (!el) return;
      el.textContent = selectedTags.size > 0
        ? Array.from(selectedTags).join(', ')
        : 'Nessun tag selezionato';
    };

    const tagsHTML = DB.TAGS.map(t => `
      <button type="button" class="tag-pill ${selectedTags.has(t.id) ? 'selected' : ''}" data-tag="${escapeHTML(t.id)}">
        <span class="tag-dot" style="background:${t.color};"></span>
        <span>${escapeHTML(t.id)}</span>
      </button>
    `).join('');

    openModal(`
      <div class="modal-header">
        <button class="icon-circle-btn" id="m-back" aria-label="Indietro">‹</button>
        <span class="modal-title">Impostazioni allenamento</span>
        <div style="width:42px;"></div>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label" for="day-nome">Nome allenamento</label>
          <input id="day-nome" class="form-input" type="text"
            value="${escapeHTML(defaultName)}" placeholder="Es. Giorno 1, Push, Gambe...">
        </div>

        <div class="form-group">
          <label class="form-label">Tag (gruppi muscolari allenati)</label>
          <div id="selected-tags-summary" style="font-size: 14px; color: var(--text-secondary); margin-bottom: 6px;">
            ${selectedTags.size > 0 ? Array.from(selectedTags).join(', ') : 'Nessun tag selezionato'}
          </div>
          <div class="tags-grid" id="tags-grid">
            ${tagsHTML}
          </div>
        </div>

        ${existing ? `
          <button id="m-delete-day" class="btn-danger" style="margin-top: 8px;">
            Elimina questo giorno
          </button>
        ` : ''}
      </div>
      <div class="modal-footer">
        <button id="m-save-day" class="btn-primary">
          ${existing ? 'Salva impostazioni' : 'Crea giorno e aggiungi esercizi'}
        </button>
      </div>
    `, { fullHeight: true });

    document.getElementById('m-back').onclick = () => {
      if (existing) this.openDayEditor(scheda.id, existing.id);
      else this.openSchedaDetail(scheda.id);
    };

    document.querySelectorAll('#tags-grid .tag-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.tag;
        if (selectedTags.has(tag)) {
          selectedTags.delete(tag);
          btn.classList.remove('selected');
        } else {
          selectedTags.add(tag);
          btn.classList.add('selected');
        }
        renderSelectedSummary();
      });
    });

    if (existing) {
      document.getElementById('m-delete-day').onclick = () => {
        if (confirm(`Vuoi eliminare "${existing.nome}" da questa scheda?`)) {
          scheda.giorni = scheda.giorni.filter(d => d.id !== existing.id);
          DB.save();
          this.renderHome();
          showToast('Giorno eliminato');
          this.openSchedaDetail(scheda.id);
        }
      };
    }

    document.getElementById('m-save-day').onclick = () => {
      const nome = document.getElementById('day-nome').value.trim();
      if (!nome) {
        showToast('Inserisci un nome per il giorno');
        return;
      }

      const tagsArr = Array.from(selectedTags);

      if (existing) {
        existing.nome = nome;
        existing.tags = tagsArr;
        DB.save();
        this.renderHome();
        showToast('Impostazioni salvate');
        this.openDayEditor(scheda.id, existing.id);
      } else {
        const nuovoGiorno = {
          id: DB.uid('day'),
          nome,
          tags: tagsArr,
          esercizi: []
        };
        scheda.giorni.push(nuovoGiorno);
        DB.save();
        this.renderHome();
        showToast('Giorno creato!');
        this.openDayEditor(scheda.id, nuovoGiorno.id);
      }
    };
  },

  /* 5. EDITOR ESERCIZI DEL GIORNO */
  openDayEditor(schedaId, dayId) {
    const scheda = DB.state.schede.find(s => s.id === schedaId);
    if (!scheda) return closeModal();
    const day = scheda.giorni.find(d => d.id === dayId);
    if (!day) return this.openSchedaDetail(schedaId);

    const tagsRow = (day.tags || []).map(tag => `
      <span class="tag-mini">
        <span class="tag-dot" style="background:${DB.getTagColor(tag)};"></span>
        ${escapeHTML(tag)}
      </span>
    `).join('');

    const letters = ['A', 'B', 'C', 'D'];

    const eserciziHTML = (day.esercizi && day.esercizi.length > 0)
      ? day.esercizi.map((ex, idx) => {
          const subs = Array.isArray(ex.subExercises) ? ex.subExercises : [];
          const isCompound = subs.length > 0;

          const bodyContent = isCompound
            ? `
              <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
                <span style="font-size:14px; font-weight:800; color:var(--text-secondary);">${idx + 1}.</span>
                <span class="technique-badge">${escapeHTML(ex.tecnica)}</span>
                <span style="font-size:12px; color:var(--text-secondary);">
                  <strong>${ex.serie} serie</strong> • Rec. ${formatSeconds(ex.recupero)}
                </span>
              </div>
              <div style="display:flex; flex-direction:column; gap:5px; padding-left:4px; border-left:2px solid var(--accent-bright);">
                <div style="font-size:14px; padding-left:8px;">
                  <strong style="color:var(--accent-bright);">${letters[0]})</strong>
                  <strong>${escapeHTML(ex.nome)}</strong>
                  <span style="color:var(--text-secondary);"> • ${escapeHTML(ex.ripetizioni)} rep</span>
                </div>
                ${subs.map((sub, sIdx) => `
                  <div style="font-size:14px; padding-left:8px;">
                    <strong style="color:var(--accent-bright);">${letters[sIdx + 1] || (sIdx + 2)})</strong>
                    <strong>${escapeHTML(sub.nome)}</strong>
                    <span style="color:var(--text-secondary);"> • ${escapeHTML(sub.ripetizioni || '10')} rep</span>
                  </div>
                `).join('')}
              </div>
            `
            : `
              <div style="font-size:16px; font-weight:700; margin-bottom:4px;">
                ${idx + 1}. ${escapeHTML(ex.nome)}
              </div>
              <div style="font-size:13px; color:var(--text-secondary); display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
                <span><strong>${ex.serie}</strong> × <strong>${escapeHTML(ex.ripetizioni)}</strong></span>
                <span>• Rec. ${formatSeconds(ex.recupero)}</span>
                <span class="technique-badge">${escapeHTML(ex.tecnica || 'Serie Classica')}</span>
              </div>
            `;

          return `
            <div class="card" style="padding: 14px 16px;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                <div style="min-width:0; flex:1;">
                  ${bodyContent}
                  ${ex.note ? `
                    <div style="font-size:12px; color:var(--text-secondary); margin-top:6px; font-style:italic;">
                      Note: ${escapeHTML(ex.note)}
                    </div>
                  ` : ''}
                </div>
                <div style="display:flex; gap:6px; flex-shrink:0;">
                  ${idx > 0 ? `<button class="icon-circle-btn" style="width:34px;height:34px;font-size:13px;" data-move-up="${ex.id}" title="Sposta su">↑</button>` : ''}
                  ${idx < day.esercizi.length - 1 ? `<button class="icon-circle-btn" style="width:34px;height:34px;font-size:13px;" data-move-down="${ex.id}" title="Sposta giù">↓</button>` : ''}
                  <button class="icon-circle-btn" style="width:34px;height:34px;font-size:13px;" data-edit-ex="${ex.id}" title="Modifica">✎</button>
                  <button class="icon-circle-btn" style="width:34px;height:34px;font-size:13px;color:var(--danger);" data-del-ex="${ex.id}" title="Rimuovi">✕</button>
                </div>
              </div>
            </div>
          `;
        }).join('')
      : `
        <div class="card" style="text-align:center; padding: 26px 16px;">
          <p style="color: var(--text-secondary); font-size: 14px;">
            Nessun esercizio inserito.<br>
            Tocca <strong>+ Aggiungi esercizio</strong> per cercarlo nella libreria o crearne uno nuovo.
          </p>
        </div>
      `;

    openModal(`
      <div class="modal-header">
        <button class="icon-circle-btn" id="m-back" aria-label="Indietro">‹</button>
        <div style="text-align:center; min-width:0; padding:0 8px;">
          <div class="modal-title" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${escapeHTML(day.nome)}
          </div>
          <div style="font-size:12px; color:var(--text-secondary);">${escapeHTML(scheda.nome)}</div>
        </div>
        <button class="icon-circle-btn" id="m-day-settings" aria-label="Impostazioni giorno">⚙</button>
      </div>
      <div class="modal-body">
        ${tagsRow ? `<div class="day-tags-row">${tagsRow}</div>` : ''}
        ${eserciziHTML}
        <button id="m-add-ex" class="btn-dashed-card">
          <span class="plus-circle">+</span>
          <span>Aggiungi esercizio</span>
        </button>
      </div>
      <div class="modal-footer">
        <button id="m-start-this-day" class="btn-primary">
          ▶ Avvia ${escapeHTML(day.nome)}
        </button>
      </div>
    `, { fullHeight: true });

    document.getElementById('m-back').onclick = () => this.openSchedaDetail(scheda.id);
    document.getElementById('m-day-settings').onclick = () => this.openDaySettings(scheda.id, day.id);
    document.getElementById('m-add-ex').onclick = () => this.openExercisePicker(scheda.id, day.id, null);
    document.getElementById('m-start-this-day').onclick = () => this.triggerWorkout(scheda.id, day.id);

    document.querySelectorAll('[data-edit-ex]').forEach(btn => {
      btn.onclick = () => {
        const item = day.esercizi.find(e => e.id === btn.dataset.editEx);
        if (item) {
          const copy = JSON.parse(JSON.stringify(item));
          copy.subExercises = Array.isArray(copy.subExercises) ? copy.subExercises : [];
          this.openExerciseConfig(scheda.id, day.id, copy, true);
        }
      };
    });

    document.querySelectorAll('[data-del-ex]').forEach(btn => {
      btn.onclick = () => {
        day.esercizi = day.esercizi.filter(e => e.id !== btn.dataset.delEx);
        DB.save();
        this.openDayEditor(scheda.id, day.id);
      };
    });

    document.querySelectorAll('[data-move-up]').forEach(btn => {
      btn.onclick = () => {
        const i = day.esercizi.findIndex(e => e.id === btn.dataset.moveUp);
        if (i > 0) {
          [day.esercizi[i - 1], day.esercizi[i]] = [day.esercizi[i], day.esercizi[i - 1]];
          DB.save();
          this.openDayEditor(scheda.id, day.id);
        }
      };
    });

    document.querySelectorAll('[data-move-down]').forEach(btn => {
      btn.onclick = () => {
        const i = day.esercizi.findIndex(e => e.id === btn.dataset.moveDown);
        if (i >= 0 && i < day.esercizi.length - 1) {
          [day.esercizi[i + 1], day.esercizi[i]] = [day.esercizi[i], day.esercizi[i + 1]];
          DB.save();
          this.openDayEditor(scheda.id, day.id);
        }
      };
    });
  },

  /* 6. LIBRERIA ESERCIZI CON RICERCA, FILTRI E AGGIUNTA MANUALE
        (usata sia per l'esercizio principale sia per gli esercizi della SuperSet) */
  openExercisePicker(schedaId, dayId, subPicker = null) {
    let currentFilter = 'Tutti';
    let currentSearch = '';

    const modalTitle = subPicker
      ? (subPicker.title || 'Scegli esercizio abbinato')
      : 'Scegli esercizio';

    const chipsHTML = ['Tutti', ...DB.MUSCLE_GROUPS].map(g => `
      <button type="button" class="filter-chip ${g === 'Tutti' ? 'active' : ''}" data-group="${escapeHTML(g)}">
        ${escapeHTML(g)}
      </button>
    `).join('');

    openModal(`
      <div class="modal-header">
        <button class="icon-circle-btn" id="m-back" aria-label="Indietro">‹</button>
        <span class="modal-title">${escapeHTML(modalTitle)}</span>
        <button class="btn-link-accent" id="m-new-custom">+ Crea</button>
      </div>
      <div class="modal-body">
        <div class="search-bar">
          <span style="color:var(--text-secondary);">🔍</span>
          <input id="ex-search-input" type="search" placeholder="Cerca esercizio (es. Panca, Squat...)" autocomplete="off">
        </div>

        <div class="filter-chips" id="ex-filter-chips">
          ${chipsHTML}
        </div>

        <div id="ex-picker-list" style="display:flex; flex-direction:column; gap:8px;"></div>
      </div>
    `, { fullHeight: true });

    const handlePick = (picked) => {
      if (subPicker) {
        const draft = subPicker.draft;
        draft.subExercises = Array.isArray(draft.subExercises) ? draft.subExercises : [];
        const prevSlot = draft.subExercises[subPicker.subIndex];
        draft.subExercises[subPicker.subIndex] = {
          exerciseId: picked.id,
          nome: picked.nome,
          gruppo: picked.gruppo,
          ripetizioni: (prevSlot && prevSlot.ripetizioni) ? prevSlot.ripetizioni : '10-12'
        };
        this.openExerciseConfig(schedaId, dayId, draft, subPicker.isEditing);
      } else {
        this.openExerciseConfig(schedaId, dayId, {
          exerciseId: picked.id,
          nome: picked.nome,
          gruppo: picked.gruppo,
          serie: 4,
          ripetizioni: '8-10',
          recupero: 90,
          tecnica: 'Serie Classica',
          note: '',
          subExercises: []
        }, false);
      }
    };

    const renderList = () => {
      const container = document.getElementById('ex-picker-list');
      if (!container) return;

      const all = DB.getAllExercises();
      const q = currentSearch.trim().toLowerCase();

      const filtered = all.filter(ex => {
        const matchGroup = currentFilter === 'Tutti' || ex.gruppo === currentFilter;
        const matchSearch = !q ||
          ex.nome.toLowerCase().includes(q) ||
          ex.gruppo.toLowerCase().includes(q);
        return matchGroup && matchSearch;
      });

      if (filtered.length === 0) {
        container.innerHTML = `
          <div class="card" style="text-align:center; padding:22px 16px;">
            <p style="color:var(--text-secondary); font-size:14px; margin-bottom:14px;">
              Nessun esercizio trovato per "<strong>${escapeHTML(currentSearch)}</strong>".
            </p>
            <button id="btn-create-from-search" class="btn-primary btn-sm">
              + Crea "${escapeHTML(currentSearch || 'Nuovo esercizio')}"
            </button>
          </div>
        `;
        const quickBtn = document.getElementById('btn-create-from-search');
        if (quickBtn) {
          quickBtn.onclick = () => this.openCreateCustomExercise(schedaId, dayId, currentSearch, subPicker);
        }
        return;
      }

      container.innerHTML = filtered.map(ex => `
        <button type="button" class="exercise-picker-row" data-pick-ex="${ex.id}">
          <div style="text-align:left;">
            <div style="font-size:15px; font-weight:700;">${escapeHTML(ex.nome)}</div>
            <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">
              ${escapeHTML(ex.gruppo)}${ex.custom ? ' • Personalizzato' : ''}
            </div>
          </div>
          <span style="color:var(--accent-bright); font-size:20px; font-weight:700;">+</span>
        </button>
      `).join('');

      container.querySelectorAll('[data-pick-ex]').forEach(row => {
        row.onclick = () => {
          const picked = all.find(e => e.id === row.dataset.pickEx);
          if (picked) handlePick(picked);
        };
      });
    };

    document.getElementById('m-back').onclick = () => {
      if (subPicker) {
        this.openExerciseConfig(schedaId, dayId, subPicker.draft, subPicker.isEditing);
      } else {
        this.openDayEditor(schedaId, dayId);
      }
    };

    document.getElementById('m-new-custom').onclick = () =>
      this.openCreateCustomExercise(schedaId, dayId, currentSearch, subPicker);

    document.getElementById('ex-search-input').addEventListener('input', (e) => {
      currentSearch = e.target.value;
      renderList();
    });

    document.querySelectorAll('#ex-filter-chips .filter-chip').forEach(chip => {
      chip.onclick = () => {
        document.querySelectorAll('#ex-filter-chips .filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        currentFilter = chip.dataset.group;
        renderList();
      };
    });

    renderList();
  },

  /* 7. CREA UN ESERCIZIO PERSONALIZZATO NELLA LIBRERIA */
  openCreateCustomExercise(schedaId, dayId, prefillName = '', subPicker = null) {
    const groupOptions = DB.MUSCLE_GROUPS.map(g =>
      `<option value="${escapeHTML(g)}">${escapeHTML(g)}</option>`
    ).join('');

    openModal(`
      <div class="modal-header">
        <button class="icon-circle-btn" id="m-back" aria-label="Indietro">‹</button>
        <span class="modal-title">Nuovo esercizio</span>
        <div style="width:42px;"></div>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label" for="custom-ex-name">Nome esercizio o variante</label>
          <input id="custom-ex-name" class="form-input" type="text"
            placeholder="Es. Panca inclinata 30° con fermo"
            value="${escapeHTML(prefillName)}" autocomplete="off">
        </div>
        <div class="form-group">
          <label class="form-label" for="custom-ex-group">Gruppo muscolare principale</label>
          <select id="custom-ex-group" class="form-select">
            ${groupOptions}
          </select>
        </div>
        <p style="font-size:12px; color:var(--text-secondary);">
          L'esercizio verrà salvato in modo permanente nella tua libreria e potrai riutilizzarlo in tutte le schede future.
        </p>
      </div>
      <div class="modal-footer">
        <button id="m-save-custom" class="btn-primary">Salva e seleziona</button>
      </div>
    `);

    const nameInput = document.getElementById('custom-ex-name');
    setTimeout(() => nameInput && nameInput.focus(), 100);

    document.getElementById('m-back').onclick = () =>
      this.openExercisePicker(schedaId, dayId, subPicker);

    document.getElementById('m-save-custom').onclick = () => {
      const nome = nameInput.value.trim();
      const gruppo = document.getElementById('custom-ex-group').value;
      if (!nome) {
        showToast('Inserisci il nome dell\'esercizio');
        return;
      }
      const created = DB.addCustomExercise(nome, gruppo);
      showToast('Esercizio aggiunto alla libreria!');

      if (subPicker) {
        const draft = subPicker.draft;
        draft.subExercises = Array.isArray(draft.subExercises) ? draft.subExercises : [];
        const prevSlot = draft.subExercises[subPicker.subIndex];
        draft.subExercises[subPicker.subIndex] = {
          exerciseId: created.id,
          nome: created.nome,
          gruppo: created.gruppo,
          ripetizioni: (prevSlot && prevSlot.ripetizioni) ? prevSlot.ripetizioni : '10-12'
        };
        this.openExerciseConfig(schedaId, dayId, draft, subPicker.isEditing);
      } else {
        this.openExerciseConfig(schedaId, dayId, {
          exerciseId: created.id,
          nome: created.nome,
          gruppo: created.gruppo,
          serie: 4,
          ripetizioni: '8-10',
          recupero: 90,
          tecnica: 'Serie Classica',
          note: '',
          subExercises: []
        }, false);
      }
    };
  },

  /* 8. CONFIGURA SERIE, RIPETIZIONI, RECUPERO, TECNICA, SUPERSET E NOTE */
  openExerciseConfig(schedaId, dayId, draft, isEditing = false) {
    const scheda = DB.state.schede.find(s => s.id === schedaId);
    const day = scheda && scheda.giorni.find(d => d.id === dayId);
    if (!day) return;

    draft.subExercises = Array.isArray(draft.subExercises) ? draft.subExercises : [];

    const techOptions = DB.TECHNIQUES.map(t =>
      `<option value="${escapeHTML(t)}" ${t === draft.tecnica ? 'selected' : ''}>${escapeHTML(t)}</option>`
    ).join('');

    openModal(`
      <div class="modal-header">
        <button class="icon-circle-btn" id="m-back" aria-label="Indietro">‹</button>
        <div style="text-align:center; min-width:0; padding:0 6px;">
          <div class="modal-title" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${escapeHTML(draft.nome)}
          </div>
          <div style="font-size:12px; color:var(--text-secondary);">${escapeHTML(draft.gruppo)}</div>
        </div>
        <div style="width:42px;"></div>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label" for="cfg-tecnica">Tecnica d'intensità</label>
          <select id="cfg-tecnica" class="form-select">
            ${techOptions}
          </select>
        </div>

        <div class="input-row">
          <div class="form-group">
            <label class="form-label" id="lbl-cfg-serie" for="cfg-serie">Numero Serie</label>
            <input id="cfg-serie" class="form-input" type="number" min="1" max="20" value="${draft.serie || 4}">
          </div>
          <div class="form-group">
            <label class="form-label" id="lbl-cfg-reps" for="cfg-reps">Ripetizioni target</label>
            <input id="cfg-reps" class="form-input" type="text" placeholder="Es. 8-10 o 12" value="${escapeHTML(draft.ripetizioni || '10')}">
          </div>
        </div>

        <!-- Sezione dinamica per esercizi abbinati (SuperSet) -->
        <div id="cfg-compound-section" class="hidden" style="display:flex; flex-direction:column; gap:10px;"></div>

        <div class="form-group">
          <label class="form-label" id="lbl-cfg-recupero" for="cfg-recupero">Tempo di recupero (secondi)</label>
          <input id="cfg-recupero" class="form-input" type="number" min="10" max="600" step="5" value="${draft.recupero || 90}">
          <div style="display:flex; gap:8px; margin-top:4px;">
            ${[60, 90, 120, 180].map(sec => `
              <button type="button" class="filter-chip" data-preset-rest="${sec}" style="flex:1; text-align:center;">
                ${formatSeconds(sec)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="cfg-note">Note tecniche (facoltative)</label>
          <textarea id="cfg-note" class="form-textarea" placeholder="Es. Sedile buco 4, fermo 2s al petto, presa larga...">${escapeHTML(draft.note || '')}</textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button id="m-save-ex" class="btn-primary">
          ${isEditing ? 'Salva modifiche' : 'Aggiungi al giorno'}
        </button>
      </div>
    `, { fullHeight: true });

    const syncDraftFromInputs = () => {
      draft.tecnica = document.getElementById('cfg-tecnica').value;
      draft.serie = Math.max(1, parseInt(document.getElementById('cfg-serie').value, 10) || 3);
      draft.ripetizioni = document.getElementById('cfg-reps').value.trim() || '10';
      draft.recupero = Math.max(10, parseInt(document.getElementById('cfg-recupero').value, 10) || 90);
      draft.note = document.getElementById('cfg-note').value.trim();

      document.querySelectorAll('[data-sub-reps]').forEach(inp => {
        const sIdx = parseInt(inp.dataset.subReps, 10);
        if (draft.subExercises[sIdx]) {
          draft.subExercises[sIdx].ripetizioni = inp.value.trim() || '10';
        }
      });
    };

    const renderCompoundSection = () => {
      const tecnica = document.getElementById('cfg-tecnica').value;
      const reqCount = this.getRequiredSubCount(tecnica);
      const secEl = document.getElementById('cfg-compound-section');
      const lblReps = document.getElementById('lbl-cfg-reps');
      const lblRec = document.getElementById('lbl-cfg-recupero');

      if (reqCount === 0) {
        secEl.classList.add('hidden');
        secEl.innerHTML = '';
        lblReps.textContent = 'Ripetizioni target';
        lblRec.textContent = 'Tempo di recupero (secondi)';
        return;
      }

      lblReps.textContent = `Ripetizioni Esercizio 1`;
      lblRec.textContent = `Recupero a fine ${tecnica} (secondi)`;
      secEl.classList.remove('hidden');

      let html = `
        <div class="card" style="padding:14px; border-color: rgba(229, 37, 33, 0.35); display:flex; flex-direction:column; gap:12px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:13px; font-weight:800; color:var(--accent-bright); text-transform:uppercase; letter-spacing:0.5px;">
              Abbinamento ${escapeHTML(tecnica)}
            </span>
            <span style="font-size:12px; color:var(--text-secondary);">Esercizio 1: ${escapeHTML(draft.nome)}</span>
          </div>
      `;

      for (let i = 0; i < reqCount; i++) {
        const exNum = i + 2;
        const slot = draft.subExercises[i];

        if (slot && slot.exerciseId) {
          html += `
            <div style="background:var(--bg-card-elevated); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:12px; display:flex; flex-direction:column; gap:10px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <div style="min-width:0;">
                  <div style="font-size:11px; color:var(--accent-bright); font-weight:800; text-transform:uppercase;">Esercizio ${exNum}</div>
                  <div style="font-size:15px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(slot.nome)}</div>
                  <div style="font-size:12px; color:var(--text-secondary);">${escapeHTML(slot.gruppo)}</div>
                </div>
                <button type="button" class="btn-secondary btn-sm" style="flex:0 0 auto;" data-pick-sub="${i}">Cambia</button>
              </div>
              <div class="form-group">
                <label class="form-label">Ripetizioni target (Esercizio ${exNum})</label>
                <input class="form-input" style="padding:10px 12px;" type="text"
                  placeholder="Es. 10-12"
                  value="${escapeHTML(slot.ripetizioni || '10-12')}"
                  data-sub-reps="${i}">
              </div>
            </div>
          `;
        } else {
          html += `
            <button type="button" class="btn-dashed-card" style="padding:14px;" data-pick-sub="${i}">
              <span class="plus-circle">+</span>
              <span>Scegli Esercizio ${exNum} (${escapeHTML(tecnica)})</span>
            </button>
          `;
        }
      }

      html += `</div>`;
      secEl.innerHTML = html;

      secEl.querySelectorAll('[data-pick-sub]').forEach(btn => {
        btn.onclick = () => {
          syncDraftFromInputs();
          const subIdx = parseInt(btn.dataset.pickSub, 10);
          this.openExercisePicker(schedaId, dayId, {
            title: `Esercizio ${subIdx + 2} (${draft.tecnica})`,
            draft: draft,
            isEditing: isEditing,
            subIndex: subIdx
          });
        };
      });

      secEl.querySelectorAll('[data-sub-reps]').forEach(inp => {
        inp.addEventListener('input', (e) => {
          const sIdx = parseInt(inp.dataset.subReps, 10);
          if (draft.subExercises[sIdx]) {
            draft.subExercises[sIdx].ripetizioni = e.target.value;
          }
        });
      });
    };

    renderCompoundSection();

    document.getElementById('cfg-tecnica').addEventListener('change', () => {
      syncDraftFromInputs();
      renderCompoundSection();
    });

    document.getElementById('m-back').onclick = () => {
      if (isEditing) this.openDayEditor(schedaId, dayId);
      else this.openExercisePicker(schedaId, dayId, null);
    };

    document.querySelectorAll('[data-preset-rest]').forEach(btn => {
      btn.onclick = () => {
        document.getElementById('cfg-recupero').value = btn.dataset.presetRest;
      };
    });

    document.getElementById('m-save-ex').onclick = () => {
      syncDraftFromInputs();

      const reqCount = this.getRequiredSubCount(draft.tecnica);
      let finalSubs = [];

      if (reqCount > 0) {
        for (let i = 0; i < reqCount; i++) {
          const s = draft.subExercises[i];
          if (!s || !s.exerciseId) {
            showToast(`Scegli l'Esercizio ${i + 2} per la ${draft.tecnica}`);
            return;
          }
          finalSubs.push({
            exerciseId: s.exerciseId,
            nome: s.nome,
            gruppo: s.gruppo || 'Altro',
            ripetizioni: (s.ripetizioni || '10').trim()
          });
        }
      }

      if (isEditing) {
        const target = day.esercizi.find(e => e.id === draft.id);
        if (target) {
          target.serie = draft.serie;
          target.ripetizioni = draft.ripetizioni;
          target.recupero = draft.recupero;
          target.tecnica = draft.tecnica;
          target.note = draft.note;
          target.subExercises = finalSubs;
        }
      } else {
        day.esercizi.push({
          id: DB.uid('item'),
          exerciseId: draft.exerciseId,
          nome: draft.nome,
          gruppo: draft.gruppo,
          serie: draft.serie,
          ripetizioni: draft.ripetizioni,
          recupero: draft.recupero,
          tecnica: draft.tecnica,
          note: draft.note,
          subExercises: finalSubs
        });
      }

      DB.save();
      showToast(isEditing ? 'Esercizio aggiornato' : 'Esercizio aggiunto!');
      this.openDayEditor(schedaId, dayId);
    };
  },

  /* 9. FLUSSO "AVVIA ALLENAMENTO" DALLA HOME */
  openStartWorkoutSelector() {
    const schede = DB.state.schede;

    if (!schede || schede.length === 0) {
      openModal(`
        <div class="modal-header">
          <span class="modal-title">Avvia allenamento</span>
          <button class="icon-circle-btn" id="m-close">✕</button>
        </div>
        <div class="modal-body" style="text-align:center; padding:28px 18px;">
          <p style="color:var(--text-secondary); margin-bottom:18px; line-height:1.5;">
            Non hai ancora creato nessuna scheda. Creane una adesso per avviare il tuo primo allenamento!
          </p>
          <button id="m-go-create" class="btn-primary">+ Crea la prima scheda</button>
        </div>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('m-go-create').onclick = () => this.openSchedaForm();
      return;
    }

    const sorted = [...schede].sort(
      (a, b) => new Date(b.dataInizio || 0) - new Date(a.dataInizio || 0)
    );

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Scegli la scheda</span>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        ${sorted.map(s => `
          <div class="scheda-card" data-choose-scheda="${s.id}">
            <div class="scheda-card-info">
              <div class="scheda-card-top">
                <div class="scheda-card-title">${escapeHTML(s.nome)}</div>
                ${DB.renderCategoryBadge(s.categoria)}
              </div>
              <div class="scheda-card-meta">
                ${(s.giorni || []).length} giorni • Inizio ${formatDateIT(s.dataInizio)}
              </div>
            </div>
            <div class="scheda-card-chevron">›</div>
          </div>
        `).join('')}
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    document.querySelectorAll('[data-choose-scheda]').forEach(card => {
      card.onclick = () => this.openStartDaySelector(card.dataset.chooseScheda);
    });
  },

  openStartDaySelector(schedaId) {
    const scheda = DB.state.schede.find(s => s.id === schedaId);
    if (!scheda) return closeModal();

    const giorniHTML = (scheda.giorni && scheda.giorni.length > 0)
      ? scheda.giorni.map(day => this._renderDayCardHTML(day, false)).join('')
      : `
        <div class="card" style="text-align:center; padding:22px 16px;">
          <p style="color:var(--text-secondary); margin-bottom:14px;">
            Questa scheda non ha ancora giorni configurati.
          </p>
          <button id="m-go-add-day" class="btn-primary btn-sm">+ Aggiungi Giorno 1</button>
        </div>
      `;

    openModal(`
      <div class="modal-header">
        <button class="icon-circle-btn" id="m-back" aria-label="Indietro">‹</button>
        <div style="text-align:center;">
          <div class="modal-title">${escapeHTML(scheda.nome)}</div>
          <div style="display:flex; align-items:center; justify-content:center; gap:6px; font-size:12px; color:var(--text-secondary); margin-top:3px;">
            ${DB.renderCategoryBadge(scheda.categoria)}
            <span>Premi ▶ per iniziare</span>
          </div>
        </div>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        ${giorniHTML}
      </div>
    `);

    document.getElementById('m-back').onclick = () => this.openStartWorkoutSelector();
    document.getElementById('m-close').onclick = closeModal;

    const addBtn = document.getElementById('m-go-add-day');
    if (addBtn) addBtn.onclick = () => this.openDaySettings(scheda.id, null);

    this._bindDayCardActions(scheda.id, true);
  },

  _bindDayCardActions(schedaId, cardStartsWorkout = false) {
    document.querySelectorAll('[data-open-day]').forEach(card => {
      card.onclick = () => {
        if (cardStartsWorkout) this.triggerWorkout(schedaId, card.dataset.openDay);
        else this.openDayEditor(schedaId, card.dataset.openDay);
      };
    });

    document.querySelectorAll('[data-play-day]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        this.triggerWorkout(schedaId, btn.dataset.playDay);
      };
    });

    document.querySelectorAll('[data-garmin-day]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        this.sendDayToGarmin(schedaId, btn.dataset.garminDay, btn);
      };
    });
  },

  async sendDayToGarmin(schedaId, dayId, btnEl = null) {
    const scheda = DB.state.schede.find(s => s.id === schedaId);
    const day = scheda && (scheda.giorni || []).find(d => d.id === dayId);
    if (!scheda || !day) return;

    if (typeof GarminBridge === 'undefined' || !GarminBridge.isConfigured()) {
      showToast('Configura URL RTDB e pairKey nelle Impostazioni');
      return;
    }

    if (!day.esercizi || day.esercizi.length === 0) {
      showToast('Aggiungi almeno un esercizio prima di inviare al Garmin');
      return;
    }

    if (!navigator.onLine) {
      showToast('Sei offline: impossibile inviare al Garmin');
      return;
    }

    const categoria = DB.normalizeCategory(scheda.categoria);
    const buildExPayload = (item, targetReps, grp, fallbackNote) => {
      const perf = DB.getLastExercisePerformance(item.exerciseId, item.nome, categoria);
      const perfSets = (perf && Array.isArray(perf.sets)) ? perf.sets : [];

      let w = 0;
      for (let i = 0; i < perfSets.length; i++) {
        const val = parseFloat(perfSets[i].peso);
        if (Number.isFinite(val) && val > 0) {
          w = val;
          break;
        }
      }

      const pw = perfSets.length > 0
        ? perfSets.map(st => {
            const val = parseFloat(st.peso);
            return Number.isFinite(val) && val >= 0 ? val : 0;
          })
        : [];

      const lastNote = (perf && typeof perf.note === 'string') ? perf.note.trim() : '';
      const rawNote = lastNote || (typeof fallbackNote === 'string' ? fallbackNote.trim() : '');
      const compactNote = rawNote.replace(/\s+/g, ' ').trim();
      const nt = compactNote.length > 180 ? `${compactNote.slice(0, 177)}...` : compactNote;

      const prevParts = perfSets
        .filter(st => (parseInt(st.reps, 10) || 0) > 0 || (parseFloat(st.peso) || 0) > 0)
        .map(st => {
          const reps = parseInt(st.reps, 10) || 0;
          const peso = parseFloat(st.peso);
          const pesoStr = Number.isFinite(peso) && peso > 0 ? String(peso) : '0';
          return `${reps}x${pesoStr}`;
        });
      const prev = prevParts.length > 0 ? `Ultima: ${prevParts.join(' · ')}` : '';

      return {
        id: item.exerciseId || item.id || '',
        n: item.nome || '',
        g: item.gruppo || 'Altro',
        t: item.tecnica || 'Serie Classica',
        s: item.serie,
        r: String(targetReps || ''),
        w: w,
        pw: pw,
        nt: nt,
        prev: prev,
        rec: item.recupero,
        grp: grp
      };
    };

    let groupCounter = 0;
    const flatEx = [];

    day.esercizi.forEach(ex => {
      const subs = Array.isArray(ex.subExercises) ? ex.subExercises : [];
      const grp = subs.length > 0 ? ++groupCounter : 0;
      const serie = Math.max(1, parseInt(ex.serie, 10) || 1);
      const rec = Math.max(0, parseInt(ex.recupero, 10) || 0);
      const tecnica = ex.tecnica || 'Serie Classica';
      const baseNote = typeof ex.note === 'string' ? ex.note : '';

      flatEx.push(buildExPayload({
        ...ex,
        tecnica,
        serie,
        recupero: rec
      }, ex.ripetizioni, grp, baseNote));

      subs.forEach(sub => {
        flatEx.push(buildExPayload({
          ...sub,
          tecnica,
          serie,
          recupero: rec
        }, sub.ripetizioni, grp, sub.note || baseNote));
      });
    });

    const payload = {
      v: 1,
      id: `${day.id}_${Math.floor(Date.now() / 1000)}`,
      cat: categoria,
      schId: scheda.id,
      sch: scheda.nome,
      dayId: day.id,
      day: day.nome,
      ex: flatEx
    };

    if (btnEl) {
      btnEl.disabled = true;
      btnEl.classList.add('sending');
    }

    try {
      const res = await fetch(GarminBridge.buildEndpoint('pending'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        showToast(`Errore invio al Garmin (HTTP ${res.status})`);
        return;
      }
      showToast('Giornata inviata al Garmin!');
    } catch (err) {
      console.error('Errore invio giornata al Garmin:', err);
      showToast('Errore di rete nell\'invio al Garmin');
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.classList.remove('sending');
      }
    }
  },

  triggerWorkout(schedaId, dayId) {
    const scheda = DB.state.schede.find(s => s.id === schedaId);
    const day = scheda && scheda.giorni.find(d => d.id === dayId);
    if (!day) return;

    if (!day.esercizi || day.esercizi.length === 0) {
      showToast('Aggiungi almeno un esercizio a questo giorno!');
      this.openDayEditor(schedaId, dayId);
      return;
    }

    closeModal();
    if (typeof AllenamentoManager !== 'undefined') {
      AllenamentoManager.start(schedaId, dayId);
    } else {
      showToast('Allenamento pronto!');
    }
  },

  _renderDayCardHTML(day, editable = true) {
    const nEx = (day.esercizi || []).length;
    const exLabel = nEx === 1 ? '1 blocco esercizi' : `${nEx} esercizi`;
    const tagsHTML = (day.tags || []).map(tag => `
      <span class="tag-mini">
        <span class="tag-dot" style="background:${DB.getTagColor(tag)};"></span>
        ${escapeHTML(tag)}
      </span>
    `).join('');

    return `
      <div class="day-card" data-open-day="${day.id}">
        <div class="day-card-main">
          <div class="day-card-title">${escapeHTML(day.nome)}</div>
          <div style="font-size:12px; color:var(--text-secondary);">
            ${exLabel}${editable ? ' • Tocca per modificare' : ''}
          </div>
          ${tagsHTML ? `<div class="day-tags-row">${tagsHTML}</div>` : ''}
        </div>
        <div class="day-card-actions">
          <button type="button" class="day-garmin-btn" data-garmin-day="${day.id}" title="Invia al Garmin" aria-label="Invia ${escapeHTML(day.nome)} al Garmin">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="7" y="6" width="10" height="12" rx="2.5"></rect>
              <path d="M9 6V3.5A1.5 1.5 0 0 1 10.5 2h3A1.5 1.5 0 0 1 15 3.5V6"></path>
              <path d="M9 18v2.5A1.5 1.5 0 0 0 10.5 22h3a1.5 1.5 0 0 0 1.5-1.5V18"></path>
              <path d="M12 10v4"></path>
              <path d="M10.5 11.5L12 10l1.5 1.5"></path>
            </svg>
          </button>
          <button type="button" class="day-play-btn" data-play-day="${day.id}" aria-label="Avvia ${escapeHTML(day.nome)}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="margin-left:2px;">
              <polygon points="5,3 19,12 5,21"></polygon>
            </svg>
          </button>
        </div>
      </div>
    `;
  }
};