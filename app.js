(() => {
  'use strict';

  const MAP_DATA = window.AFRICA_MAP_DATA;
  const COUNTRIES = window.AFRICA_COUNTRIES;
  const REGIONS = window.AFRICA_REGIONS;

  const COUNTRY_BY_ISO = Object.fromEntries(COUNTRIES.map((c) => [c.iso, c]));
  const STORAGE_KEY = 'afrika_trainer_v1';

  // ==================== PERSISTENCE ====================
  function loadSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { learned: [], bestScores: {}, soundOn: true };
      const parsed = JSON.parse(raw);
      return {
        learned: Array.isArray(parsed.learned) ? parsed.learned : [],
        bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
        soundOn: typeof parsed.soundOn === 'boolean' ? parsed.soundOn : true,
      };
    } catch {
      return { learned: [], bestScores: {}, soundOn: true };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          learned: [...state.learned],
          bestScores: state.bestScores,
          soundOn: state.soundOn,
        })
      );
    } catch {
      // Ignore storage quota / private mode errors
    }
  }

  // ==================== AUDIO (WEB AUDIO API) ====================
  let audioCtx = null;
  function playTone(kind) {
    if (!state.soundOn) return;
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return;
      if (!audioCtx) audioCtx = new AudioContextCtor();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (kind === 'ok') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.12);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);
      } else if (kind === 'wrong') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.21);
      } else if (kind === 'win') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          const o = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, now + i * 0.09);
          g.gain.setValueAtTime(0.09, now + i * 0.09);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.25);
          o.connect(g);
          g.connect(audioCtx.destination);
          o.start(now + i * 0.09);
          o.stop(now + i * 0.09 + 0.26);
        });
      }
    } catch {
      // Fail silently if audio blocked
    }
  }

  // ==================== STATE ====================
  const saved = loadSaved();
  const state = {
    stage: 'learn', // 'learn' | 'test'
    soundOn: saved.soundOn,
    learned: new Set(saved.learned),
    bestScores: saved.bestScores,

    // Learn state
    learnTab: 'list', // 'list' | 'cards'
    learnRegion: 'Alle',
    showNames: true,
    showCapitals: false,
    revealMode: false,
    selectedIso: null,

    // Flashcard state
    fcQueue: [],
    fcIndex: 0,
    fcRevealed: false,
    fcTotalInitial: 0,

    // Test state
    testMode: 'map-country', // 'map-country' | 'map-capital' | 'capital-quiz'
    testRegion: 'Alle',
    cqStyle: 'mc', // 'mc' | 'type'
    cqAwaitingNext: false,
    quiz: null,

    // Zoom & Pan state
    zoom: 1,
    panX: 0,
    panY: 0,
  };

  // ==================== DOM REFS ====================
  const $ = (id) => document.getElementById(id);
  const dom = {
    tabLearn: $('tab-learn'),
    tabTest: $('tab-test'),
    learnedCount: $('learned-count'),
    btnSound: $('btn-sound'),

    mapBanner: $('map-banner'),
    mapWrapper: $('map-wrapper'),
    svg: $('africa-svg'),
    mapViewport: $('map-viewport'),
    layerBackdrop: $('layer-backdrop'),
    layerActive: $('layer-active'),
    layerLabels: $('layer-labels'),
    mapToast: $('map-toast'),
    zoomIn: $('zoom-in'),
    zoomOut: $('zoom-out'),
    zoomReset: $('zoom-reset'),
    legendLearn: $('legend-learn'),
    legendTest: $('legend-test'),

    // Summary overlay
    summaryOverlay: $('summary-overlay'),
    summaryTrophy: $('summary-trophy'),
    summaryTitle: $('summary-title'),
    summarySubtitle: $('summary-subtitle'),
    summaryAccuracy: $('summary-accuracy'),
    summaryTime: $('summary-time'),
    summaryBest: $('summary-best'),
    summaryBreakdown: $('summary-breakdown'),
    summaryMistakesWrap: $('summary-mistakes-wrap'),
    summaryMistakesList: $('summary-mistakes-list'),
    btnRetryMistakes: $('btn-retry-mistakes'),
    btnRetryAll: $('btn-retry-all'),
    btnBackLearn: $('btn-back-learn'),

    // Learn sidebar
    panelLearn: $('panel-learn'),
    subtabList: $('subtab-list'),
    subtabCards: $('subtab-cards'),
    learnRegions: $('learn-regions'),
    toggleNames: $('toggle-names'),
    toggleCapitals: $('toggle-capitals'),
    toggleReveal: $('toggle-reveal'),
    selectedCountryCard: $('selected-country-card'),
    learnListView: $('learn-list-view'),
    countryList: $('country-list'),
    learnCardsView: $('learn-cards-view'),
    fcCounter: $('fc-counter'),
    fcShuffle: $('fc-shuffle'),
    flashcardBox: $('flashcard-box'),
    fcFront: $('fc-front'),
    fcBack: $('fc-back'),
    fcRevealBtn: $('fc-reveal-btn'),
    fcName: $('fc-name'),
    fcCapital: $('fc-capital'),
    fcCapitalNote: $('fc-capital-note'),
    fcRegion: $('fc-region'),
    fcHint: $('fc-hint'),
    fcAgainBtn: $('fc-again-btn'),
    fcKnowBtn: $('fc-know-btn'),
    fcDone: $('fc-done'),
    fcRestart: $('fc-restart'),
    fcGoTest: $('fc-go-test'),
    btnReadyTest: $('btn-ready-test'),

    // Test sidebar
    panelTest: $('panel-test'),
    testModeSelector: $('test-mode-selector'),
    testRegions: $('test-regions'),
    btnRestartQuiz: $('btn-restart-quiz'),
    statProgress: $('stat-progress'),
    statAccuracy: $('stat-accuracy'),
    statTime: $('stat-time'),
    statStreak: $('stat-streak'),

    capitalQuizBox: $('capital-quiz-box'),
    cqStyleMc: $('cq-style-mc'),
    cqStyleType: $('cq-style-type'),
    cqCountryName: $('cq-country-name'),
    cqMcWrap: $('cq-mc-wrap'),
    cqTypeForm: $('cq-type-form'),
    cqTypeInput: $('cq-type-input'),
    cqSubmitBtn: $('cq-submit-btn'),
    cqSkipBtn: $('cq-skip-btn'),
    cqFeedback: $('cq-feedback'),

    mapQuizHelper: $('map-quiz-helper'),
    helperInstruction: $('helper-instruction'),
    btnHint: $('btn-hint'),
    btnShowAnswer: $('btn-show-answer'),
    helperHintText: $('helper-hint-text'),
    solvedLog: $('solved-log'),
  };

  // ==================== HELPERS ====================
  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getCountriesByRegion(regionId) {
    if (!regionId || regionId === 'Alle') return COUNTRIES.slice();
    return COUNTRIES.filter((c) => c.region === regionId);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[’'`´-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isCapitalMatch(input, country) {
    const norm = normalizeText(input);
    if (!norm) return false;
    const normCompact = norm.replace(/\s+/g, '');
    const candidates = [country.capital, ...(country.acceptedCapitals || [])];
    return candidates.some((cand) => {
      const nc = normalizeText(cand);
      return nc === norm || nc.replace(/\s+/g, '') === normCompact;
    });
  }

  let toastTimer = null;
  function showToast(text, kind = 'info', duration = 1700) {
    clearTimeout(toastTimer);
    dom.mapToast.textContent = text;
    dom.mapToast.className = `map-toast toast-${kind}`;
    toastTimer = setTimeout(() => {
      dom.mapToast.classList.add('hidden');
    }, duration);
  }

  function updateMasteryUI() {
    dom.learnedCount.textContent = String(state.learned.size);
  }

  function updateSoundUI() {
    dom.btnSound.textContent = state.soundOn ? '🔊' : '🔇';
    dom.btnSound.title = state.soundOn ? 'Ton ausschalten' : 'Ton einschalten';
  }

  // ==================== SVG MAP RENDERING ====================
  const pathByIso = {};

  function initMap() {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    dom.svg.setAttribute('viewBox', MAP_DATA.viewBox);

    // 1. Backdrop African territories
    const backdropFrag = document.createDocumentFragment();
    for (const item of MAP_DATA.backdrop) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', item.d);
      path.setAttribute('class', 'country-backdrop');
      backdropFrag.appendChild(path);
    }
    dom.layerBackdrop.appendChild(backdropFrag);

    // 2. Active 24 countries
    const activeFrag = document.createDocumentFragment();
    for (const country of COUNTRIES) {
      const geo = MAP_DATA.active[country.iso];
      if (!geo) continue;
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', geo.d);
      path.setAttribute('class', 'country-active');
      path.dataset.iso = country.iso;
      path.setAttribute('tabindex', '0');
      path.setAttribute('aria-label', country.name);
      path.addEventListener('click', () => onCountryClick(country.iso));
      path.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onCountryClick(country.iso);
        }
      });
      pathByIso[country.iso] = path;
      activeFrag.appendChild(path);
    }
    dom.layerActive.appendChild(activeFrag);
  }

  function applyZoomTransform() {
    const cx = 400;
    const cy = 420;
    const tx = cx * (1 - state.zoom) + state.panX;
    const ty = cy * (1 - state.zoom) + state.panY;
    dom.mapViewport.setAttribute('transform', `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${state.zoom.toFixed(2)})`);
  }

  function resetZoom() {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    applyZoomTransform();
  }

  function initZoomPan() {
    dom.zoomIn.addEventListener('click', () => {
      state.zoom = Math.min(2.8, state.zoom * 1.25);
      applyZoomTransform();
    });
    dom.zoomOut.addEventListener('click', () => {
      state.zoom = Math.max(1, state.zoom / 1.25);
      if (state.zoom === 1) {
        state.panX = 0;
        state.panY = 0;
      }
      applyZoomTransform();
    });
    dom.zoomReset.addEventListener('click', resetZoom);

    // Drag to pan when zoomed in
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startPanX = 0;
    let startPanY = 0;

    dom.mapWrapper.addEventListener('pointerdown', (e) => {
      if (state.zoom <= 1) return;
      if (e.target.closest('button')) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startPanX = state.panX;
      startPanY = state.panY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = dom.svg.getBoundingClientRect();
      const scale = 800 / Math.max(rect.width, 1);
      state.panX = Math.max(-320, Math.min(320, startPanX + (e.clientX - startX) * scale));
      state.panY = Math.max(-320, Math.min(320, startPanY + (e.clientY - startY) * scale));
      applyZoomTransform();
    });

    window.addEventListener('pointerup', () => {
      dragging = false;
    });
  }

  function renderMapLabels() {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    dom.layerLabels.innerHTML = '';

    const frag = document.createDocumentFragment();
    const showInLearn = state.stage === 'learn' && state.learnTab === 'list' && !state.revealMode;
    const showSelectedReveal = state.stage === 'learn' && state.learnTab === 'list' && state.revealMode && state.selectedIso;
    const showFlashcardBack = state.stage === 'learn' && state.learnTab === 'cards' && state.fcRevealed && state.fcQueue[state.fcIndex];

    for (const country of COUNTRIES) {
      const geo = MAP_DATA.active[country.iso];
      if (!geo) continue;

      let showName = false;
      let showCap = false;
      let dimmed = false;

      if (showInLearn) {
        showName = state.showNames;
        showCap = state.showCapitals;
        dimmed = state.learnRegion !== 'Alle' && country.region !== state.learnRegion;
      } else if (showSelectedReveal && country.iso === state.selectedIso) {
        showName = true;
        showCap = true;
      } else if (showFlashcardBack && country.iso === state.fcQueue[state.fcIndex]) {
        showName = true;
        showCap = true;
      } else if (state.stage === 'test' && state.quiz && state.quiz.solved[country.iso]) {
        // Show solved label on map in test mode (Seterra style!)
        showName = true;
        showCap = state.testMode !== 'map-country';
      }

      if (!showName && !showCap) continue;

      const g = document.createElementNS(SVG_NS, 'g');
      if (dimmed) g.setAttribute('class', 'map-label-dimmed');

      if (showName && showCap) {
        const t1 = document.createElementNS(SVG_NS, 'text');
        t1.setAttribute('x', geo.labelX);
        t1.setAttribute('y', geo.labelY - 5);
        t1.setAttribute('class', 'map-label-name');
        t1.textContent = country.name;
        g.appendChild(t1);

        const t2 = document.createElementNS(SVG_NS, 'text');
        t2.setAttribute('x', geo.labelX);
        t2.setAttribute('y', geo.labelY + 7);
        t2.setAttribute('class', 'map-label-capital');
        t2.textContent = country.capital;
        g.appendChild(t2);
      } else if (showName) {
        const t1 = document.createElementNS(SVG_NS, 'text');
        t1.setAttribute('x', geo.labelX);
        t1.setAttribute('y', geo.labelY);
        t1.setAttribute('class', 'map-label-name');
        t1.textContent = country.name;
        g.appendChild(t1);
      } else if (showCap) {
        const t2 = document.createElementNS(SVG_NS, 'text');
        t2.setAttribute('x', geo.labelX);
        t2.setAttribute('y', geo.labelY);
        t2.setAttribute('class', 'map-label-capital');
        t2.textContent = country.capital;
        g.appendChild(t2);
      }

      frag.appendChild(g);
    }

    dom.layerLabels.appendChild(frag);
  }

  function renderMapStyles() {
    for (const country of COUNTRIES) {
      const path = pathByIso[country.iso];
      if (!path) continue;
      path.className.baseVal = 'country-active';

      if (state.stage === 'learn') {
        const inRegion = state.learnRegion === 'Alle' || country.region === state.learnRegion;
        if (!inRegion) {
          path.classList.add('dimmed');
        }
        if (state.learnTab === 'cards') {
          const currentFcIso = state.fcQueue[state.fcIndex];
          if (currentFcIso && country.iso === currentFcIso) {
            path.classList.add('flashcard-target');
          }
        } else if (state.selectedIso === country.iso) {
          path.classList.add('selected');
        }
      } else if (state.stage === 'test' && state.quiz) {
        const q = state.quiz;
        const inPool = q.poolSet.has(country.iso);
        if (!inPool) {
          path.classList.add('dimmed');
        }
        const solvedGrade = q.solved[country.iso];
        if (solvedGrade) {
          path.classList.add(`solved-${solvedGrade}`);
        } else if (q.currentIso === country.iso) {
          if (state.testMode === 'capital-quiz') {
            path.classList.add('flashcard-target');
          } else if (q.hintPulsing) {
            path.classList.add('pulse-hint');
          }
        }
      }
    }

    renderMapLabels();
  }

  // ==================== REGION PILLS ====================
  function renderRegionPills(container, activeRegion, onSelect) {
    container.innerHTML = '';
    for (const reg of REGIONS) {
      const count = getCountriesByRegion(reg.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `region-pill${activeRegion === reg.id ? ' active' : ''}`;
      btn.textContent = `${reg.label} (${count})`;
      btn.addEventListener('click', () => onSelect(reg.id));
      container.appendChild(btn);
    }
  }

  // ==================== STAGE SWITCHING ====================
  function setStage(stage) {
    state.stage = stage;
    dom.tabLearn.classList.toggle('active', stage === 'learn');
    dom.tabTest.classList.toggle('active', stage === 'test');
    dom.panelLearn.classList.toggle('hidden', stage !== 'learn');
    dom.panelTest.classList.toggle('hidden', stage !== 'test');
    dom.legendLearn.classList.toggle('hidden', stage !== 'learn');
    dom.legendTest.classList.toggle('hidden', stage !== 'test');
    dom.summaryOverlay.classList.add('hidden');

    if (stage === 'learn') {
      stopQuizTimer();
      renderLearnUI();
    } else {
      startQuiz(state.testRegion);
    }
  }

  // ==================== LEARN MODE ====================
  function renderLearnBanner() {
    if (state.learnTab === 'cards') {
      const iso = state.fcQueue[state.fcIndex];
      const total = state.fcQueue.length;
      dom.mapBanner.innerHTML = iso
        ? `<div class="banner-prompt">
             <span class="banner-label">Lernkarten-Modus:</span>
             <span class="banner-target">${state.fcRevealed ? `${COUNTRY_BY_ISO[iso].name} — ${COUNTRY_BY_ISO[iso].capital}` : 'Welches Land leuchtet gelb?'}</span>
           </div>
           <span class="banner-sub">Noch ${total - state.fcIndex} Karten</span>`
        : `<div class="banner-prompt">
             <span class="banner-target">Alle Lernkarten geschafft! 🎉</span>
           </div>`;
      return;
    }

    if (state.revealMode) {
      dom.mapBanner.innerHTML = `
        <div class="banner-prompt">
          <span class="banner-label">Aufdecken-Modus:</span>
          <span class="banner-target">Klicke ein grünes Land zum Aufdecken</span>
        </div>
        <span class="banner-sub">Prüfe dich erst selbst, bevor du klickst!</span>`;
    } else {
      dom.mapBanner.innerHTML = `
        <div class="banner-prompt">
          <span class="banner-label">Lernmodus:</span>
          <span class="banner-target">Präge dir Lage &amp; Hauptstädte ein</span>
        </div>
        <span class="banner-sub">Klicke ein Land für Merkhilfe &amp; Details</span>`;
    }
  }

  function renderSelectedCard() {
    if (state.learnTab !== 'list' || !state.selectedIso) {
      dom.selectedCountryCard.classList.add('hidden');
      return;
    }
    const c = COUNTRY_BY_ISO[state.selectedIso];
    if (!c) {
      dom.selectedCountryCard.classList.add('hidden');
      return;
    }
    const isLearned = state.learned.has(c.iso);
    dom.selectedCountryCard.classList.remove('hidden');
    dom.selectedCountryCard.innerHTML = `
      <div class="info-card-top">
        <div>
          <div class="info-card-name">${c.name}${c.fullName !== c.name ? ` <span style="font-weight:500;font-size:0.82rem;color:#475569">(${c.fullName})</span>` : ''}</div>
          <div class="info-card-cap">Hauptstadt: ${c.capital}</div>
          ${c.capitalNote ? `<div class="info-card-note">${c.capitalNote}</div>` : ''}
        </div>
        <button id="card-learned-btn" class="learned-toggle${isLearned ? ' is-learned' : ''}" type="button">
          ${isLearned ? '✓ Gelernt' : 'Als gelernt'}
        </button>
      </div>
      <p class="info-card-hint">💡 ${c.hint}</p>
    `;

    const btn = document.getElementById('card-learned-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        toggleLearned(c.iso);
        renderSelectedCard();
        renderCountryList();
      });
    }
  }

  function toggleLearned(iso) {
    if (state.learned.has(iso)) {
      state.learned.delete(iso);
    } else {
      state.learned.add(iso);
      playTone('ok');
    }
    saveState();
    updateMasteryUI();
  }

  function renderCountryList() {
    const list = getCountriesByRegion(state.learnRegion);
    dom.countryList.innerHTML = '';

    for (const c of list) {
      const li = document.createElement('li');
      li.className = `country-row${state.selectedIso === c.iso ? ' selected' : ''}`;

      const main = document.createElement('div');
      main.className = 'country-row-main';
      main.innerHTML = `
        <span class="country-row-name">${c.name}</span>
        <span class="country-row-sub">${c.capital} · ${c.region}</span>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      const learned = state.learned.has(c.iso);
      btn.className = `learned-toggle${learned ? ' is-learned' : ''}`;
      btn.textContent = learned ? '✓ Gelernt' : 'Lernen';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleLearned(c.iso);
        renderCountryList();
        renderSelectedCard();
      });

      li.addEventListener('click', () => {
        state.selectedIso = state.selectedIso === c.iso ? null : c.iso;
        renderSelectedCard();
        renderCountryList();
        renderMapStyles();
      });

      li.appendChild(main);
      li.appendChild(btn);
      dom.countryList.appendChild(li);
    }
  }

  // ==================== FLASHCARDS ====================
  function initFlashcards() {
    const list = getCountriesByRegion(state.learnRegion);
    state.fcQueue = shuffle(list.map((c) => c.iso));
    state.fcIndex = 0;
    state.fcRevealed = false;
    state.fcTotalInitial = state.fcQueue.length;
    renderFlashcardUI();
  }

  function renderFlashcardUI() {
    const hasCard = state.fcIndex < state.fcQueue.length;
    dom.flashcardBox.classList.toggle('hidden', !hasCard);
    dom.fcDone.classList.toggle('hidden', hasCard);

    if (!hasCard) {
      dom.fcCounter.textContent = 'Alle Karten erledigt!';
      renderLearnBanner();
      renderMapStyles();
      return;
    }

    const iso = state.fcQueue[state.fcIndex];
    const c = COUNTRY_BY_ISO[iso];
    dom.fcCounter.textContent = `Karte ${state.fcIndex + 1} / ${state.fcQueue.length}`;

    dom.fcFront.classList.toggle('hidden', state.fcRevealed);
    dom.fcBack.classList.toggle('hidden', !state.fcRevealed);

    if (state.fcRevealed) {
      dom.fcName.textContent = c.name;
      dom.fcCapital.textContent = c.capital;
      if (c.capitalNote) {
        dom.fcCapitalNote.textContent = c.capitalNote;
        dom.fcCapitalNote.classList.remove('hidden');
      } else {
        dom.fcCapitalNote.classList.add('hidden');
      }
      dom.fcRegion.textContent = c.region;
      dom.fcHint.textContent = `💡 ${c.hint}`;
    }

    renderLearnBanner();
    renderMapStyles();
  }

  function renderLearnUI() {
    dom.subtabList.classList.toggle('active', state.learnTab === 'list');
    dom.subtabCards.classList.toggle('active', state.learnTab === 'cards');
    dom.learnListView.classList.toggle('hidden', state.learnTab !== 'list');
    dom.learnCardsView.classList.toggle('hidden', state.learnTab !== 'cards');

    renderRegionPills(dom.learnRegions, state.learnRegion, (regionId) => {
      state.learnRegion = regionId;
      if (state.learnTab === 'cards') {
        initFlashcards();
      } else {
        renderLearnUI();
      }
    });

    if (state.learnTab === 'list') {
      renderSelectedCard();
      renderCountryList();
      renderLearnBanner();
      renderMapStyles();
    } else {
      if (state.fcQueue.length === 0) {
        initFlashcards();
      } else {
        renderFlashcardUI();
      }
    }
  }

  // ==================== TEST MODE ====================
  let quizTimerHandle = null;

  function stopQuizTimer() {
    if (quizTimerHandle) {
      clearInterval(quizTimerHandle);
      quizTimerHandle = null;
    }
  }

  function startQuizTimer() {
    stopQuizTimer();
    quizTimerHandle = setInterval(() => {
      if (!state.quiz || state.quiz.finished) return;
      state.quiz.elapsedSec = Math.floor((Date.now() - state.quiz.startedAt) / 1000);
      dom.statTime.textContent = formatTime(state.quiz.elapsedSec);
    }, 500);
  }

  function startQuiz(regionId, customIsos = null) {
    state.testRegion = regionId;
    const poolCountries = customIsos
      ? customIsos.map((iso) => COUNTRY_BY_ISO[iso]).filter(Boolean)
      : getCountriesByRegion(regionId);

    const queue = shuffle(poolCountries.map((c) => c.iso));
    state.quiz = {
      pool: poolCountries.map((c) => c.iso),
      poolSet: new Set(poolCountries.map((c) => c.iso)),
      queue,
      currentIndex: 0,
      currentIso: queue[0] || null,
      attemptsForCurrent: 0,
      hintPulsing: false,
      usedRevealForCurrent: false,
      solved: {}, // iso -> grade (1,2,3,4)
      solvedHistory: [], // { iso, grade }
      totalAttempts: 0,
      totalCorrect: 0,
      streak: 0,
      startedAt: Date.now(),
      elapsedSec: 0,
      finished: false,
      isMistakeRetry: Boolean(customIsos),
    };

    state.cqAwaitingNext = false;
    dom.summaryOverlay.classList.add('hidden');
    dom.helperHintText.classList.add('hidden');
    dom.cqFeedback.classList.add('hidden');

    renderTestControls();
    renderQuizState();
    startQuizTimer();
  }

  function renderTestControls() {
    // Mode buttons
    dom.testModeSelector.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.testmode === state.testMode);
    });

    // Region pills
    renderRegionPills(dom.testRegions, state.testRegion, (regionId) => {
      startQuiz(regionId);
    });

    const isCapQuiz = state.testMode === 'capital-quiz';
    dom.capitalQuizBox.classList.toggle('hidden', !isCapQuiz);
    dom.mapQuizHelper.classList.toggle('hidden', isCapQuiz);

    dom.cqStyleMc.classList.toggle('active', state.cqStyle === 'mc');
    dom.cqStyleType.classList.toggle('active', state.cqStyle === 'type');
    dom.cqMcWrap.classList.toggle('hidden', state.cqStyle !== 'mc');
    dom.cqTypeForm.classList.toggle('hidden', state.cqStyle !== 'type');
  }

  function renderTestBanner() {
    const q = state.quiz;
    if (!q || !q.currentIso) {
      dom.mapBanner.innerHTML = `<div class="banner-prompt"><span class="banner-target">Runde abgeschlossen!</span></div>`;
      return;
    }

    const c = COUNTRY_BY_ISO[q.currentIso];
    if (state.testMode === 'map-country') {
      dom.mapBanner.innerHTML = `
        <div class="banner-prompt">
          <span class="banner-label">Klicke auf:</span>
          <span class="banner-target">${c.name}</span>
        </div>
        <span class="banner-sub">${q.currentIndex + 1} von ${q.queue.length}</span>`;
    } else if (state.testMode === 'map-capital') {
      dom.mapBanner.innerHTML = `
        <div class="banner-prompt">
          <span class="banner-label">Wo liegt die Hauptstadt:</span>
          <span class="banner-target">${c.capital}</span>
        </div>
        <span class="banner-sub">${q.currentIndex + 1} von ${q.queue.length}</span>`;
    } else {
      dom.mapBanner.innerHTML = `
        <div class="banner-prompt">
          <span class="banner-label">Hauptstadt gesucht für:</span>
          <span class="banner-target">${c.name}</span>
        </div>
        <span class="banner-sub">Das markierte Land leuchtet gelb</span>`;
    }
  }

  function renderStats() {
    const q = state.quiz;
    if (!q) return;
    const solvedCount = Object.keys(q.solved).length;
    dom.statProgress.textContent = `${solvedCount} / ${q.queue.length}`;
    const acc = q.totalAttempts > 0 ? Math.round((q.totalCorrect / q.totalAttempts) * 100) : 100;
    dom.statAccuracy.textContent = `${acc}%`;
    dom.statTime.textContent = formatTime(q.elapsedSec);
    dom.statStreak.textContent = `🔥 ${q.streak}`;
  }

  function renderSolvedLog() {
    const q = state.quiz;
    dom.solvedLog.innerHTML = '';
    if (!q || q.solvedHistory.length === 0) {
      dom.solvedLog.innerHTML = '<li class="solved-empty">Noch kein Land gelöst – leg los!</li>';
      return;
    }

    const recent = q.solvedHistory.slice(-8).reverse();
    const labels = { 1: '1. Versuch', 2: '2. Versuch', 3: '3. Versuch', 4: 'Geübt' };
    for (const entry of recent) {
      const c = COUNTRY_BY_ISO[entry.iso];
      const li = document.createElement('li');
      li.className = 'solved-item';
      li.innerHTML = `
        <span><strong>${c.name}</strong> <span style="color:#64748b">(${c.capital})</span></span>
        <span class="solved-badge badge-try${entry.grade}">${labels[entry.grade]}</span>
      `;
      dom.solvedLog.appendChild(li);
    }
  }

  function renderCapitalQuizQuestion() {
    const q = state.quiz;
    if (!q || !q.currentIso || state.testMode !== 'capital-quiz') return;

    const target = COUNTRY_BY_ISO[q.currentIso];
    dom.cqCountryName.textContent = target.name;
    dom.cqFeedback.classList.add('hidden');
    state.cqAwaitingNext = false;

    if (state.cqStyle === 'mc') {
      const distractors = shuffle(COUNTRIES.filter((c) => c.iso !== target.iso)).slice(0, 3);
      const options = shuffle([target, ...distractors]);
      dom.cqMcWrap.innerHTML = '';
      options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cq-option-btn';
        btn.dataset.iso = opt.iso;
        btn.innerHTML = `<span class="opt-key">${idx + 1}</span><span>${opt.capital}</span>`;
        btn.addEventListener('click', () => handleCapitalMcAnswer(opt.iso, btn));
        dom.cqMcWrap.appendChild(btn);
      });
    } else {
      dom.cqTypeInput.value = '';
      dom.cqTypeInput.disabled = false;
      dom.cqSubmitBtn.textContent = 'Prüfen';
      dom.cqSkipBtn.disabled = false;
      setTimeout(() => dom.cqTypeInput.focus(), 20);
    }
  }

  function renderQuizState() {
    renderTestBanner();
    renderStats();
    renderSolvedLog();
    renderMapStyles();
    if (state.testMode === 'capital-quiz') {
      renderCapitalQuizQuestion();
    }
  }

  function advanceQuiz(grade) {
    const q = state.quiz;
    const iso = q.currentIso;
    q.solved[iso] = grade;
    q.solvedHistory.push({ iso, grade });
    q.currentIndex += 1;
    q.attemptsForCurrent = 0;
    q.hintPulsing = false;
    q.usedRevealForCurrent = false;
    dom.helperHintText.classList.add('hidden');

    if (q.currentIndex >= q.queue.length) {
      q.currentIso = null;
      q.finished = true;
      stopQuizTimer();
      renderStats();
      renderSolvedLog();
      renderMapStyles();
      showSummary();
    } else {
      q.currentIso = q.queue[q.currentIndex];
      renderQuizState();
    }
  }

  function handleMapQuizClick(clickedIso) {
    const q = state.quiz;
    if (!q || q.finished || !q.currentIso) return;
    if (state.testMode === 'capital-quiz') return;
    if (!q.poolSet.has(clickedIso)) return;
    if (q.solved[clickedIso]) {
      const c = COUNTRY_BY_ISO[clickedIso];
      showToast(`Bereits gelöst: ${c.name} (${c.capital})`, 'info', 1300);
      return;
    }

    q.totalAttempts += 1;
    const target = COUNTRY_BY_ISO[q.currentIso];

    if (clickedIso === q.currentIso) {
      q.totalCorrect += 1;
      const grade = q.usedRevealForCurrent
        ? 4
        : Math.min(4, q.attemptsForCurrent + 1);
      if (grade === 1) {
        q.streak += 1;
      } else {
        q.streak = 0;
      }
      playTone('ok');
      const okMsg =
        state.testMode === 'map-capital'
          ? `✓ Richtig! ${target.name} – ${target.capital}`
          : `✓ Richtig: ${target.name}!`;
      showToast(okMsg, 'ok', 1300);
      advanceQuiz(grade);
    } else {
      q.attemptsForCurrent += 1;
      q.streak = 0;
      playTone('wrong');

      const clicked = COUNTRY_BY_ISO[clickedIso];
      const wrongPath = pathByIso[clickedIso];
      if (wrongPath) {
        wrongPath.classList.add('wrong-flash');
        setTimeout(() => wrongPath.classList.remove('wrong-flash'), 420);
      }

      const msg =
        state.testMode === 'map-capital'
          ? `Das war ${clicked.name} (${clicked.capital})`
          : `Das war ${clicked.name}`;
      showToast(msg, 'wrong', 1650);

      if (q.attemptsForCurrent >= 3 && !q.hintPulsing) {
        q.hintPulsing = true;
        renderMapStyles();
      }
      renderStats();
    }
  }

  function handleCapitalMcAnswer(selectedIso, clickedBtn) {
    const q = state.quiz;
    if (!q || q.finished || !q.currentIso || state.cqAwaitingNext) return;
    const target = COUNTRY_BY_ISO[q.currentIso];
    q.totalAttempts += 1;

    if (selectedIso === q.currentIso) {
      q.totalCorrect += 1;
      const grade = Math.min(4, q.attemptsForCurrent + 1);
      q.streak = grade === 1 ? q.streak + 1 : 0;
      playTone('ok');
      clickedBtn.classList.add('opt-correct');
      dom.cqMcWrap.querySelectorAll('button').forEach((b) => (b.disabled = true));
      dom.cqFeedback.className = 'cq-feedback fb-ok';
      dom.cqFeedback.textContent = `✓ Richtig! ${target.name} → ${target.capital}${target.capitalNote ? ` (${target.capitalNote})` : ''}`;
      dom.cqFeedback.classList.remove('hidden');
      state.cqAwaitingNext = true;
      renderStats();
      setTimeout(() => advanceQuiz(grade), 700);
    } else {
      q.attemptsForCurrent += 1;
      q.streak = 0;
      playTone('wrong');
      clickedBtn.classList.add('opt-wrong');
      clickedBtn.disabled = true;
      const wrongCountry = COUNTRY_BY_ISO[selectedIso];
      dom.cqFeedback.className = 'cq-feedback fb-wrong';
      dom.cqFeedback.textContent = `Nicht ganz – ${wrongCountry.capital} ist die Hauptstadt von ${wrongCountry.name}.`;
      dom.cqFeedback.classList.remove('hidden');
      renderStats();
    }
  }

  function handleCapitalTypeSubmit(e) {
    e.preventDefault();
    const q = state.quiz;
    if (!q || q.finished || !q.currentIso) return;

    if (state.cqAwaitingNext) {
      advanceQuiz(q._pendingGrade || 4);
      return;
    }

    const raw = dom.cqTypeInput.value.trim();
    if (!raw) return;

    const target = COUNTRY_BY_ISO[q.currentIso];
    q.totalAttempts += 1;

    if (isCapitalMatch(raw, target)) {
      q.totalCorrect += 1;
      const grade = Math.min(4, q.attemptsForCurrent + 1);
      q.streak = grade === 1 ? q.streak + 1 : 0;
      playTone('ok');
      dom.cqFeedback.className = 'cq-feedback fb-ok';
      dom.cqFeedback.textContent = `✓ Richtig! ${target.name} → ${target.capital}${target.capitalNote ? ` (${target.capitalNote})` : ''}`;
      dom.cqFeedback.classList.remove('hidden');
      dom.cqTypeInput.disabled = true;
      dom.cqSkipBtn.disabled = true;
      dom.cqSubmitBtn.textContent = 'Weiter (Enter)';
      q._pendingGrade = grade;
      state.cqAwaitingNext = true;
      renderStats();
      setTimeout(() => {
        if (state.cqAwaitingNext && state.quiz === q && q.currentIso === target.iso) {
          advanceQuiz(grade);
        }
      }, 950);
    } else {
      q.attemptsForCurrent += 1;
      q.streak = 0;
      playTone('wrong');
      dom.cqFeedback.className = 'cq-feedback fb-wrong';
      dom.cqFeedback.textContent = `Falsch – versuch es nochmal oder klicke auf „Auflösen“.`;
      dom.cqFeedback.classList.remove('hidden');
      dom.cqTypeInput.select();
      renderStats();
    }
  }

  function handleCapitalTypeSkip() {
    const q = state.quiz;
    if (!q || q.finished || !q.currentIso || state.cqAwaitingNext) return;
    const target = COUNTRY_BY_ISO[q.currentIso];
    q.totalAttempts += 1;
    q.streak = 0;
    playTone('wrong');
    dom.cqTypeInput.value = target.capital;
    dom.cqTypeInput.disabled = true;
    dom.cqSkipBtn.disabled = true;
    dom.cqSubmitBtn.textContent = 'Weiter (Enter)';
    dom.cqFeedback.className = 'cq-feedback fb-wrong';
    dom.cqFeedback.textContent = `Lösung: ${target.capital}${target.capitalNote ? ` (${target.capitalNote})` : ''}`;
    dom.cqFeedback.classList.remove('hidden');
    q._pendingGrade = 4;
    state.cqAwaitingNext = true;
    renderStats();
    dom.cqSubmitBtn.focus();
  }

  function showSummary() {
    const q = state.quiz;
    const acc = q.totalAttempts > 0 ? Math.round((q.totalCorrect / q.totalAttempts) * 100) : 100;
    const timeStr = formatTime(q.elapsedSec);

    const bestKey = `${state.testMode}:${state.testRegion}`;
    const prevBest = state.bestScores[bestKey];
    let isNewBest = false;
    if (!q.isMistakeRetry) {
      if (!prevBest || acc > prevBest.acc || (acc === prevBest.acc && q.elapsedSec < prevBest.sec)) {
        state.bestScores[bestKey] = { acc, sec: q.elapsedSec };
        saveState();
        isNewBest = true;
      }
    }
    const bestObj = state.bestScores[bestKey];

    playTone('win');

    const g1 = q.solvedHistory.filter((x) => x.grade === 1).length;
    const g23 = q.solvedHistory.filter((x) => x.grade === 2 || x.grade === 3).length;
    const g4 = q.solvedHistory.filter((x) => x.grade === 4).length;
    const mistakes = q.solvedHistory.filter((x) => x.grade > 1).map((x) => x.iso);

    dom.summaryTrophy.textContent = acc >= 90 ? '🏆' : acc >= 70 ? '🌟' : '💪';
    dom.summaryTitle.textContent = acc === 100 ? 'Perfekt! 100% geschafft!' : 'Runde abgeschlossen!';
    dom.summarySubtitle.textContent = isNewBest
      ? 'Neue persönliche Bestleistung in diesem Modus!'
      : `${q.queue.length} Länder getestet (${state.testRegion})`;

    dom.summaryAccuracy.textContent = `${acc}%`;
    dom.summaryTime.textContent = timeStr;
    dom.summaryBest.textContent = bestObj ? `${bestObj.acc}% · ${formatTime(bestObj.sec)}` : `${acc}%`;

    dom.summaryBreakdown.innerHTML = `
      <span>✅ Auf Anhieb: <strong>${g1}</strong></span>
      <span>⚠️ Mit Fehlern: <strong>${g23}</strong></span>
      <span>🔴 Nicht gewusst: <strong>${g4}</strong></span>
    `;

    if (mistakes.length > 0) {
      dom.summaryMistakesWrap.classList.remove('hidden');
      dom.summaryMistakesList.innerHTML = '';
      for (const iso of mistakes) {
        const c = COUNTRY_BY_ISO[iso];
        const li = document.createElement('li');
        li.innerHTML = `<strong>${c.name}</strong><span>${c.capital}</span>`;
        dom.summaryMistakesList.appendChild(li);
      }
      dom.btnRetryMistakes.classList.remove('hidden');
      dom.btnRetryMistakes.textContent = `Nur Fehler üben (${mistakes.length})`;
      dom.btnRetryMistakes.onclick = () => startQuiz(state.testRegion, mistakes);
    } else {
      dom.summaryMistakesWrap.classList.add('hidden');
      dom.btnRetryMistakes.classList.add('hidden');
    }

    dom.summaryOverlay.classList.remove('hidden');
  }

  // ==================== COUNTRY CLICK ROUTER ====================
  function onCountryClick(iso) {
    if (state.stage === 'learn') {
      if (state.learnTab === 'list') {
        state.selectedIso = iso;
        renderSelectedCard();
        renderCountryList();
        renderMapStyles();
        const c = COUNTRY_BY_ISO[iso];
        if (state.revealMode) {
          showToast(`${c.name} — Hauptstadt: ${c.capital}`, 'info', 2200);
        }
      } else if (state.learnTab === 'cards') {
        const currentIso = state.fcQueue[state.fcIndex];
        if (iso === currentIso && !state.fcRevealed) {
          state.fcRevealed = true;
          renderFlashcardUI();
        }
      }
    } else {
      handleMapQuizClick(iso);
    }
  }

  // ==================== EVENT WIRING ====================
  function bindEvents() {
    // Stage tabs
    dom.tabLearn.addEventListener('click', () => setStage('learn'));
    dom.tabTest.addEventListener('click', () => setStage('test'));

    // Sound toggle
    dom.btnSound.addEventListener('click', () => {
      state.soundOn = !state.soundOn;
      saveState();
      updateSoundUI();
    });

    // Learn subtabs
    dom.subtabList.addEventListener('click', () => {
      state.learnTab = 'list';
      renderLearnUI();
    });
    dom.subtabCards.addEventListener('click', () => {
      state.learnTab = 'cards';
      initFlashcards();
      renderLearnUI();
    });

    // Learn toggles
    dom.toggleNames.addEventListener('change', () => {
      state.showNames = dom.toggleNames.checked;
      if (state.showNames) {
        state.revealMode = false;
        dom.toggleReveal.checked = false;
      }
      renderLearnBanner();
      renderMapLabels();
    });
    dom.toggleCapitals.addEventListener('change', () => {
      state.showCapitals = dom.toggleCapitals.checked;
      if (state.showCapitals) {
        state.revealMode = false;
        dom.toggleReveal.checked = false;
      }
      renderLearnBanner();
      renderMapLabels();
    });
    dom.toggleReveal.addEventListener('change', () => {
      state.revealMode = dom.toggleReveal.checked;
      if (state.revealMode) {
        state.selectedIso = null;
        renderSelectedCard();
        renderCountryList();
      }
      renderLearnBanner();
      renderMapStyles();
    });

    // Flashcard controls
    dom.fcShuffle.addEventListener('click', initFlashcards);
    dom.fcRevealBtn.addEventListener('click', () => {
      state.fcRevealed = true;
      renderFlashcardUI();
    });
    dom.fcAgainBtn.addEventListener('click', () => {
      const iso = state.fcQueue[state.fcIndex];
      const insertAt = Math.min(state.fcQueue.length, state.fcIndex + 3);
      state.fcQueue.splice(insertAt, 0, iso);
      state.fcIndex += 1;
      state.fcRevealed = false;
      renderFlashcardUI();
    });
    dom.fcKnowBtn.addEventListener('click', () => {
      const iso = state.fcQueue[state.fcIndex];
      state.learned.add(iso);
      saveState();
      updateMasteryUI();
      playTone('ok');
      state.fcIndex += 1;
      state.fcRevealed = false;
      renderFlashcardUI();
    });
    dom.fcRestart.addEventListener('click', initFlashcards);
    dom.fcGoTest.addEventListener('click', () => {
      state.testRegion = state.learnRegion;
      setStage('test');
    });

    // Ready to test CTA
    dom.btnReadyTest.addEventListener('click', () => {
      state.testRegion = state.learnRegion;
      setStage('test');
    });

    // Test mode buttons
    dom.testModeSelector.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.testMode = btn.dataset.testmode;
        startQuiz(state.testRegion);
      });
    });

    dom.btnRestartQuiz.addEventListener('click', () => startQuiz(state.testRegion));

    // Map Quiz helper buttons
    dom.btnHint.addEventListener('click', () => {
      const q = state.quiz;
      if (!q || !q.currentIso) return;
      const c = COUNTRY_BY_ISO[q.currentIso];
      dom.helperHintText.textContent = `💡 Region: ${c.region} — ${c.hint}`;
      dom.helperHintText.classList.remove('hidden');
    });

    dom.btnShowAnswer.addEventListener('click', () => {
      const q = state.quiz;
      if (!q || !q.currentIso) return;
      q.hintPulsing = true;
      q.usedRevealForCurrent = true;
      q.streak = 0;
      renderMapStyles();
      renderStats();
      showToast('Das gesuchte Land blinkt jetzt auf der Karte!', 'info', 2000);
    });

    // Capitals Quiz style toggle
    dom.cqStyleMc.addEventListener('click', () => {
      state.cqStyle = 'mc';
      renderTestControls();
      renderCapitalQuizQuestion();
    });
    dom.cqStyleType.addEventListener('click', () => {
      state.cqStyle = 'type';
      renderTestControls();
      renderCapitalQuizQuestion();
    });

    dom.cqTypeForm.addEventListener('submit', handleCapitalTypeSubmit);
    dom.cqSkipBtn.addEventListener('click', handleCapitalTypeSkip);

    // Summary buttons
    dom.btnRetryAll.addEventListener('click', () => startQuiz(state.testRegion));
    dom.btnBackLearn.addEventListener('click', () => setStage('learn'));

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }
      if (state.stage === 'learn' && state.learnTab === 'cards') {
        if (e.code === 'Space' && !state.fcRevealed && state.fcIndex < state.fcQueue.length) {
          e.preventDefault();
          state.fcRevealed = true;
          renderFlashcardUI();
        }
      } else if (state.stage === 'test' && state.testMode === 'capital-quiz' && state.cqStyle === 'mc') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          const btn = dom.cqMcWrap.querySelectorAll('button')[idx];
          if (btn && !btn.disabled) btn.click();
        }
      }
    });
  }

  // ==================== BOOT ====================
  initMap();
  initZoomPan();
  bindEvents();
  updateMasteryUI();
  updateSoundUI();
  renderLearnUI();
})();
