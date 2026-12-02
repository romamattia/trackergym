# TrackerGym

**TrackerGym** è una Progressive Web App (PWA) mobile-first in dark mode progettata per tracciare schede di allenamento, sessioni live, progressi atletici, record massimali e misure corporee su smartphone (ottimizzata per iPhone) e desktop.

- **App pubblica (GitHub Pages):** https://romamattia.github.io/trackergym/

---

## Architettura

- **PWA Offline-First:** funziona completamente anche senza connessione grazie a `localStorage` (`trackergym_data_v1` e `trackergym_active_session_v1` per l'autosalvataggio delle sessioni in corso) e al Service Worker (`sw.js`) con strategia network-first e fallback su cache.
- **Sincronizzazione Cloud privata:** integrazione opzionale con **Firebase Authentication** (Email/Password e Google) e **Cloud Firestore** (`/users/{uid}`), con coda offline automatica (`CloudSync`) e risoluzione basata su `updatedAt`.
- **Stack:** HTML5, CSS3 e JavaScript vanilla senza build step né dipendenze esterne oltre all'SDK compat di Firebase.

---

## Mappa dei file

| File | Responsabilità |
| --- | --- |
| `index.html` | Struttura delle viste (`Home`, `Atleta`), barra di navigazione inferiore, contenitori modali e caricamento script Firebase/app. |
| `style.css` | Design system dark mode (rosso `#e52521` / verde `#22c55e`), layout mobile-first, safe area iOS, calendario, modali e schermate live. |
| `data.js` | Modello dati (`DB`), categorie allenamento (`WORKOUT_CATEGORIES`), tecniche, tag muscolari, libreria esercizi, calcolo 1RM (Epley), calcolo % massa grassa (Jackson-Pollock + Siri), storico isolato per categoria, backup JSON e ponte REST `GarminBridge`. |
| `scheda.js` | Gestione CRUD schede multi-giorno con categoria, filtro rapido in Home, tag muscolari, libreria esercizi, configurazione serie/recupero/tecniche (SuperSet/TriSet), flusso "Avvia allenamento" e invio giornata al Garmin. |
| `allenamento.js` | Sessione live completa: Riscaldamento & Mobilità, tracciamento serie (singole, SuperSet, TriSet), riferimento "Ultima volta" isolato per categoria, timer di recupero con avviso audio/vibrazione e annullamento rapido serie, Stretching finale con ritorno agli esercizi, resoconto modificabile inline e autosalvataggio anti-chiusura. |
| `atleta.js` | Sezione Atleta con 3 tab: **Statistiche** (grafici SVG, volume per gruppo, PR separati per categoria), **Storico** (ricerca, calendario mensile multi-categoria, inserimento manuale allenamenti passati, dettaglio/modifica/eliminazione seduta e metriche Garmin), **Misure** (fondamentali, circonferenze, pliche) e **Impostazioni** (Garmin Bridge, backup, reset). |
| `cloud.js` | Configurazione Firebase e motore `CloudSync` per login/registrazione, sync bidirezionale, gestione offline e reset completo locale + cloud. |
| `app.js` | Bootstrap applicazione (`App.init`), avvio sync automatica Garmin Bridge, routing tra viste, menu azione rapida (`+`), binding eventi globali e registrazione Service Worker. |
| `sw.js` | Service Worker per caching degli asset statici (`CACHE_NAME`) e supporto offline; esclude le chiamate esterne verso Firebase. |
| `manifest.json` | Metadati PWA (nome, tema scuro, icona SVG, modalità `standalone` portrait). |

---

## Funzionalità attive

- **Categorie di allenamento indipendenti (`Sala Pesi` e `Padel Atletico`):** badge colorati sulle schede, filtro rapido in Home (`Tutte` / `Sala Pesi` / `Padel Atletico`) e storico/statistiche/timer completamente isolati per categoria (lo stesso esercizio usato in entrambe le categorie non mescola carichi, ripetizioni, note o PR).
- **Schede multi-giorno e libreria esercizi:** creazione e modifica schede, giorni con tag muscolari colorati, libreria precaricata ricercabile per gruppo + aggiunta esercizi personalizzati.
- **Tecniche d'intensità:** supporto a `Serie Classica`, `SuperSet`, `TriSet`, `Dropset`, `Rest-Pause`, `Stripping`, `Piramidale`, `Cluster`.
- **Allenamento Live:**
  - Fase iniziale di **Riscaldamento & Mobilità** con cronometro dedicato.
  - Registrazione serie (Kg, Reps, RPE), aggiunta/rimozione serie live e banner **"Ultima volta"** filtrato sulla categoria della scheda.
  - **Timer di recupero** automatico a fine serie con controlli `-15s` / `+15s` / `Salta recupero`, pulsante discreto **`Annulla serie`** (ferma il timer, toglie la spunta alla serie o round SuperSet/TriSet appena completato mantenendo i dati inseriti e riporta all'esercizio), segnale sonoro/vibrazione e riepilogo "Ultima volta".
  - Fase finale di **Stretching & Mobilità** (con pulsante discreto **`Torna agli esercizi`** per tornare all'ultimo esercizio senza perdere i progressi) e **Resoconto** con durata, volume, riscaldamento, stretching, feedback ed **editor inline per ogni esercizio** (modifica peso, reps, RPE, note tecniche, aggiunta/rimozione serie con aggiornamento in tempo reale di volume e conteggi prima del salvataggio finale).
  - **Autosalvataggio anti-chiusura** su `localStorage` in caso di cambio app o ricaricamento pagina.
- **Sezione Atleta:**
  - **Statistiche:** switch immediato tra `Sala Pesi` e `Padel Atletico`, grafici SVG (Carico max / 1RM stimato), volume per gruppo muscolare (30 gg / Tutto) e classifica PR.
  - **Storico & Calendario:** filtro `Tutti` / `Sala Pesi` / `Padel Atletico`, calendario mensile con codice colore per categoria (e doppio indicatore nello stesso giorno se presenti entrambe), ricerca testuale, dettaglio completo seduta e **modifica allenamenti salvati** (durate, feedback, note tecniche, serie, aggiunta/rimozione singola serie con ricalcolo automatico del volume, preservazione metadati/Garmin e sync su Firestore).
  - **Inserimento manuale:** registrazione di allenamenti passati con categoria ereditata dalla scheda e placeholder precompilati dallo storico della stessa categoria.
  - **Misure corporee e pliche:** massimali fondamentali, circonferenze, 6 pliche antropometriche e stima automatica `% Massa Grassa`.
- **Backup e Reset:** esportazione/ripristino `.json` e azzeramento completo della memoria locale e Cloud.

---

## Garmin Bridge (Forerunner 255)

TrackerGym integra un ponte bidirezionale opzionale verso **Garmin Forerunner 255** basato sulle **REST API di Firebase Realtime Database** tramite `fetch` standard (nessun SDK aggiuntivo e nessuna chiave privata salvata nel repository).

- **Configurazione privata (`Atleta → Impostazioni ⚙ → Garmin Forerunner 255`):**
  - Inserisci l'URL del tuo Realtime Database (normalizzato automaticamente rimuovendo eventuali `/` finali) e la tua chiave privata di abbinamento (`pairKey`).
  - I parametri restano salvati nel profilo utente (`DB.state.profile.garmin`) in `localStorage` e sincronizzati sul tuo account Firestore tramite `CloudSync`.
  - Include i pulsanti **Testa connessione** (`GET .../garmin_bridge/{pairKey}/pending.json`) e **Controlla allenamenti dal Garmin**.
- **Invio giornata al Garmin (`Web App → RTDB`):**
  - Accanto al tasto Play di ogni giorno di una scheda è disponibile l'icona discreta **Invia al Garmin**.
  - Genera un payload JSON compatto (`v`, `id`, `cat`, `schId`, `sch`, `dayId`, `day`, `ex`), espandendo eventuali `SuperSet`/`TriSet` con indice condiviso `grp` e precompilando `w` con l'ultimo peso valido della stessa categoria (`DB.getLastExercisePerformance`), poi lo carica con `PUT` su `/garmin_bridge/{pairKey}/pending.json`.
- **Importazione automatica dal Garmin (`RTDB → Web App`):**
  - All'avvio dell'app (se `rtdbUrl` e `pairKey` sono configurati ed è presente la rete) o manualmente dalle impostazioni, `checkGarminCompletedWorkouts()` legge `/garmin_bridge/{pairKey}/completed.json`.
  - Le nuove sessioni (verificate contro duplicati tramite `garminSessionId === sid`) vengono convertite nel formato standard di `DB.state.workouts` (con volume calcolato, categoria, durata, riscaldamento, stretching ed eventuali `avgHr`, `maxHr`, `calories`), salvate in locale + Firestore e rimosse dal nodo `completed/{key}.json` sul bridge.
  - Nel dettaglio allenamento (`Atleta → Storico`), le sessioni con metriche cardio/calorie mostrano il badge **Garmin** e le card **FC media**, **FC max** e **Calorie**.

---

## Regole operative per modifiche future

1. **Retrocompatibilità obbligatoria:** ogni scheda o allenamento esistente (in `localStorage` o su Firestore) privo dei nuovi campi (es. `categoria`) deve continuare a funzionare senza migrazioni distruttive né perdita di dati (usare sempre `DB.normalizeCategory()` per considerare `'Sala Pesi'` come fallback predefinito).
2. **Cache PWA ad ogni rilascio:** incrementare sempre il numero di versione in `CACHE_NAME` dentro `sw.js` (es. `trackergym-cache-v10`, `v11`, ...) prima del deploy, così iPhone e browser scaricano subito i file aggiornati.
3. **Sicurezza e file locali:** non committare mai file di note o chiavi locali (`*.txt`, come `firebase.txt` già escluso in `.gitignore`).
4. **Documentazione aggiornata:** aggiornare questo `README.md` ogni volta che vengono introdotte nuove funzionalità, categorie o modifiche alla struttura dei file.
