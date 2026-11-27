/* =========================================================
   TRACKERGYM - ACCOUNT & SINCRONIZZAZIONE CLOUD (FIREBASE)
   ========================================================= */

/* --- INCOLLA QUI IL TUO firebaseConfig COPIATO DA FIREBASE --- */
const firebaseConfig = {
  apiKey: "AIzaSyCHl3dN2_R6IudtMvm3QwfukURQeT8PbGc",
  authDomain: "trackergym-6cf0e.firebaseapp.com",
  projectId: "trackergym-6cf0e",
  storageBucket: "trackergym-6cf0e.firebasestorage.app",
  messagingSenderId: "177856246047",
  appId: "1:177856246047:web:d30b005338354c19a6002a"
};

/* =========================================================
   MOTORE DI SINCRONIZZAZIONE IBRIDO (LOCALE + CLOUD)
   ========================================================= */

const CloudSync = {
  auth: null,
  db: null,
  user: null,
  configured: false,
  pendingPush: false,
  pushTimer: null,
  lastSyncAt: null,
  isSyncing: false,

  /* Inizializza Firebase e ascolta lo stato dell'account */
  init() {
    const isPlaceholder = !firebaseConfig.apiKey ||
      firebaseConfig.apiKey.includes('INCOLLA_QUI');

    if (isPlaceholder || typeof firebase === 'undefined') {
      this.configured = false;
      this.updateStatusUI();
      return;
    }

    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      this.auth = firebase.auth();
      this.db = firebase.firestore();
      this.configured = true;

      // Ascolta login / logout automatici
      this.auth.onAuthStateChanged(async (user) => {
        this.user = user;
        this.updateStatusUI();
        if (user) {
          await this.syncWithCloud(true);
        }
      });

      // Appena torna internet, invia eventuali allenamenti salvati offline
      window.addEventListener('online', () => {
        if (this.user && this.pendingPush) {
          this.pushToCloud(true);
        }
      });

      // Quando riapri l'app dopo un po', controlla se ci sono nuovi dati da un altro dispositivo
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.user && navigator.onLine) {
          const activeWorkout = typeof AllenamentoManager !== 'undefined' && AllenamentoManager.session;
          const stale = !this.lastSyncAt || (Date.now() - this.lastSyncAt > 60000);
          if (!activeWorkout && !this.pendingPush && stale) {
            this.syncWithCloud(true);
          }
        }
      });

      this.updateStatusUI();
    } catch (err) {
      console.error('Errore inizializzazione Firebase:', err);
      this.configured = false;
      this.updateStatusUI();
    }
  },

  /* Aggiorna il colore dell'icona Cloud nella Home e in Atleta */
  updateStatusUI() {
    const btns = [
      document.getElementById('btn-home-cloud'),
      document.getElementById('btn-atleta-cloud')
    ].filter(Boolean);

    btns.forEach(btn => {
      if (this.user) {
        btn.style.color = this.pendingPush ? 'var(--warning)' : 'var(--success)';
        btn.style.borderColor = this.pendingPush
          ? 'rgba(255, 214, 10, 0.45)'
          : 'rgba(48, 209, 88, 0.45)';
        btn.title = `Cloud attivo (${this.user.email || 'Account'})`;
      } else {
        btn.style.color = 'var(--text-secondary)';
        btn.style.borderColor = 'var(--border-subtle)';
        btn.title = 'Accedi per salvare in Cloud';
      }
    });
  },

  /* Pianifica il salvataggio in cloud (attende 1.2s per raggruppare modifiche ravvicinate) */
  schedulePush() {
    if (!this.configured || !this.user || !this.db) return;
    this.pendingPush = true;
    this.updateStatusUI();

    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.pushToCloud(true);
    }, 1200);
  },

  /* Carica lo stato locale su Firestore (/users/{uid}) */
  async pushToCloud(silent = false) {
    if (!this.configured || !this.user || !this.db) return false;
    if (!navigator.onLine) {
      this.pendingPush = true;
      this.updateStatusUI();
      if (!silent) showToast('Sei offline: sincronizzerò appena torna la linea');
      return false;
    }

    try {
      this.isSyncing = true;
      const cleanState = JSON.parse(JSON.stringify(DB.state));
      const updatedAt = cleanState.updatedAt || Date.now();
      cleanState.updatedAt = updatedAt;

      await this.db.collection('users').doc(this.user.uid).set({
        data: cleanState,
        updatedAt: updatedAt,
        email: this.user.email || ''
      });

      this.pendingPush = false;
      this.lastSyncAt = Date.now();
      this.isSyncing = false;
      this.updateStatusUI();

      if (!silent) showToast('Dati salvati nel cloud!');
      return true;
    } catch (err) {
      console.error('Errore salvataggio cloud:', err);
      this.isSyncing = false;
      this.pendingPush = true;
      this.updateStatusUI();
      if (!silent) showToast('Errore di sincronizzazione cloud');
      return false;
    }
  },

  /* Confronta locale e cloud al login o su richiesta manuale */
  async syncWithCloud(silent = false) {
    if (!this.configured || !this.user || !this.db) return;
    if (!navigator.onLine) {
      if (!silent) showToast('Sei offline: impossibile sincronizzare ora');
      return;
    }

    try {
      this.isSyncing = true;
      const docRef = this.db.collection('users').doc(this.user.uid);
      const docSnap = await docRef.get();

      const hasLocalData = (
        (DB.state.schede && DB.state.schede.length > 0) ||
        (DB.state.workouts && DB.state.workouts.length > 0) ||
        (DB.state.measurements && DB.state.measurements.length > 0)
      );
      const localUpdated = DB.state.updatedAt || 0;

      if (!docSnap.exists) {
        // Primo accesso con questo account: carica nel cloud i dati già presenti sul telefono
        if (this.user.displayName && (!DB.state.profile.name || DB.state.profile.name === 'Atleta')) {
          DB.state.profile.name = this.user.displayName;
        }
        DB.state.updatedAt = Date.now();
        DB.save(true);
        await this.pushToCloud(true);
        if (typeof SchedeManager !== 'undefined') SchedeManager.renderHome();
        if (typeof AtletaManager !== 'undefined') AtletaManager.render();
        showToast('Cloud collegato! I tuoi dati sono al sicuro.');
      } else {
        const cloudPayload = docSnap.data() || {};
        const cloudData = cloudPayload.data;
        const cloudUpdated = cloudPayload.updatedAt || (cloudData && cloudData.updatedAt) || 0;

        if (cloudData && (!hasLocalData || cloudUpdated >= localUpdated)) {
          // Il cloud è più recente (o il telefono è vuoto): scarica i dati
          const def = createDefaultState();
          DB.state = {
            ...def,
            ...cloudData,
            profile: {
              ...def.profile,
              ...(cloudData.profile || {}),
              fundamentals: {
                ...def.profile.fundamentals,
                ...((cloudData.profile && cloudData.profile.fundamentals) || {})
              }
            }
          };
          DB.save(true); // Salva in locale senza rilanciare un nuovo push
          this.pendingPush = false;
          this.lastSyncAt = Date.now();
          if (typeof SchedeManager !== 'undefined') SchedeManager.renderHome();
          if (typeof AtletaManager !== 'undefined') AtletaManager.render();
          if (!silent) showToast('Dati aggiornati dal cloud!');
        } else {
          // Il telefono ha modifiche offline più recenti: caricale nel cloud
          await this.pushToCloud(true);
          if (!silent) showToast('Modifiche locali caricate nel cloud!');
        }
      }

      this.isSyncing = false;
      this.updateStatusUI();
    } catch (err) {
      console.error('Errore sync cloud:', err);
      this.isSyncing = false;
      this.updateStatusUI();
      if (!silent) showToast('Errore di connessione al cloud');
    }
  },

  /* =========================================================
     INTERFACCIA MODALE ACCOUNT & CLOUD
     ========================================================= */
  openAuthModal(mode = 'login') {
    if (!this.configured) {
      openModal(`
        <div class="modal-header">
          <span class="modal-title">Account & Cloud</span>
          <button class="icon-circle-btn" id="m-close">✕</button>
        </div>
        <div class="modal-body">
          <div class="card">
            <div class="card-title" style="margin-bottom:8px;">Configurazione mancante</div>
            <p style="font-size:14px; color:var(--text-secondary); line-height:1.5;">
              Apri il file <strong>cloud.js</strong> sul computer e incolla le 6 righe del tuo
              <strong>firebaseConfig</strong> in cima al file, poi ricarica la cartella su Netlify.
            </p>
          </div>
        </div>
      `);
      document.getElementById('m-close').onclick = closeModal;
      return;
    }

    if (this.user) {
      this._renderLoggedInModal();
    } else {
      this._renderLoginRegisterModal(mode);
    }
  },

  _renderLoggedInModal() {
    const syncText = !navigator.onLine
      ? 'Offline (sincronizzazione in attesa)'
      : this.pendingPush
        ? 'Salvataggio nel cloud in corso...'
        : 'Attivo e sincronizzato';

    const syncColor = !navigator.onLine || this.pendingPush
      ? 'var(--warning)'
      : 'var(--success)';

    const lastSyncStr = this.lastSyncAt
      ? new Date(this.lastSyncAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      : 'Appena collegato';

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Account & Cloud</span>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="card" style="display:flex; flex-direction:column; gap:10px;">
          <div style="font-size:12px; text-transform:uppercase; letter-spacing:0.6px; color:var(--text-secondary); font-weight:700;">
            Account collegato
          </div>
          <div style="font-size:17px; font-weight:800; word-break:break-all;">
            ${escapeHTML(this.user.email || this.user.displayName || 'Utente')}
          </div>
          <div style="font-size:13px; color:${syncColor}; font-weight:700;">
            ● ${syncText}
          </div>
          <div style="font-size:12px; color:var(--text-secondary);">
            Ultimo controllo: ${lastSyncStr}
          </div>
        </div>

        <button id="cloud-sync-now" class="btn-primary">
          🔄 Sincronizza adesso
        </button>

        <button id="cloud-logout" class="btn-danger">
          Esci dall'account
        </button>
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;

    document.getElementById('cloud-sync-now').onclick = async () => {
      await this.syncWithCloud(false);
      this._renderLoggedInModal();
    };

    document.getElementById('cloud-logout').onclick = async () => {
      if (!confirm('Vuoi uscire dal tuo account? I tuoi dati restano al sicuro nel cloud e li ritroverai al prossimo accesso.')) {
        return;
      }
      if (this.pendingPush && navigator.onLine) {
        await this.pushToCloud(true);
      }
      await this.auth.signOut();
      this.user = null;
      this.pendingPush = false;
      this.lastSyncAt = null;

      // Pulisce la memoria locale così un altro utente non vede i tuoi dati
      DB.state = createDefaultState();
      localStorage.removeItem(STORAGE_KEY);
      if (typeof SchedeManager !== 'undefined') SchedeManager.renderHome();
      if (typeof AtletaManager !== 'undefined') AtletaManager.render();
      this.updateStatusUI();
      closeModal();
      showToast('Disconnesso dal cloud');
    };
  },

  _renderLoginRegisterModal(mode = 'login') {
    const isRegister = mode === 'register';

    openModal(`
      <div class="modal-header">
        <span class="modal-title">${isRegister ? 'Crea account Cloud' : 'Accedi al Cloud'}</span>
        <button class="icon-circle-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="atleta-tabs" style="margin-bottom:4px;">
          <button type="button" class="atleta-tab ${!isRegister ? 'active' : ''}" id="tab-auth-login">Accedi</button>
          <button type="button" class="atleta-tab ${isRegister ? 'active' : ''}" id="tab-auth-register">Registrati</button>
        </div>

        <div class="form-group">
          <label class="form-label" for="auth-email">Email</label>
          <input id="auth-email" class="form-input" type="email" placeholder="nome@email.com" autocomplete="email">
        </div>

        <div class="form-group">
          <label class="form-label" for="auth-password">Password</label>
          <input id="auth-password" class="form-input" type="password"
            placeholder="${isRegister ? 'Almeno 6 caratteri' : 'La tua password'}"
            autocomplete="${isRegister ? 'new-password' : 'current-password'}">
        </div>

        <div id="auth-error-msg" style="display:none; color:var(--danger); font-size:13px; font-weight:600; line-height:1.4;"></div>

        <button id="auth-submit-btn" class="btn-primary">
          ${isRegister ? 'Crea account e sincronizza' : 'Accedi'}
        </button>

        ${!isRegister ? `
          <button id="auth-reset-pw" class="btn-link-accent" style="align-self:center; padding:4px;">
            Password dimenticata?
          </button>
        ` : ''}

        <div style="display:flex; align-items:center; gap:10px; color:var(--text-muted); font-size:12px; margin:2px 0;">
          <div style="flex:1; height:1px; background:var(--border-subtle);"></div>
          <span>oppure</span>
          <div style="flex:1; height:1px; background:var(--border-subtle);"></div>
        </div>

        <button id="auth-google-btn" class="btn-secondary">
          Continua con Google
        </button>

        <p style="font-size:12px; color:var(--text-secondary); text-align:center; line-height:1.45;">
          Schede, allenamenti e misure già presenti su questo dispositivo verranno salvati automaticamente sul tuo account.
        </p>
      </div>
    `);

    const showErr = (msg) => {
      const box = document.getElementById('auth-error-msg');
      if (!box) return;
      box.textContent = msg;
      box.style.display = 'block';
    };

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('tab-auth-login').onclick = () => this._renderLoginRegisterModal('login');
    document.getElementById('tab-auth-register').onclick = () => this._renderLoginRegisterModal('register');

    document.getElementById('auth-submit-btn').onclick = async () => {
      const email = document.getElementById('auth-email').value.trim();
      const password = document.getElementById('auth-password').value;

      if (!email || !password) {
        showErr('Inserisci sia email che password.');
        return;
      }

      const btn = document.getElementById('auth-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Attendere...';

      try {
        if (isRegister) {
          await this.auth.createUserWithEmailAndPassword(email, password);
        } else {
          await this.auth.signInWithEmailAndPassword(email, password);
        }
        closeModal();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = isRegister ? 'Crea account e sincronizza' : 'Accedi';
        showErr(this._translateAuthError(err.code));
      }
    };

    const resetBtn = document.getElementById('auth-reset-pw');
    if (resetBtn) {
      resetBtn.onclick = async () => {
        const email = document.getElementById('auth-email').value.trim();
        if (!email) {
          showErr('Scrivi prima la tua email nel campo qui sopra, poi riprova.');
          return;
        }
        try {
          await this.auth.sendPasswordResetEmail(email);
          showToast('Email di ripristino inviata! Controlla la posta.');
        } catch (err) {
          showErr(this._translateAuthError(err.code));
        }
      };
    }

    document.getElementById('auth-google-btn').onclick = async () => {
      try {
        const provider = new firebase.auth.GoogleAuthProvider();
        await this.auth.signInWithPopup(provider);
        closeModal();
      } catch (err) {
        showErr(this._translateAuthError(err.code));
      }
    };
  },

/* Azzera completamente sia la memoria locale che i dati sul Cloud */
  async resetAllData() {
    // Se sei collegato al cloud ma offline, blocca il reset per evitare che i vecchi dati vengano riscaricati dopo
    if (this.configured && this.user && !navigator.onLine) {
      showToast('Serve connessione internet per azzerare anche il Cloud');
      return false;
    }

    clearTimeout(this.pushTimer);
    this.pendingPush = false;

    try {
      // 1. Elimina i dati salvati sul database Firebase dell'account corrente
      if (this.configured && this.user && this.db) {
        await this.db.collection('users').doc(this.user.uid).delete();
      }

      // 2. Chiude e pulisce eventuale allenamento attivo in corso
      if (typeof AllenamentoManager !== 'undefined' && AllenamentoManager.session) {
        AllenamentoManager._closeWorkoutOverlay();
      }

      // 3. Svuota completamente la memoria locale del dispositivo
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('trackergym_active_session_v1');

      // 4. Reimposta lo stato pulito senza rilanciare un vecchio salvataggio
      DB.state = createDefaultState();
      DB.save(true);

      this.lastSyncAt = Date.now();
      this.updateStatusUI();
      return true;
    } catch (err) {
      console.error('Errore azzeramento memoria e cloud:', err);
      showToast('Errore durante l\'azzeramento del Cloud');
      return false;
    }
  },

  _translateAuthError(code) {
    const map = {
      'auth/invalid-email': 'Indirizzo email non valido.',
      'auth/user-not-found': 'Nessun account trovato con questa email.',
      'auth/wrong-password': 'Password errata.',
      'auth/invalid-credential': 'Email o password non corretti.',
      'auth/email-already-in-use': 'Questa email è già registrata: passa alla scheda "Accedi".',
      'auth/weak-password': 'La password deve contenere almeno 6 caratteri.',
      'auth/popup-blocked': 'Il browser ha bloccato il popup Google. Su iPhone usa Email e Password.',
      'auth/popup-closed-by-user': 'Accesso Google annullato. Su iPhone ti consigliamo Email e Password.',
      'auth/unauthorized-domain': 'Dominio Netlify non autorizzato su Firebase (aggiungilo in Authentication → Settings → Authorized domains).',
      'auth/network-request-failed': 'Errore di rete: controlla la connessione internet.'
    };
    return map[code] || `Errore accesso (${code || 'sconosciuto'}).`;
  }
};