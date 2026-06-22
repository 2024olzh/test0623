/**
 * ==========================================================================
 * CLASSROOM CUSTOMIZABLE MOLE GAME - GAMEPLAY LOGIC UTILITIES
 * ==========================================================================
 */

// --- PROCEDURAL AUDIO SYNTHESIZER ---
class SfxManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  // Safe lazy initializer for web audio context
  init() {
    if (!this.ctx) {
      try {
        const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtxClass();
      } catch (err) {
        console.warn("Browser does not support Web Audio API", err);
      }
    }
    // Resume context if suspended (browser security restriction)
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Synthesize primitive retro sound tones
  playTone(freq, type, duration, slideToFreq = null) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();

      osc.type = type; // 'sine', 'square', 'triangle', 'sawtooth'
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      
      if (slideToFreq) {
        osc.frequency.exponentialRampToValueAtTime(slideToFreq, this.ctx.currentTime + duration);
      }

      // Smooth volume attack and decay to prevent popping noise
      gainNode.gain.setValueAtTime(0.18, this.ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) {
      console.warn("Error synthesizing audio tone", e);
    }
  }

  // Sound effects library
  playCorrect() {
    // Elegant high-pitched bubble pop sound
    this.playTone(523.25, 'sine', 0.15, 1046.50); // C5 to C6 pop
  }

  playIncorrect() {
    // Warning buzz low hum sound
    this.playTone(180, 'sawtooth', 0.35, 90); // 180Hz down to 90Hz buzz
  }

  playTick() {
    // Quick tick reminder for critical seconds
    this.playTone(880, 'sine', 0.05);
  }

  playStart() {
    // Uplifting scale to initiate game
    this.playTone(261.63, 'triangle', 0.12, 392.00); // C4 to G4
    setTimeout(() => this.playTone(392.00, 'triangle', 0.12, 523.25), 120); // G4 to C5
  }

  playFanfare() {
    if (this.muted) return;
    this.init();
    // Triumphant ascending square wave scale for victories
    const notes = [
      { f: 261.63, d: 0.08 }, // C4
      { f: 329.63, d: 0.08 }, // E4
      { f: 392.00, d: 0.08 }, // G4
      { f: 523.25, d: 0.12 }, // C5
      { f: 392.00, d: 0.08 }, // G4
      { f: 523.25, d: 0.25 }  // C5 sustain
    ];
    let offset = 0;
    notes.forEach(note => {
      setTimeout(() => {
        this.playTone(note.f, 'triangle', note.d);
      }, offset);
      offset += note.d * 1050; // offset in ms
    });
  }

  playGameOver() {
    if (this.muted) return;
    this.init();
    // Sad cartoonish fall scale for finishing
    const notes = [
      { f: 392.00, d: 0.15 }, // G4
      { f: 349.23, d: 0.15 }, // F4
      { f: 311.13, d: 0.15 }, // Eb4
      { f: 246.94, d: 0.35 }  // B3 drop
    ];
    let offset = 0;
    notes.forEach(note => {
      setTimeout(() => {
        this.playTone(note.f, 'sine', note.d);
      }, offset);
      offset += note.d * 1050;
    });
  }
}

// Instance of the sound engine
const sfx = new SfxManager();


// --- EDUCATIONAL VOCAB PRESSETS ---
const WORD_PRESETS = {
  fruits: {
    correct: "사과, 바나나, 딸기, 포도, 수박, 오렌지, 멜론, 참외, 복숭아, 파인애플, 토마토, 자두, 체리, 블루베리, 망고, 감",
    wrong: "연필, 지우개, 공책, 지갑, 프라이팬, 시계, 의자, 컴퓨터, 가방, 냄비, 가위, 우산, 양말, 청소기, 자전거, 안경"
  },
  animals: {
    correct: "사자, 호랑이, 코끼리, 여우, 토끼, 다람쥐, 판다, 기린, 곰, 펭귄, 돼지, 고양이, 강아지, 돌고래, 사슴, 얼룩말, 늑대",
    wrong: "소나무, 선인장, 참나무, 단풍나무, 장미, 백합, 안개꽃, 책상, 침대, 냉장고, 스마트폰, 컵, 선풍기, 우산, 양말"
  },
  english: {
    correct: "Apple, Banana, Strawberry, Grape, Watermelon, Melon, Cherry, Orange, Peach, Pineapple, Mango",
    wrong: "Pencil, Eraser, Notebook, Ruler, Desk, Chair, Backpack, Scissors, Clock, Computer, Pencil Case"
  },
  custom: {
    correct: "",
    wrong: ""
  }
};


// --- GAME CONTROLLER ENGINE STATE ---
class GameController {
  constructor() {
    // Primary active game properties
    this.isPlaying = false;
    this.score = 0;
    this.gameTimeTotal = 30; // selected duration
    this.timeLeft = 30;
    this.difficulty = 'normal'; // speed selection
    this.timerIntervalId = null;
    this.spawnTimerId = null;
    this.lastTickTime = 0;

    // Word lists configuration
    this.correctWordsList = [];
    this.wrongWordsList = [];

    // Tracks which indices are active
    this.activeMoles = {}; // index -> { word, isTarget, autoDownTimeoutId, element, status: 'up'|'hit'|'down' }
    
    // Learning statistics logs (Pedagogical Metrics)
    this.stats = {
      correctHit: new Set(),
      correctMissed: new Set(),
      wrongHit: new Set()
    };
  }

  // Pick suitable parameters based on vocabulary selection & difficulty
  getSpeedConfig() {
    switch (this.difficulty) {
      case 'easy':
        return { spawnInterval: 1400, showDuration: 2500, maxMolesUp: 2 };
      case 'hard':
        return { spawnInterval: 750, showDuration: 1300, maxMolesUp: 4 };
      case 'chaos':
        return { spawnInterval: 500, showDuration: 950, maxMolesUp: 5 };
      case 'normal':
      default:
        return { spawnInterval: 1000, showDuration: 1800, maxMolesUp: 3 };
    }
  }

  // Setup game data and reset board state variables
  prepare(correctRaw, wrongRaw, durationSec, speedMode) {
    this.isPlaying = false;
    this.score = 0;
    this.gameTimeTotal = parseInt(durationSec, 10) || 30;
    this.timeLeft = this.gameTimeTotal;
    this.difficulty = speedMode;

    // Parse textareas to separate terms safely
    this.correctWordsList = correctRaw.split(/[,|\n]+/)
      .map(w => w.trim())
      .filter(w => w.length > 0);
      
    this.wrongWordsList = wrongRaw.split(/[,|\n]+/)
      .map(w => w.trim())
      .filter(w => w.length > 0);

    // Reset records
    this.activeMoles = {};
    this.stats.correctHit.clear();
    this.stats.correctMissed.clear();
    this.stats.wrongHit.clear();
  }

  // Start actual game active loops
  start() {
    this.isPlaying = true;
    sfx.playStart();
    
    // UI elements sync
    this.updateScoreDisplay();
    this.updateTimerUI();

    // Spawn loop and timer loop
    this.lastTickTime = Date.now();
    this.startCountdownTimer();
    this.scheduleMoleSpawning();
  }

  // Accurate animation frame countdown timer
  startCountdownTimer() {
    const tick = () => {
      if (!this.isPlaying) return;

      const now = Date.now();
      const elapsed = (now - this.lastTickTime) / 1000;
      this.lastTickTime = now;

      // Decrement remaining time
      const oldTime = Math.ceil(this.timeLeft);
      this.timeLeft -= elapsed;
      const newTime = Math.ceil(this.timeLeft);

      // Play soft tick-tock alert when under 5 seconds remaining
      if (this.timeLeft <= 5 && newTime !== oldTime && this.timeLeft > 0) {
        sfx.playTick();
      }

      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.updateTimerUI();
        this.endGame();
      } else {
        this.updateTimerUI();
        this.timerIntervalId = requestAnimationFrame(tick);
      }
    };

    this.lastTickTime = Date.now();
    this.timerIntervalId = requestAnimationFrame(tick);
  }

  // Dynamic progressive scheduling of mole pops
  scheduleMoleSpawning() {
    if (!this.isPlaying) return;

    const config = this.getSpeedConfig();
    
    const triggerSpawn = () => {
      if (!this.isPlaying) return;

      this.spawnSingleMole();
      
      // Calculate random jitter for spawning pattern to look natural
      const jitter = (Math.random() * 0.4 + 0.8); // 80% to 120% speed fluctuation
      const nextDelay = config.spawnInterval * jitter;
      
      this.spawnTimerId = setTimeout(triggerSpawn, nextDelay);
    };

    this.spawnTimerId = setTimeout(triggerSpawn, config.spawnInterval);
  }

  // Logic to spawn a single mole in a vacant hole
  spawnSingleMole() {
    const config = this.getSpeedConfig();
    const activeKeys = Object.keys(this.activeMoles);
    
    // Enforce limits on simultaneous moles on screen
    if (activeKeys.length >= config.maxMolesUp) return;

    // Filter list of fully empty holes (indices 0 to 8)
    const vacantHoles = [];
    for (let i = 0; i < 9; i++) {
        if (!this.activeMoles[i]) {
            vacantHoles.push(i);
        }
    }

    if (vacantHoles.length === 0) return;

    // Pick random vacant hole
    const pickedHoleIndex = vacantHoles[Math.floor(Math.random() * vacantHoles.length)];

    // Decide if it should be a correct word or incorrect word (52% correct, 48% wrong roughly)
    const isTarget = Math.random() < 0.52;
    let pickedWord = "";

    if (isTarget && this.correctWordsList.length > 0) {
      pickedWord = this.correctWordsList[Math.floor(Math.random() * this.correctWordsList.length)];
    } else if (!isTarget && this.wrongWordsList.length > 0) {
      pickedWord = this.wrongWordsList[Math.floor(Math.random() * this.wrongWordsList.length)];
    } else {
      // Fallback if one list is dry
      const combined = [...this.correctWordsList, ...this.wrongWordsList];
      if (combined.length === 0) return; // safety check
      pickedWord = combined[Math.floor(Math.random() * combined.length)];
    }

    // Set auto-decay timeout
    const timeoutId = setTimeout(() => {
      this.slideMoleDown(pickedHoleIndex, false);
    }, config.showDuration);

    // Track active mole state
    this.activeMoles[pickedHoleIndex] = {
      word: pickedWord,
      isTarget: isTarget,
      autoDownTimeoutId: timeoutId,
      status: 'up'
    };

    // Update mole HTML Node view
    this.renderMoleState(pickedHoleIndex, pickedWord, true);
  }

  // Handle slide down behavior
  slideMoleDown(holeIndex, isWhacked = false) {
    const moleState = this.activeMoles[holeIndex];
    if (!moleState) return;

    // If it was a target word (correct) and slid back down untouched without whacking, log as missed!
    if (moleState.isTarget && !isWhacked && moleState.status === 'up') {
      this.stats.correctMissed.add(moleState.word);
    }

    // Clear auto down timer safety
    clearTimeout(moleState.autoDownTimeoutId);

    const holeNode = document.querySelector(`.mole-hole-wrapper[data-hole="${holeIndex}"]`);
    if (holeNode) {
      const moleNode = holeNode.querySelector('.mole');
      if (moleNode) {
        moleNode.classList.remove('pop-up');
        // Let slide-down transition complete (280ms) before deleting from tracking register
        setTimeout(() => {
          moleNode.classList.remove('hit');
          delete this.activeMoles[holeIndex];
        }, 280);
      }
    }
  }

  // Whack Click Handler
  whack(holeIndex) {
    if (!this.isPlaying) return;

    const moleState = this.activeMoles[holeIndex];
    // Can only whack moles that are fully popped up and alive
    if (!moleState || moleState.status !== 'up') return;

    moleState.status = 'hit';
    const holeNode = document.querySelector(`.mole-hole-wrapper[data-hole="${holeIndex}"]`);
    const moleNode = holeNode ? holeNode.querySelector('.mole') : null;

    if (moleState.isTarget) {
      // 1. Success Whack
      sfx.playCorrect();
      this.score += 10;
      
      // Update visual records
      this.stats.correctHit.add(moleState.word);

      if (moleNode) {
        moleNode.classList.add('hit');
        this.triggerSparkleBurst(holeNode);
      }
      this.triggerFloatingScore(holeIndex, "+10", "text-emerald-500");
    } else {
      // 2. Mistake / Avoid Whack
      sfx.playIncorrect();
      this.score = Math.max(0, this.score - 10); // score cannot slide below zero in standard class games
      
      // Update visual records
      this.stats.wrongHit.add(moleState.word);

      if (moleNode) {
        moleNode.classList.add('shake-error');
        // Remove shake class to allow repetitions
        setTimeout(() => {
          moleNode.classList.remove('shake-error');
        }, 360);
      }
      this.triggerFloatingScore(holeIndex, "-10", "text-rose-500");
    }

    this.updateScoreDisplay();

    // Immediately slide down after a small delay to see Whack state (150ms)
    setTimeout(() => {
      this.slideMoleDown(holeIndex, true);
    }, 150);
  }

  // Draw or hide mole physically in DOM elements
  renderMoleState(holeIndex, word, popped) {
    const holeNode = document.querySelector(`.mole-hole-wrapper[data-hole="${holeIndex}"]`);
    if (!holeNode) return;

    const moleNode = holeNode.querySelector('.mole');
    const wordTextNode = holeNode.querySelector('.word-text');

    if (popped) {
      wordTextNode.textContent = word;
      moleNode.classList.add('pop-up');
    }
  }

  // Flash rating text and pulse scores in dashboard
  updateScoreDisplay() {
    const scoreTextNode = document.getElementById('game-score');
    if (scoreTextNode) {
      scoreTextNode.textContent = String(this.score).padStart(4, '0');
      
      // Trigger kinetic scale up bounce
      scoreTextNode.parentElement.classList.remove('score-pulse');
      void scoreTextNode.offsetWidth; // force redraw trigger
      scoreTextNode.parentElement.classList.add('score-pulse');
    }
  }

  // Render Time count & decrement width ratio of green timer bar
  updateTimerUI() {
    const txtTimer = document.getElementById('txt-timer');
    const barProgress = document.getElementById('bar-timer-progress');
    
    if (txtTimer) {
      txtTimer.textContent = `${this.timeLeft.toFixed(2)}초`;
    }

    if (barProgress) {
      const percentage = (this.timeLeft / this.gameTimeTotal) * 100;
      barProgress.style.width = `${percentage}%`;

      // Visual progress warning: change bar color at thresholds
      if (percentage <= 25) {
        barProgress.className = "bg-gradient-to-r from-rose-500 to-red-600 h-full transition-all duration-100";
        if (txtTimer) {
            txtTimer.className = "text-rose-600 text-sm font-mono font-black animate-pulse";
        }
      } else if (percentage <= 50) {
        barProgress.className = "bg-gradient-to-r from-amber-500 to-rose-400 h-full transition-all duration-100";
        if (txtTimer) {
            txtTimer.className = "text-amber-600 text-sm font-mono font-bold";
        }
      } else {
        barProgress.className = "bg-gradient-to-r from-emerald-500 to-emerald-400 h-full transition-all duration-100";
        if (txtTimer) {
            txtTimer.className = "text-slate-800 text-sm font-mono font-bold";
        }
      }
    }
  }

  // Floating text +10/-10 that shoots up
  triggerFloatingScore(holeIndex, text, colorClass) {
    const layer = document.getElementById('floating-scores-layer');
    const holeNode = document.querySelector(`.mole-hole-wrapper[data-hole="${holeIndex}"]`);
    if (!layer || !holeNode) return;

    // Get exact center of targeted hole bounding box
    const layerRect = layer.getBoundingClientRect();
    const holeRect = holeNode.getBoundingClientRect();

    const posX = (holeRect.left + holeRect.width / 2) - layerRect.left;
    const posY = (holeRect.top + holeRect.height / 3) - layerRect.top;

    const span = document.createElement('span');
    span.className = `floating-score ${colorClass}`;
    span.textContent = text;
    span.style.left = `${posX}px`;
    span.style.top = `${posY}px`;

    layer.appendChild(span);

    // Remove element completely after animation duration (950ms)
    setTimeout(() => {
      span.remove();
    }, 950);
  }

  // Success sparkle blast particle effect
  triggerSparkleBurst(holeNode) {
    const layer = document.getElementById('floating-scores-layer');
    if (!layer || !holeNode) return;

    const layerRect = layer.getBoundingClientRect();
    const holeRect = holeNode.getBoundingClientRect();

    const pX = (holeRect.left + holeRect.width / 2) - layerRect.left;
    const pY = (holeRect.top + holeRect.height / 2) - layerRect.top;

    const colors = ['bg-amber-400', 'bg-emerald-400', 'bg-yellow-300', 'bg-teal-400'];

    for (let i = 0; i < 8; i++) {
      const particle = document.createElement('div');
      const randomCol = colors[Math.floor(Math.random() * colors.length)];
      
      const pxSize = Math.floor(Math.random() * 8 + 6);
      particle.className = `sparkle-hit ${randomCol}`;
      particle.style.width = `${pxSize}px`;
      particle.style.height = `${pxSize}px`;
      particle.style.left = `${pX}px`;
      particle.style.top = `${pY}px`;
      
      // Random vectors
      const angle = Math.random() * Math.PI * 2;
      const velocity = Math.random() * 80 + 40;
      
      particle.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * velocity}px, ${Math.sin(angle) * velocity}px) scale(0)`, opacity: 0 }
      ], {
        duration: 500,
        easing: 'ease-out',
        fill: 'forwards'
      });

      layer.appendChild(particle);

      setTimeout(() => particle.remove(), 550);
    }
  }

  // End game gracefully and collect report cards
  endGame() {
    this.isPlaying = false;
    cancelAnimationFrame(this.timerIntervalId);
    clearTimeout(this.spawnTimerId);

    // Pull down remaining moles immediately
    for (let key in this.activeMoles) {
      this.slideMoleDown(key, false);
    }

    sfx.playGameOver();

    // Stagger presentation of result screen (wait 600ms for smooth cinematic feel)
    setTimeout(() => {
        this.renderResultScreen();
    }, 600);
  }

  // Populate dynamic cards in Review Panel
  renderResultScreen() {
    // Hide game display / Show result report
    switchScreen('screen-result');

    // Score count
    const scoreNode = document.getElementById('result-score');
    if (scoreNode) scoreNode.textContent = this.score;

    // Set custom verdict / teacher evaluation
    const verdictNode = document.getElementById('result-verdict');
    if (verdictNode) {
      if (this.score >= 150) {
        verdictNode.className = "mt-2.5 px-4 py-1 bg-emerald-100 border border-emerald-200 rounded-full text-xs font-extrabold text-emerald-800";
        verdictNode.innerHTML = "🥇 <b>최강 두더지 마스터!</b> 어휘의 신 등극! 완벽한 순발력이네요!";
      } else if (this.score >= 85) {
        verdictNode.className = "mt-2.5 px-4 py-1 bg-amber-100 border border-amber-200 rounded-full text-xs font-extrabold text-amber-800";
        verdictNode.innerHTML = "🥈 <b>어휘 탐정!</b> 사물과 개념을 아주 잘 구분하고 있습니다!";
      } else {
        verdictNode.className = "mt-2.5 px-4 py-1 bg-rose-100 border border-rose-200 rounded-full text-xs font-extrabold text-rose-800";
        verdictNode.innerHTML = "🥉 <b>꼬마 꿈나무!</b> 조급해하지 말고 하나씩 천천히 집중해 봐요!";
      }
    }

    // Dynamic Lists inside report grids
    const hitCorrectEl = document.getElementById('stats-correct-hit');
    const missCorrectEl = document.getElementById('stats-correct-miss');
    const hitWrongEl = document.getElementById('stats-wrong-hit');

    // 1. Correct Hit list
    hitCorrectEl.innerHTML = "";
    if (this.stats.correctHit.size > 0) {
      this.stats.correctHit.forEach(w => {
        hitCorrectEl.appendChild(createBadgeNode(w, "bg-emerald-50 text-emerald-700 border-emerald-300"));
      });
    } else {
      hitCorrectEl.innerHTML = "<span class='text-slate-400 font-normal italic'>성공한 단어가 없습니다.</span>";
    }

    // 2. Missed targets list
    missCorrectEl.innerHTML = "";
    // Filter actual misses that were NEVER whacked successfuly
    const actualMissed = [...this.stats.correctMissed].filter(w => !this.stats.correctHit.has(w));
    if (actualMissed.length > 0) {
      actualMissed.forEach(w => {
        missCorrectEl.appendChild(createBadgeNode(w, "bg-amber-50 text-amber-700 border-amber-300"));
      });
    } else {
      missCorrectEl.innerHTML = "<span class='text-slate-400 font-normal italic'>선생님, 놓친 단어가 하나도 없어요! 최고!</span>";
    }

    // 3. Mistakes clicked
    hitWrongEl.innerHTML = "";
    if (this.stats.wrongHit.size > 0) {
      this.stats.wrongHit.forEach(w => {
        hitWrongEl.appendChild(createBadgeNode(w, "bg-rose-50 text-rose-700 border-rose-300"));
      });
    } else {
      hitWrongEl.innerHTML = "<span class='text-slate-400 font-normal italic'>완전무결! 감점 오답을 한 번도 누르지 않았습니다.</span>";
    }

    // Trigger Lucide on final report nodes
    lucide.createIcons();
  }
}

// Global Game Controller State Instance
const game = new GameController();


// --- HELPER ELEMENT CREATOR ---
function createBadgeNode(text, colorClasses) {
  const span = document.createElement('span');
  span.className = `px-2.5 py-1 text-xs font-extrabold border rounded-lg ${colorClasses} inline-block animate-pulse duration-1000`;
  span.textContent = text;
  return span;
}


// --- WEB PAGE CONTROLS INTERACTIVE LAYER ---

// Global Screen Switcher helper
function switchScreen(screenId) {
  const lobby = document.getElementById('screen-lobby');
  const board = document.getElementById('screen-game');
  const result = document.getElementById('screen-result');

  lobby.classList.add('hidden');
  board.classList.add('hidden');
  result.classList.add('hidden');

  document.getElementById(screenId).classList.remove('hidden');
}

// Bind everything after DOM resolves
document.addEventListener('DOMContentLoaded', () => {
  // Lucide loader override
  lucide.createIcons();

  // Primary HTML DOM Hooks
  const txtWordsCorrect = document.getElementById('words-correct');
  const txtWordsWrong = document.getElementById('words-wrong');
  const selDuration = document.getElementById('game-duration');
  const selDifficulty = document.getElementById('game-difficulty');
  const btnStart = document.getElementById('btn-start-game');
  const lobbyValidation = document.getElementById('lobby-validation-msg');

  // Load Fruit Presets initial selection
  loadPreset('fruits');

  // Set preset event handlers
  document.querySelectorAll('.btn-preset').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const presetName = btn.getAttribute('data-preset');
      
      // Update active border state
      document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active-preset'));
      btn.classList.add('active-preset');
      
      loadPreset(presetName);
      sfx.playTick();
    });
  });

  // Action: Launch Match!
  btnStart.addEventListener('click', () => {
    const rawCorrect = txtWordsCorrect.value;
    const rawWrong = txtWordsWrong.value;
    const duration = selDuration.value;
    const difficulty = selDifficulty.value;

    // Validate inputs
    const tempCorrect = rawCorrect.split(/[,|\n]+/).filter(w => w.trim());
    const tempWrong = rawWrong.split(/[,|\n]+/).filter(w => w.trim());

    if (tempCorrect.length === 0 || tempWrong.length === 0) {
      lobbyValidation.classList.remove('hidden');
      setTimeout(() => {
        lobbyValidation.classList.add('hidden');
      }, 3500);
      sfx.playIncorrect();
      return;
    }

    // Prepare game state
    game.prepare(rawCorrect, rawWrong, duration, difficulty);

    // Dynamic Hint box in active board
    const hintsCorrectNode = document.getElementById('hints-correct');
    const hintsWrongNode = document.getElementById('hints-wrong');

    hintsCorrectNode.innerHTML = game.correctWordsList.slice(0, 8).map(w => `<span class="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-200">#${w}</span>`).join(' ');
    if (game.correctWordsList.length > 8) {
      hintsCorrectNode.innerHTML += ` <span class="bg-slate-100 text-slate-500 px-1 py-0.5 rounded text-[10px]">+${game.correctWordsList.length - 8}</span>`;
    }

    hintsWrongNode.innerHTML = game.wrongWordsList.slice(0, 8).map(w => `<span class="bg-rose-100 text-rose-800 px-1.5 py-0.5 rounded border border-rose-250">#${w}</span>`).join(' ');
    if (game.wrongWordsList.length > 8) {
      hintsWrongNode.innerHTML += ` <span class="bg-slate-100 text-slate-500 px-1 py-0.5 rounded text-[10px]">+${game.wrongWordsList.length - 8}</span>`;
    }

    // Switch screen with effects & launch
    switchScreen('screen-game');
    game.start();
  });

  // Moles Hit triggers binding via grid delegation to prevent event loss on changes
  const moleGrid = document.getElementById('mole-grid');
  moleGrid.addEventListener('click', (e) => {
    // Find nearest ancestor wrapper
    const wrapper = e.target.closest('.mole-hole-wrapper');
    if (!wrapper) return;

    const holeIndex = parseInt(wrapper.getAttribute('data-hole'), 10);
    game.whack(holeIndex);
  });

  // Play Again trigger (uses same config)
  document.getElementById('btn-replay').addEventListener('click', () => {
    game.prepare(
        txtWordsCorrect.value,
        txtWordsWrong.value,
        selDuration.value,
        selDifficulty.value
    );
    switchScreen('screen-game');
    game.start();
  });

  // Return to setup settings
  document.getElementById('btn-to-lobby').addEventListener('click', () => {
    switchScreen('screen-lobby');
    sfx.playTick();
  });

  // Escape / Quit game early trigger
  document.getElementById('btn-quit-game').addEventListener('click', () => {
    if (confirm("정말 게임을 포기하고 처음 화면으로 탈출하시겠습니까? (기록은 사라집니다)")) {
      game.isPlaying = false;
      cancelAnimationFrame(game.timerIntervalId);
      clearTimeout(game.spawnTimerId);
      // clean board
      for (let k in game.activeMoles) {
        game.slideMoleDown(k, false);
      }
      switchScreen('screen-lobby');
      sfx.playIncorrect();
    }
  });

  // Master Sound controls toggle click trigger
  document.getElementById('btn-sound-toggle').addEventListener('click', () => {
    sfx.muted = !sfx.muted;
    const soundIconNode = document.getElementById('icon-sound');
    const btnNode = document.getElementById('btn-sound-toggle');
    
    // Play test note to instantly resume context
    if (!sfx.muted) {
      sfx.init();
      sfx.playTone(660, 'sine', 0.1);
      soundIconNode.setAttribute('data-lucide', 'volume-2');
      soundIconNode.className = "w-4 h-4 text-emerald-600";
      btnNode.className = "p-2 bg-slate-100 hover:bg-slate-200 text-slate-650 rounded-xl cursor-pointer shadow-sm border border-slate-200/50 scale-105 active:scale-95 transition-all";
    } else {
      soundIconNode.setAttribute('data-lucide', 'volume-x');
      soundIconNode.className = "w-4 h-4 text-rose-500";
      btnNode.className = "p-2 bg-rose-50 hover:bg-rose-100 text-rose-550 rounded-xl cursor-pointer shadow-sm border border-rose-200/50 active:scale-95 transition-all";
    }

    lucide.createIcons();
  });

  // Functions supporting loading preset
  function loadPreset(key) {
    const data = WORD_PRESETS[key];
    if (data) {
      txtWordsCorrect.value = data.correct;
      txtWordsWrong.value = data.wrong;
    }
  }
});
