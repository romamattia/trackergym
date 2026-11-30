/* =========================================================
   TRACKERGYM - AVVIO APP, NAVIGAZIONE, CLOUD E SW
   ========================================================= */

const App = {
  currentView: 'home',

  init() {
    DB.load();
    SchedeManager.renderHome();
    AtletaManager.render();
    this.bindEvents();

    if (typeof AllenamentoManager !== 'undefined') {
      AllenamentoManager.initPersistence();
      AllenamentoManager.restoreIfNeeded();
    }

    if (typeof CloudSync !== 'undefined') {
      CloudSync.init();
    }

    if (typeof checkGarminCompletedWorkouts === 'function' &&
        typeof GarminBridge !== 'undefined' &&
        GarminBridge.isConfigured() &&
        navigator.onLine) {
      checkGarminCompletedWorkouts(true);
    }

    this.registerServiceWorker();
  },

  switchView(viewName) {
    this.currentView = viewName;

    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    if (viewName === 'home') {
      SchedeManager.renderHome();
    } else if (viewName === 'atleta') {
      AtletaManager.render();
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
  },

  openQuickMenu() {
    const latestLogs = [...DB.state.measurements].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );
    const latest = latestLogs[0] || {};
    const isLogged = typeof CloudSync !== 'undefined' && CloudSync.user;

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Azione rapida</span>
        <button class="icon-circle-btn" id="m-close" aria-label="Chiudi">✕</button>
      </div>
      <div class="modal-body" style="gap: 10px;">
        <button id="qa-start-workout" class="scheda-card" style="width:100%; text-align:left;">
          <div class="scheda-card-info">
            <div class="scheda-card-title" style="color:var(--accent-bright);">▶ Avvia allenamento</div>
            <div class="scheda-card-meta">Scegli una scheda e inizia subito la seduta</div>
          </div>
          <div class="scheda-card-chevron">›</div>
        </button>

        <button id="qa-past-workout" class="scheda-card" style="width:100%; text-align:left;">
          <div class="scheda-card-info">
            <div class="scheda-card-title">🗓 Registra allenamento passato</div>
            <div class="scheda-card-meta">Inserisci manualmente una seduta già svolta</div>
          </div>
          <div class="scheda-card-chevron">›</div>
        </button>

        <button id="qa-new-scheda" class="scheda-card" style="width:100%; text-align:left;">
          <div class="scheda-card-info">
            <div class="scheda-card-title">+ Nuova scheda</div>
            <div class="scheda-card-meta">Crea una nuova scheda con giorni, tag ed esercizi</div>
          </div>
          <div class="scheda-card-chevron">›</div>
        </button>

        <button id="qa-new-measure" class="scheda-card" style="width:100%; text-align:left;">
          <div class="scheda-card-info">
            <div class="scheda-card-title">📏 Registra peso, misure o pliche</div>
            <div class="scheda-card-meta">Aggiorna circonferenze e calcola la % di massa grassa</div>
          </div>
          <div class="scheda-card-chevron">›</div>
        </button>

        <button id="qa-cloud" class="scheda-card" style="width:100%; text-align:left;">
          <div class="scheda-card-info">
            <div class="scheda-card-title">☁ Account & Cloud</div>
            <div class="scheda-card-meta">${isLogged ? `Connesso come ${escapeHTML(CloudSync.user.email || 'Account')}` : 'Accedi per salvare e sincronizzare online'}</div>
          </div>
          <div class="scheda-card-chevron">›</div>
        </button>
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('qa-start-workout').onclick = () => SchedeManager.openStartWorkoutSelector();
    document.getElementById('qa-past-workout').onclick = () => {
      this.switchView('atleta');
      AtletaManager.setTab('storico');
      AtletaManager.openManualWorkoutModal(getTodayYMD());
    };
    document.getElementById('qa-new-scheda').onclick = () => SchedeManager.openSchedaForm();
    document.getElementById('qa-new-measure').onclick = () => {
      this.switchView('atleta');
      AtletaManager.setTab('misure');
      AtletaManager.openNewMeasurementModal(latest);
    };
    document.getElementById('qa-cloud').onclick = () => {
      if (typeof CloudSync !== 'undefined') CloudSync.openAuthModal();
    };
  },

  bindEvents() {
    document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
      btn.addEventListener('click', () => this.switchView(btn.dataset.view));
    });

    const quickAddBtn = document.getElementById('btn-quick-add');
    if (quickAddBtn) quickAddBtn.addEventListener('click', () => this.openQuickMenu());

    const startBtn = document.getElementById('btn-start-workout');
    if (startBtn) startBtn.addEventListener('click', () => SchedeManager.openStartWorkoutSelector());

    const newSchedaBtn = document.getElementById('btn-new-scheda');
    if (newSchedaBtn) newSchedaBtn.addEventListener('click', () => SchedeManager.openSchedaForm());

    // Pulsanti icona Cloud (Home e Atleta)
    ['btn-home-cloud', 'btn-atleta-cloud'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener('click', () => {
          if (typeof CloudSync !== 'undefined') CloudSync.openAuthModal();
        });
      }
    });

    document.querySelectorAll('.atleta-tab[data-tab]').forEach(tab => {
      tab.addEventListener('click', () => AtletaManager.setTab(tab.dataset.tab));
    });

    const editProfileBtn = document.getElementById('btn-edit-profile');
    if (editProfileBtn) editProfileBtn.addEventListener('click', () => AtletaManager.openEditProfileModal());

    const settingsBtn = document.getElementById('btn-open-settings');
    if (settingsBtn) settingsBtn.addEventListener('click', () => AtletaManager.openSettingsModal());

    window.addEventListener('beforeunload', (e) => {
      if (typeof AllenamentoManager !== 'undefined' && AllenamentoManager.session) {
        AllenamentoManager._persistSession();
        e.preventDefault();
        e.returnValue = '';
      }
    });
  },

  registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(err => {
          console.log('Service Worker non registrato:', err);
        });
      });
    }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});