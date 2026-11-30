/* =========================================================
   TRACKERGYM - DATABASE, SALVATAGGIO OFFLINE E FORMULE
   ========================================================= */

const STORAGE_KEY = 'trackergym_data_v1';

/* --- 0. CATEGORIE DI ALLENAMENTO (facilmente estendibili in futuro, es. Corsa) ---
   Per aggiungere una nuova categoria in futuro, aggiungi un oggetto all'array qui sotto */
const DEFAULT_WORKOUT_CATEGORY = 'Sala Pesi';
const WORKOUT_CATEGORIES = [
  {
    id: 'Sala Pesi',
    label: 'Sala Pesi',
    color: '#e52521',
    textColor: '#ff524d',
    softBg: 'rgba(229, 37, 33, 0.16)',
    border: 'rgba(229, 37, 33, 0.35)'
  },
  {
    id: 'Padel Atletico',
    label: 'Padel Atletico',
    color: '#22c55e',
    textColor: '#4ade80',
    softBg: 'rgba(34, 197, 94, 0.16)',
    border: 'rgba(34, 197, 94, 0.35)'
  }
];

/* --- 1. TECNICHE D'INTENSITÀ (facilissime da aggiornare) ---
   Per aggiungerne una nuova in futuro, aggiungi una riga tra virgolette qui sotto */
const TECHNIQUES = [
  'Serie Classica',
  'SuperSet',
  'TriSet',
  'Dropset',
  'Rest-Pause',
  'Stripping',
  'Piramidale',
  'Cluster'
];

/* --- 2. TAG COLORATI PER I GIORNI DI ALLENAMENTO --- */
const WORKOUT_TAGS = [
  { id: 'Petto',      color: '#4da3ff' },
  { id: 'Schiena',    color: '#a855f7' },
  { id: 'Spalle',     color: '#b45309' },
  { id: 'Bicipiti',   color: '#06b6d4' },
  { id: 'Tricipiti',  color: '#6366f1' },
  { id: 'Core',       color: '#9ca3af' },
  { id: 'Gambe',      color: '#f97316' },
  { id: 'Glutei',     color: '#ec4899' },
  { id: 'Push',       color: '#ef4444' },
  { id: 'Pull',       color: '#3b5bdb' },
  { id: 'Upper body', color: '#eab308' },
  { id: 'Full body',  color: '#22c55e' },
  { id: 'Cardio',     color: '#14b8a6' },
  { id: 'Altro',      color: '#64748b' }
];

/* Gruppi muscolari per filtrare gli esercizi e calcolare il volume */
const MUSCLE_GROUPS = [
  'Petto',
  'Schiena',
  'Spalle',
  'Bicipiti',
  'Tricipiti',
  'Gambe',
  'Glutei',
  'Core',
  'Altro'
];

/* --- 3. LIBRERIA ESERCIZI PRECARICATA --- */
const DEFAULT_EXERCISES = [
  // PETTO
  { id: 'ex_panca_piana_bil', nome: 'Panca Piana Bilanciere', gruppo: 'Petto' },
  { id: 'ex_panca_piana_man', nome: 'Panca Piana Manubri', gruppo: 'Petto' },
  { id: 'ex_panca_inc_bil', nome: 'Panca Inclinata Bilanciere', gruppo: 'Petto' },
  { id: 'ex_panca_inc_man', nome: 'Panca Inclinata Manubri', gruppo: 'Petto' },
  { id: 'ex_panca_dec_bil', nome: 'Panca Declinata Bilanciere', gruppo: 'Petto' },
  { id: 'ex_panca_multipower', nome: 'Panca Inclinata Multipower', gruppo: 'Petto' },
  { id: 'ex_chest_press', nome: 'Chest Press', gruppo: 'Petto' },
  { id: 'ex_incline_chest_press', nome: 'Incline Chest Press', gruppo: 'Petto' },
  { id: 'ex_croci_man_piana', nome: 'Croci Manubri Panca Piana', gruppo: 'Petto' },
  { id: 'ex_croci_man_inc', nome: 'Croci Manubri Panca Inclinata', gruppo: 'Petto' },
  { id: 'ex_croci_cavi_alti', nome: 'Croci ai Cavi Alti', gruppo: 'Petto' },
  { id: 'ex_croci_cavi_bassi', nome: 'Croci ai Cavi Bassi', gruppo: 'Petto' },
  { id: 'ex_pectoral_machine', nome: 'Pectoral Machine (Pec Deck)', gruppo: 'Petto' },
  { id: 'ex_dip_petto', nome: 'Dip alle Parallele (Petto)', gruppo: 'Petto' },
  { id: 'ex_piegamenti', nome: 'Piegamenti (Push-Up)', gruppo: 'Petto' },
  { id: 'ex_pullover_man', nome: 'Pullover con Manubrio', gruppo: 'Petto' },

  // SCHIENA
  { id: 'ex_stacco_terra', nome: 'Stacco da Terra (Deadlift)', gruppo: 'Schiena' },
  { id: 'ex_trazioni_prone', nome: 'Trazioni Presa Prona (Pull-Up)', gruppo: 'Schiena' },
  { id: 'ex_trazioni_supine', nome: 'Trazioni Presa Supina (Chin-Up)', gruppo: 'Schiena' },
  { id: 'ex_lat_machine_larga', nome: 'Lat Machine Presa Larga', gruppo: 'Schiena' },
  { id: 'ex_lat_machine_stretta', nome: 'Lat Machine Presa Stretta / Triangolo', gruppo: 'Schiena' },
  { id: 'ex_lat_machine_inv', nome: 'Lat Machine Presa Inversa', gruppo: 'Schiena' },
  { id: 'ex_pulley_basso', nome: 'Pulley Basso', gruppo: 'Schiena' },
  { id: 'ex_rematore_bil', nome: 'Rematore con Bilanciere', gruppo: 'Schiena' },
  { id: 'ex_rematore_man', nome: 'Rematore con Manubrio Unilaterale', gruppo: 'Schiena' },
  { id: 'ex_rematore_tbar', nome: 'Rematore T-Bar', gruppo: 'Schiena' },
  { id: 'ex_low_row', nome: 'Low Row (Macchina)', gruppo: 'Schiena' },
  { id: 'ex_vertical_row', nome: 'Vertical Row', gruppo: 'Schiena' },
  { id: 'ex_pulldown_cavo', nome: 'Pull-Down Braccia Tese al Cavo', gruppo: 'Schiena' },
  { id: 'ex_hyperextension', nome: 'Hyperextension (Lombari)', gruppo: 'Schiena' },
  { id: 'ex_scrollate_man', nome: 'Scrollate Manubri (Trapezi)', gruppo: 'Schiena' },
  { id: 'ex_scrollate_bil', nome: 'Scrollate Bilanciere', gruppo: 'Schiena' },

  // SPALLE
  { id: 'ex_military_press', nome: 'Military Press Bilanciere', gruppo: 'Spalle' },
  { id: 'ex_lento_avanti_man', nome: 'Lento Avanti Manubri (Shoulder Press)', gruppo: 'Spalle' },
  { id: 'ex_shoulder_press_mach', nome: 'Shoulder Press Macchina', gruppo: 'Spalle' },
  { id: 'ex_arnold_press', nome: 'Arnold Press', gruppo: 'Spalle' },
  { id: 'ex_alzate_lat_man', nome: 'Alzate Laterali Manubri', gruppo: 'Spalle' },
  { id: 'ex_alzate_lat_cavo', nome: 'Alzate Laterali al Cavo', gruppo: 'Spalle' },
  { id: 'ex_alzate_lat_mach', nome: 'Lateral Raise Machine', gruppo: 'Spalle' },
  { id: 'ex_alzate_frontali', nome: 'Alzate Frontali Manubri', gruppo: 'Spalle' },
  { id: 'ex_alzate_90', nome: 'Alzate a 90° (Deltoidi Posteriori)', gruppo: 'Spalle' },
  { id: 'ex_reverse_pec_deck', nome: 'Reverse Pec Deck', gruppo: 'Spalle' },
  { id: 'ex_face_pull', nome: 'Face Pull al Cavo', gruppo: 'Spalle' },
  { id: 'ex_tirate_mento', nome: 'Tirate al Mento', gruppo: 'Spalle' },

  // BICIPITI
  { id: 'ex_curl_bil', nome: 'Curl con Bilanciere Dritto', gruppo: 'Bicipiti' },
  { id: 'ex_curl_ez', nome: 'Curl con Bilanciere EZ', gruppo: 'Bicipiti' },
  { id: 'ex_curl_man_alt', nome: 'Curl Manubri Alternato', gruppo: 'Bicipiti' },
  { id: 'ex_curl_man_inc', nome: 'Curl su Panca Inclinata', gruppo: 'Bicipiti' },
  { id: 'ex_hammer_curl', nome: 'Hammer Curl (Presa Martello)', gruppo: 'Bicipiti' },
  { id: 'ex_scott_curl', nome: 'Curl alla Panca Scott (Preacher)', gruppo: 'Bicipiti' },
  { id: 'ex_curl_cavo_basso', nome: 'Curl al Cavo Basso', gruppo: 'Bicipiti' },
  { id: 'ex_spider_curl', nome: 'Spider Curl', gruppo: 'Bicipiti' },
  { id: 'ex_curl_concentrato', nome: 'Curl Concentrato', gruppo: 'Bicipiti' },
  { id: 'ex_bayesian_curl', nome: 'Bayesian Curl al Cavo', gruppo: 'Bicipiti' },

  // TRICIPITI
  { id: 'ex_pushdown_corda', nome: 'Push-Down al Cavo con Corda', gruppo: 'Tricipiti' },
  { id: 'ex_pushdown_barra', nome: 'Push-Down al Cavo con Barra', gruppo: 'Tricipiti' },
  { id: 'ex_french_press_ez', nome: 'French Press Bilanciere EZ', gruppo: 'Tricipiti' },
  { id: 'ex_french_press_man', nome: 'French Press Manubri', gruppo: 'Tricipiti' },
  { id: 'ex_estensioni_sopra_cavo', nome: 'Estensioni Sopra la Testa al Cavo', gruppo: 'Tricipiti' },
  { id: 'ex_estensioni_sopra_man', nome: 'Estensioni Dietro la Nuca Manubrio', gruppo: 'Tricipiti' },
  { id: 'ex_panca_stretta', nome: 'Panca Piana Presa Stretta', gruppo: 'Tricipiti' },
  { id: 'ex_dip_tricipiti', nome: 'Dip alle Parallele (Tricipiti)', gruppo: 'Tricipiti' },
  { id: 'ex_kickback_cavo', nome: 'Kickback Tricipiti al Cavo', gruppo: 'Tricipiti' },

  // GAMBE
  { id: 'ex_squat_bil', nome: 'Squat Bilanciere (Back Squat)', gruppo: 'Gambe' },
  { id: 'ex_front_squat', nome: 'Front Squat', gruppo: 'Gambe' },
  { id: 'ex_hack_squat', nome: 'Hack Squat', gruppo: 'Gambe' },
  { id: 'ex_leg_press_45', nome: 'Leg Press 45°', gruppo: 'Gambe' },
  { id: 'ex_leg_press_oriz', nome: 'Leg Press Orizzontale', gruppo: 'Gambe' },
  { id: 'ex_bulgarian_squat', nome: 'Bulgarian Split Squat', gruppo: 'Gambe' },
  { id: 'ex_affondi_man', nome: 'Affondi con Manubri', gruppo: 'Gambe' },
  { id: 'ex_leg_extension', nome: 'Leg Extension', gruppo: 'Gambe' },
  { id: 'ex_leg_curl_sdraiato', nome: 'Leg Curl Sdraiato', gruppo: 'Gambe' },
  { id: 'ex_leg_curl_seduto', nome: 'Leg Curl Seduto', gruppo: 'Gambe' },
  { id: 'ex_stacco_rumeno', nome: 'Stacco Rumeno (RDL)', gruppo: 'Gambe' },
  { id: 'ex_stacco_gt', nome: 'Stacco Gambe Tese', gruppo: 'Gambe' },
  { id: 'ex_adductor_mach', nome: 'Adductor Machine', gruppo: 'Gambe' },
  { id: 'ex_calf_standing', nome: 'Calf Raise in Piedi (Polpacci)', gruppo: 'Gambe' },
  { id: 'ex_calf_seated', nome: 'Calf Raise Seduto (Polpacci)', gruppo: 'Gambe' },

  // GLUTEI
  { id: 'ex_hip_thrust_bil', nome: 'Hip Thrust Bilanciere', gruppo: 'Glutei' },
  { id: 'ex_hip_thrust_mach', nome: 'Hip Thrust Macchina', gruppo: 'Glutei' },
  { id: 'ex_glute_bridge', nome: 'Glute Bridge', gruppo: 'Glutei' },
  { id: 'ex_abductor_mach', nome: 'Abductor Machine', gruppo: 'Glutei' },
  { id: 'ex_slanci_cavo', nome: 'Slanci Glutei al Cavo (Kickback)', gruppo: 'Glutei' },
  { id: 'ex_step_up', nome: 'Step-Up con Manubri', gruppo: 'Glutei' },

  // CORE
  { id: 'ex_crunch_cavo', nome: 'Crunch al Cavo Alto', gruppo: 'Core' },
  { id: 'ex_crunch_terra', nome: 'Crunch a Terra', gruppo: 'Core' },
  { id: 'ex_leg_raise_sbarra', nome: 'Leg Raise alla Sbarra', gruppo: 'Core' },
  { id: 'ex_leg_raise_parallele', nome: 'Leg Raise alle Parallele', gruppo: 'Core' },
  { id: 'ex_plank', nome: 'Plank', gruppo: 'Core' },
  { id: 'ex_ab_wheel', nome: 'Ab Wheel Rollout', gruppo: 'Core' },
  { id: 'ex_russian_twist', nome: 'Russian Twist', gruppo: 'Core' },
  { id: 'ex_woodchopper', nome: 'Woodchopper al Cavo (Obliqui)', gruppo: 'Core' }
];

/* --- 4. STATO PREDEFINITO DELL'APP --- */
function createDefaultState() {
  return {
    profile: {
      name: 'Atleta',
      age: 25,
      sex: 'M', // 'M' o 'F' (serve per la formula massa grassa)
      fundamentals: {
        squat: '',
        panca: '',
        stacco: '',
        military: ''
      },
      garmin: {
        rtdbUrl: '',
        pairKey: ''
      }
    },
    schede: [],
    workouts: [],       // Storico allenamenti completati
    measurements: [],   // Storico peso, circonferenze e pliche
    customExercises: [] // Esercizi aggiunti manualmente dall'utente
  };
}

/* --- 5. OGGETTO GLOBALE DB (gestisce lettura, salvataggio e calcoli) --- */
const DB = {
  CATEGORIES: WORKOUT_CATEGORIES,
  DEFAULT_CATEGORY: DEFAULT_WORKOUT_CATEGORY,
  TAGS: WORKOUT_TAGS,
  TECHNIQUES: TECHNIQUES,
  MUSCLE_GROUPS: MUSCLE_GROUPS,
  state: createDefaultState(),

  /* Normalizza uno stato caricato da localStorage, backup o cloud */
  normalizeState(parsed) {
    const def = createDefaultState();
    const src = (parsed && typeof parsed === 'object') ? parsed : {};
    const srcProfile = (src.profile && typeof src.profile === 'object') ? src.profile : {};
    const srcGarmin = (srcProfile.garmin && typeof srcProfile.garmin === 'object') ? srcProfile.garmin : {};

    return {
      ...def,
      ...src,
      profile: {
        ...def.profile,
        ...srcProfile,
        fundamentals: {
          ...def.profile.fundamentals,
          ...(srcProfile.fundamentals || {})
        },
        garmin: {
          ...def.profile.garmin,
          ...srcGarmin,
          rtdbUrl: typeof srcGarmin.rtdbUrl === 'string'
            ? GarminBridge.normalizeUrl(srcGarmin.rtdbUrl)
            : '',
          pairKey: typeof srcGarmin.pairKey === 'string'
            ? srcGarmin.pairKey.trim()
            : ''
        }
      }
    };
  },

  /* Carica i dati dalla memoria del telefono */
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.state = this.normalizeState(parsed);
      }
    } catch (err) {
      console.error('Errore caricamento dati:', err);
      this.state = createDefaultState();
    }
  },

  /* Salva subito nella memoria locale (funziona anche offline) */
  /* Salva subito nella memoria locale e sincronizza nel cloud */
  save(skipCloud = false) {
    try {
      if (!skipCloud) {
        this.state.updatedAt = Date.now();
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      if (!skipCloud && typeof CloudSync !== 'undefined') {
        CloudSync.schedulePush();
      }
    } catch (err) {
      console.error('Errore salvataggio dati:', err);
      showToast('Errore nel salvataggio locale');
    }
  },

  /* Genera un ID univoco */
  uid(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  },

  /* Restituisce tutti gli esercizi (precaricati + personalizzati) ordinati */
  getAllExercises() {
    return [...DEFAULT_EXERCISES, ...this.state.customExercises].sort((a, b) =>
      a.nome.localeCompare(b.nome, 'it')
    );
  },

  /* Aggiunge un esercizio personalizzato permanente alla libreria */
  addCustomExercise(nome, gruppo) {
    const cleanName = nome.trim();
    if (!cleanName) return null;
    const nuovo = {
      id: this.uid('custom_ex'),
      nome: cleanName,
      gruppo: gruppo || 'Altro',
      custom: true
    };
    this.state.customExercises.push(nuovo);
    this.save();
    return nuovo;
  },

  /* Trova il colore associato a un tag */
  getTagColor(tagName) {
    const found = this.TAGS.find(t => t.id === tagName);
    return found ? found.color : '#64748b';
  },

  /* Normalizza la categoria garantendo retrocompatibilità con i dati senza campo categoria */
  normalizeCategory(categoria) {
    if (!categoria || typeof categoria !== 'string') return this.DEFAULT_CATEGORY;
    const clean = categoria.trim();
    if (!clean) return this.DEFAULT_CATEGORY;
    const found = this.CATEGORIES.find(c => c.id.toLowerCase() === clean.toLowerCase());
    return found ? found.id : clean;
  },

  /* Restituisce metadati e colori della categoria */
  getCategoryInfo(categoria) {
    const id = this.normalizeCategory(categoria);
    return this.CATEGORIES.find(c => c.id === id) || {
      id,
      label: id,
      color: '#e52521',
      textColor: '#ff524d',
      softBg: 'rgba(229, 37, 33, 0.16)',
      border: 'rgba(229, 37, 33, 0.35)'
    };
  },

  /* Genera un badge discreto colorato per la categoria */
  renderCategoryBadge(categoria, extraStyle = '') {
    const info = this.getCategoryInfo(categoria);
    return `
      <span class="category-badge" style="background:${info.softBg}; color:${info.textColor}; border-color:${info.border}; ${extraStyle}">
        <span class="category-badge-dot" style="background:${info.color};"></span>
        <span>${escapeHTML(info.label)}</span>
      </span>
    `;
  },

  /* Trova l'ultima performance registrata per un esercizio nella stessa categoria
     (usato durante l'allenamento e nella schermata Timer di Recupero) */
  getLastExercisePerformance(exerciseId, exerciseName, categoria = DEFAULT_WORKOUT_CATEGORY) {
    const targetCategory = this.normalizeCategory(categoria);
    const sorted = [...this.state.workouts].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );

    for (const w of sorted) {
      if (this.normalizeCategory(w.categoria) !== targetCategory) continue;
      if (!w.esercizi) continue;
      const match = w.esercizi.find(
        e =>
          (exerciseId && e.exerciseId === exerciseId) ||
          (exerciseName && e.nome.toLowerCase() === exerciseName.toLowerCase())
      );
      if (match && match.sets && match.sets.some(s => s.completed)) {
        return {
          date: w.date,
          dateKey: w.dateKey,
          note: match.note || '',
          sets: match.sets.filter(s => s.completed)
        };
      }
    }
    return null;
  },

  /* Stima il massimale 1RM da peso e ripetizioni (Formula di Epley) */
  estimate1RM(peso, reps) {
    const p = parseFloat(peso);
    const r = parseInt(reps, 10);
    if (!p || p <= 0 || !r || r <= 0) return 0;
    if (r === 1) return Math.round(p * 10) / 10;
    return Math.round(p * (1 + r / 30) * 10) / 10;
  },

  /* Calcola % Massa Grassa dalle pliche antropometriche (Jackson-Pollock + Siri)
     Pliche supportate (in mm): tricipite, soprailiaca, coscia, pettorale, addominale, sottoscapolare */
  calculateBodyFat(m, sex = 'M', age = 25) {
    const num = val => {
      const n = parseFloat(val);
      return isNaN(n) || n <= 0 ? null : n;
    };

    const tri = num(m.plica_tricipite);
    const sop = num(m.plica_soprailiaca);
    const cos = num(m.plica_coscia);
    const pet = num(m.plica_pettorale);
    const add = num(m.plica_addominale);
    const sot = num(m.plica_sottoscapolare);
    const eta = parseInt(age, 10) || 25;

    // Somma di tutte le pliche inserite (dato molto utile per monitorare la ricomposizione)
    const allSites = [tri, sop, cos, pet, add, sot].filter(v => v !== null);
    const sommaPliche = allSites.length > 0
      ? Math.round(allSites.reduce((a, b) => a + b, 0) * 10) / 10
      : null;

    let bodyFat = null;
    let formula = '';

    // 1) Jackson-Pollock 3 pliche (standard oro pratico)
    if (sex === 'F' && tri && sop && cos) {
      const s3 = tri + sop + cos;
      const density = 1.0994921 - 0.0009929 * s3 + 0.0000023 * s3 * s3 - 0.0001392 * eta;
      bodyFat = (495 / density) - 450;
      formula = 'Jackson-Pollock 3 pliche (D)';
    } else if (sex !== 'F' && pet && add && cos) {
      const s3 = pet + add + cos;
      const density = 1.10938 - 0.0008267 * s3 + 0.0000016 * s3 * s3 - 0.0002574 * eta;
      bodyFat = (495 / density) - 450;
      formula = 'Jackson-Pollock 3 pliche (U)';
    }
    // 2) Fallback: Jackson-Pollock 4 pliche (addominale, soprailiaca, tricipite, coscia)
    else if (add && sop && tri && cos) {
      const s4 = add + sop + tri + cos;
      if (sex === 'F') {
        bodyFat = 0.29669 * s4 - 0.00043 * s4 * s4 + 0.02963 * eta + 1.4072;
      } else {
        bodyFat = 0.29288 * s4 - 0.0005 * s4 * s4 + 0.15845 * eta - 5.76377;
      }
      formula = 'Jackson-Pollock 4 pliche';
    }

    if (bodyFat !== null) {
      bodyFat = Math.max(3, Math.min(60, Math.round(bodyFat * 10) / 10));
    }

    return { bodyFat, formula, sommaPliche, countPliche: allSites.length };
  },

  /* Calcola quanti allenamenti hai fatto negli ultimi 7 giorni (per la fiammella in Home) */
  getWeeklyCount() {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    return this.state.workouts.filter(w => new Date(w.date) >= weekAgo).length;
  },

  /* Esporta tutti i dati come file JSON di backup */
  exportBackup() {
    const payload = JSON.stringify(this.state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = getTodayYMD();
    a.href = url;
    a.download = `TrackerGym_Backup_${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Backup scaricato!');
  },

  /* Ripristina i dati da un file JSON di backup */
  importBackup(jsonText) {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.schede)) {
        throw new Error('Formato non valido');
      }
      this.state = this.normalizeState(parsed);
      this.save();
      showToast('Backup ripristinato con successo!');
      return true;
    } catch (err) {
      showToast('File di backup non valido');
      return false;
    }
  }
};

/* =========================================================
   FUNZIONI DI UTILITÀ GLOBALI (date, timer, sicurezza testo)
   ========================================================= */

function getTodayYMD() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateIT(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatSeconds(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let _toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

/* =========================================================
   GARMIN BRIDGE (FIREBASE REALTIME DATABASE REST API)
   ========================================================= */

const GarminBridge = {
  _checking: false,

  normalizeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    let clean = url.trim().replace(/\/+$/, '');
    if (clean && !/^https?:\/\//i.test(clean)) {
      clean = `https://${clean}`;
    }
    return clean;
  },

  getConfig() {
    const raw = (DB.state && DB.state.profile && DB.state.profile.garmin) || {};
    const rtdbUrl = this.normalizeUrl(raw.rtdbUrl || '');
    const pairKey = typeof raw.pairKey === 'string' ? raw.pairKey.trim() : '';
    return {
      rtdbUrl,
      pairKey,
      configured: Boolean(rtdbUrl && pairKey)
    };
  },

  isConfigured() {
    return this.getConfig().configured;
  },

  buildEndpoint(path) {
    const { rtdbUrl, pairKey, configured } = this.getConfig();
    if (!configured) return null;
    const cleanPath = String(path || '').replace(/^\/+/, '');
    return `${rtdbUrl}/garmin_bridge/${encodeURIComponent(pairKey)}/${cleanPath}.json`;
  },

  async testConnection() {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      showToast('Inserisci URL Realtime Database e pairKey');
      return false;
    }
    if (!navigator.onLine) {
      showToast('Sei offline: impossibile testare la connessione');
      return false;
    }
    try {
      const res = await fetch(this.buildEndpoint('pending'), {
        method: 'GET',
        cache: 'no-store'
      });
      if (!res.ok) {
        showToast(`Errore connessione Bridge (HTTP ${res.status})`);
        return false;
      }
      const data = await res.json();
      showToast(data ? 'Connessione Garmin Bridge OK! (Giornata in coda)' : 'Connessione Garmin Bridge OK!');
      return true;
    } catch (err) {
      console.error('Errore test Garmin Bridge:', err);
      showToast('Errore di rete verso Firebase RTDB');
      return false;
    }
  },

  _convertSessionToWorkout(session, sid) {
    const tsRaw = Number(session.ts);
    const tsMs = Number.isFinite(tsRaw) && tsRaw > 0
      ? (tsRaw > 1e12 ? tsRaw : tsRaw * 1000)
      : Date.now();
    const d = new Date(tsMs);
    const validDate = isNaN(d.getTime()) ? new Date() : d;
    const dateKey = `${validDate.getFullYear()}-${String(validDate.getMonth() + 1).padStart(2, '0')}-${String(validDate.getDate()).padStart(2, '0')}`;

    const scheda = (DB.state.schede || []).find(sc => sc.id === session.schId);
    const day = scheda && (scheda.giorni || []).find(dy => dy.id === session.dayId);
    const tags = day && Array.isArray(day.tags) ? [...day.tags] : [];

    let totalVolume = 0;
    let totalSets = 0;

    const esercizi = (Array.isArray(session.ex) ? session.ex : []).map(ex => {
      const sets = (Array.isArray(ex.sets) ? ex.sets : []).map(st => {
        const peso = parseFloat(st.w) || 0;
        const reps = parseInt(st.r, 10) || 0;
        totalVolume += peso * reps;
        totalSets += 1;
        return {
          peso,
          reps,
          rpe: null,
          completed: true
        };
      });

      return {
        exerciseId: ex.id || '',
        nome: ex.n || 'Esercizio',
        gruppo: ex.g || 'Altro',
        tecnica: ex.t || 'Serie Classica',
        recupero: Math.max(0, parseInt(ex.rec, 10) || 90),
        note: '',
        sets
      };
    });

    const toPosIntOrNull = (v) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
    };

    return {
      id: DB.uid('wrk'),
      schedaId: session.schId || '',
      schedaNome: session.sch || (scheda ? scheda.nome : 'Garmin Forerunner 255'),
      categoria: DB.normalizeCategory(session.cat),
      dayId: session.dayId || '',
      dayNome: session.day || (day ? day.nome : 'Allenamento Garmin'),
      tags,
      date: validDate.toISOString(),
      dateKey,
      durationSec: Math.max(0, parseInt(session.dur, 10) || 0),
      warmupSec: Math.max(0, parseInt(session.warm, 10) || 0),
      stretchSec: Math.max(0, parseInt(session.str, 10) || 0),
      totalVolume: Math.round(totalVolume),
      totalSets,
      feedback: '',
      source: 'garmin',
      garminSessionId: sid,
      avgHr: toPosIntOrNull(session.avgHr),
      maxHr: toPosIntOrNull(session.maxHr),
      calories: toPosIntOrNull(session.cal),
      esercizi
    };
  },

  async checkCompletedWorkouts(silent = true) {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      if (!silent) showToast('Configura URL RTDB e pairKey prima di sincronizzare');
      return 0;
    }
    if (!navigator.onLine) {
      if (!silent) showToast('Sei offline: impossibile controllare il Garmin Bridge');
      return 0;
    }
    if (this._checking) return 0;

    this._checking = true;
    try {
      const completedUrl = this.buildEndpoint('completed');
      const res = await fetch(completedUrl, { method: 'GET', cache: 'no-store' });
      if (!res.ok) {
        if (!silent) showToast(`Errore lettura Garmin Bridge (HTTP ${res.status})`);
        return 0;
      }

      const data = await res.json();
      if (!data || typeof data !== 'object') {
        if (!silent) showToast('Nessun nuovo allenamento dal Garmin');
        return 0;
      }

      const entries = (!Array.isArray(data) && data.sid && Array.isArray(data.ex))
        ? [[null, data]]
        : Object.entries(data);

      const importedDays = [];
      const keysToDelete = [];

      entries.forEach(([key, session]) => {
        if (!session || typeof session !== 'object') return;
        const sid = String(session.sid || key || '').trim();
        if (!sid) return;

        const exists = DB.state.workouts.some(w => w.garminSessionId === sid);
        if (!exists) {
          const workoutRecord = this._convertSessionToWorkout(session, sid);
          DB.state.workouts.push(workoutRecord);
          importedDays.push(workoutRecord.dayNome);
        }
        keysToDelete.push(key);
      });

      if (importedDays.length > 0) {
        DB.save();
        if (typeof SchedeManager !== 'undefined') SchedeManager.renderHome();
        if (typeof AtletaManager !== 'undefined') AtletaManager.render();
      }

      for (const key of keysToDelete) {
        const delUrl = key === null
          ? completedUrl
          : this.buildEndpoint(`completed/${encodeURIComponent(key)}`);
        try {
          const delRes = await fetch(delUrl, { method: 'DELETE' });
          if (!delRes.ok) {
            console.warn('DELETE Garmin Bridge non riuscito per', key, delRes.status);
          }
        } catch (delErr) {
          console.warn('Errore DELETE Garmin Bridge per', key, delErr);
        }
      }

      if (importedDays.length === 1) {
        showToast(`Importato dal Garmin: ${importedDays[0]}`);
      } else if (importedDays.length > 1) {
        showToast(`Importati ${importedDays.length} allenamenti dal Garmin`);
      } else if (!silent) {
        showToast('Nessun nuovo allenamento dal Garmin');
      }

      return importedDays.length;
    } catch (err) {
      console.error('Errore checkGarminCompletedWorkouts:', err);
      if (!silent) showToast('Errore di rete dal Garmin Bridge');
      return 0;
    } finally {
      this._checking = false;
    }
  }
};

async function checkGarminCompletedWorkouts(silent = true) {
  return GarminBridge.checkCompletedWorkouts(silent);
}