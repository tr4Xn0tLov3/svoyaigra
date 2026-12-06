// Синтезатор звуковых эффектов в стиле телестудии «Своя игра» (Web Audio API)

// Темп песни вечеринки (packs/media/audio/party/oiia-psytrance-synth.mp3): 150 BPM.
const PARTY_BEAT_MS = 400;

class StudioAudio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('si_muted') === '1';
    this.volume = 0.45;
    this.effectAppliedAudio = null;
    this.zeroImpactAudio = null;
    this.zeroChargeAudio = null;
    this.categoryShotAudioPool = [];
    if (typeof Audio !== 'undefined') this.categoryShotAudioPool.push(this._createCategoryShotAudio());
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('si_muted', this.muted ? '1' : '0');
    // Выключили звук посреди вечеринки — песня замолкает; включили — её снова
    // запустит перерисовка экрана (ensurePartyClip).
    if (this.muted) this.stopPartyClip();
    if (!this.muted) {
      this.init();
      this.playTick();
    }
    return this.muted;
  }

  _tone(freq, startOffset, duration, type = 'sine', gainPeak = 0.25, slideTo = null) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + startOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    const peak = gainPeak * this.volume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCellOpen() {
    this._tone(523.25, 0, 0.14, 'triangle', 0.3);     // C5
    this._tone(659.25, 0.07, 0.16, 'triangle', 0.32); // E5
    this._tone(783.99, 0.14, 0.26, 'sine', 0.35);     // G5
  }

  _createCategoryShotAudio() {
    const url = new URL('../packs/media/audio/effects/category-hit.wav', import.meta.url).href;
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.load();
    return audio;
  }

  _playTargetShotToneFallback() {
    this._tone(185, 0, 0.055, 'square', 0.22, 70);
    this._tone(90, 0.035, 0.09, 'sawtooth', 0.14, 42);
  }

  playTargetShot() {
    // Небольшая кинематографичная задержка: вспышка сначала видна, затем приходит резкий звук.
    if (this.muted) return;
    setTimeout(() => {
      if (this.muted) return;
      // Короткий impact из локального SFX-пула, чтобы быстрые выстрелы не обрывали друг друга.
      if (typeof Audio === 'undefined') {
        this._playTargetShotToneFallback();
        return;
      }

      let audio = this.categoryShotAudioPool.find((clip) => clip.paused || clip.ended);
      if (!audio) {
        audio = this._createCategoryShotAudio();
        this.categoryShotAudioPool.push(audio);
      }

      try {
        audio.currentTime = 0;
        audio.volume = Math.min(1, this.volume * 1.35);
        const playback = audio.play();
        if (playback?.catch) playback.catch(() => this._playTargetShotToneFallback());
      } catch (_) {
        this._playTargetShotToneFallback();
      }
    }, 110);
  }

  playBuzzReady() {
    this._tone(880, 0, 0.12, 'sine', 0.22);
    this._tone(1174.66, 0.06, 0.18, 'sine', 0.25);
  }

  playBuzz() {
    this._tone(587.33, 0, 0.12, 'triangle', 0.42);
    this._tone(880, 0.06, 0.28, 'triangle', 0.48);
    this._tone(1174.66, 0.08, 0.26, 'sine', 0.3);
  }

  playFalseStart() {
    this._tone(240, 0, 0.15, 'sawtooth', 0.25, 180);
    this._tone(190, 0.16, 0.22, 'sawtooth', 0.25, 140);
  }

  playCorrect() {
    this._tone(523.25, 0, 0.14, 'triangle', 0.35);
    this._tone(659.25, 0.09, 0.15, 'triangle', 0.35);
    this._tone(783.99, 0.18, 0.18, 'triangle', 0.38);
    this._tone(1046.5, 0.27, 0.42, 'sine', 0.42);
  }

  playWrong() {
    this._tone(311.13, 0, 0.22, 'sawtooth', 0.26, 277.18);
    this._tone(233.08, 0.2, 0.4, 'sawtooth', 0.28, 196.0);
  }

  playCat() {
    // Игривая загадочная музыкальная фраза «Кот в мешке»
    const notes = [440, 523.25, 659.25, 622.25, 659.25, 880];
    const times = [0, 0.11, 0.22, 0.34, 0.46, 0.6];
    notes.forEach((n, idx) => {
      this._tone(n, times[idx], idx === notes.length - 1 ? 0.42 : 0.14, 'triangle', 0.36);
    });
  }

  playAuction() {
    // Торжественная фанфара «Вопрос-аукцион»
    this._tone(392.0, 0, 0.14, 'sawtooth', 0.24);
    this._tone(523.25, 0.12, 0.14, 'sawtooth', 0.26);
    this._tone(659.25, 0.24, 0.16, 'sawtooth', 0.28);
    this._tone(783.99, 0.38, 0.5, 'triangle', 0.4);
    this._tone(523.25, 0.38, 0.5, 'sine', 0.3);
  }

  playNothingPersonal() {
    // Драматичный кинематографичный аккорд «Ничего личного»
    this._tone(146.83, 0, 0.55, 'sawtooth', 0.34, 110.0); // D3 -> A2
    this._tone(220.0, 0.05, 0.48, 'triangle', 0.32);
    this._tone(261.63, 0.12, 0.45, 'triangle', 0.32);
    this._tone(440.0, 0.22, 0.42, 'sine', 0.36, 415.3);
  }

  // Многослойный звук обнуления: три сухих удара точно по вспышкам
  // начала анимации (0 / 0.16 / 0.32 с), затем гул, огонь и второй разряд.
  // Собран из отдельных слоёв, сведён в −14 LUFS.
  playZeroedOut() {
    if (this.muted || typeof Audio === 'undefined') return;
    try {
      if (!this.zeroImpactAudio) {
        const url = new URL('../packs/media/audio/effects/zero-impact-composed.mp3', import.meta.url).href;
        this.zeroImpactAudio = new Audio(url);
        this.zeroImpactAudio.preload = 'auto';
      }
      this.zeroImpactAudio.pause();
      this.zeroImpactAudio.currentTime = 0;
      this.zeroImpactAudio.volume = Math.min(1, this.volume + 0.2);
      this.zeroImpactAudio.play().catch(() => {});
    } catch (_) {}
  }

  // Огненная рамка на карточке жертвы идёт за 0.35 с до взрыва,
  // чтобы удар совпал с появлением полноэкранной анимации.
  playZeroCharge() {
    if (this.muted || typeof Audio === 'undefined') return;
    try {
      if (!this.zeroChargeAudio) {
        const url = new URL('../packs/media/audio/effects/modifiers/nothing-personal-growl.mp3', import.meta.url).href;
        this.zeroChargeAudio = new Audio(url);
        this.zeroChargeAudio.preload = 'auto';
      }
      this.zeroChargeAudio.pause();
      this.zeroChargeAudio.currentTime = 0;
      this.zeroChargeAudio.volume = Math.min(1, this.volume + 0.05);
      this.zeroChargeAudio.play().catch(() => {});
    } catch (_) {}
  }

  playSabotage() {
    // Озорной джингла-аккорд пакости / модификатора
    this._tone(311.13, 0, 0.13, 'square', 0.22);
    this._tone(369.99, 0.11, 0.13, 'square', 0.22);
    this._tone(415.3, 0.22, 0.15, 'square', 0.24);
    this._tone(622.25, 0.35, 0.35, 'triangle', 0.32, 466.16);
  }

  // Каждая пакость звучит по-своему, чтобы игрок узнавал её до того, как
  // увидит картинку. Файлы выровнены по громкости (−16 LUFS).
  playModifierSound(kind) {
    // Песня уже играет (её запустила перерисовка экрана вечеринки) — не перезапускаем.
    if (kind === 'party' && this._partyClip) return;
    // Такт вечеринки отсчитывается от запуска пакости, даже если звук выключен.
    if (kind === 'party') this.partyBeatStart = performance.now();
    if (this.muted || typeof Audio === 'undefined') return;
    const files = {
      mute_player: 'mute-shh.mp3',            // «ш-ш-ш» — рот заклеен
      voice_chipmunk: 'voice-chipmunk.mp3',   // писк бурундука в микрофоне
      shuffler: 'shuffler-shuffle.mp3',       // шелест колоды и переворот карты
      upside_down: 'upside-down-whoosh.mp3',  // свайп-ракета — мир переворачивается
      mud_screen: 'mud-splat.mp3',            // влажный шлепок в стекло
      cursed_mark: 'cursed-mark-trailer.mp3', // нарастание и обрыв — «сейчас будет плохо»
      slot_machine: 'slot-machine.mp3',       // щелчки барабана, остановка и звон монет
      nothing_personal: 'nothing-personal-growl.mp3', // рык: «ничего личного»
      runaway_buzzer: 'runaway-laugh.mp3',    // кнопка ржёт и уворачивается
      score_steal: 'steal-coins.mp3',         // монеты пересыпаются в карман
      inversion: 'modifier-inversion.mp3',    // свип вверх и вниз — мир перевернулся
      not_proven: 'modifier-not-proven.mp3',  // два глухих удара: «не доказали»
      party: 'modifier-party.mp3',            // запасной клип; сама песня вечеринки — PARTY_SONG
      divine_curse: 'modifier-divine-curse.mp3', // низкий гул и нисходящая нота
      swap_scores: 'modifier-swap.mp3'        // два свипа навстречу друг другу
    };
    const file = files[kind];
    if (!file) return;
    try {
      // Вечеринка играет полную песню из packs/media/audio/party (версия в адресе
      // сбрасывает кэш медиа в service worker), остальные — короткие эффекты.
      const url = kind === 'party'
        ? new URL('../packs/media/audio/party/oiia-psytrance-synth.mp3?v=oiia-synth-2', import.meta.url).href
        : new URL(`../packs/media/audio/effects/modifiers/${file}`, import.meta.url).href;
      const clip = new Audio(url);
      clip.volume = Math.min(1, this.volume + 0.12); // эффекты чуть громче музыки
      if (kind === 'party') {
        // Музыка вечеринки повторяется, пока открыт вопрос с ней (см. stopPartyClip).
        this.stopPartyClip();
        clip.loop = true;
        this._partyClip = clip;
        // Песня грузится не мгновенно: такт отсчитываем от реального старта звука,
        // чтобы удары окон совпали с битом.
        clip.addEventListener('playing', () => {
          if (this._partyClip === clip) this.partyBeatStart = performance.now() - clip.currentTime * 1000;
        }, { once: true });
      }
      clip.play().catch(() => {
        // Браузер не дал включить звук без нажатия (игрок ещё ничего не трогал на
        // странице) — запускаем песню при первом касании.
        if (kind === 'party') this._retryPartyOnGesture(clip);
      });
    } catch (_) {}
  }

  // Песня вечеринки должна играть, пока вечеринка на экране. Вызывается при каждой
  // перерисовке: если песни нет (сигнал не дошёл, игрок переподключился, звук
  // только что включили) — запускает её.
  ensurePartyClip() {
    if (this._partyClip) return;
    if (this.muted || typeof Audio === 'undefined') {
      if (this.partyBeatStart == null) this.partyBeatStart = performance.now();
      return;
    }
    this.playModifierSound('party');
  }

  _retryPartyOnGesture(clip) {
    if (typeof window === 'undefined') return;
    const retry = () => {
      window.removeEventListener('pointerdown', retry, true);
      window.removeEventListener('keydown', retry, true);
      if (this._partyClip === clip && clip.paused && !this.muted) clip.play().catch(() => {});
    };
    window.addEventListener('pointerdown', retry, true);
    window.addEventListener('keydown', retry, true);
  }

  // Сетка долей песни вечеринки: 150 BPM (доля 0.4 с). Первая доля — в самом
  // начале файла, длина — ровно 96 долей (38.4 с), поэтому на повторе бит не сбивается. Возвращает миллисекунды от начала такта, фазу внутри
  // доли (0..1) и длину доли.
  partyBeat() {
    if (this.partyBeatStart == null) this.partyBeatStart = performance.now();
    const beatMs = PARTY_BEAT_MS;
    const latencyMs = 50; // задержка вывода звука, чтобы вспышка совпала с ударом
    const ms = performance.now() - this.partyBeatStart - latencyMs;
    const phase = (((ms % beatMs) + beatMs) % beatMs) / beatMs;
    return { ms, phase, beatMs };
  }

  resetPartyBeat() {
    this.partyBeatStart = null;
  }

  stopPartyClip() {
    if (!this._partyClip) return;
    try { this._partyClip.pause(); } catch (_) { /* уже остановлен */ }
    this._partyClip = null;
  }

  // Звук выбора карты веера шулера: переворот из ролика (фрагмент 5.5–7.0 с).
  playShufflerPick() {
    if (this.muted || typeof Audio === 'undefined') return;
    try {
      if (!this.shufflerPickAudio) {
        const url = new URL('../packs/media/audio/effects/modifiers/shuffler-pick.mp3', import.meta.url).href;
        this.shufflerPickAudio = new Audio(url);
        this.shufflerPickAudio.preload = 'auto';
      }
      this.shufflerPickAudio.pause();
      this.shufflerPickAudio.currentTime = 0;
      this.shufflerPickAudio.volume = Math.min(1, this.volume + 0.1);
      this.shufflerPickAudio.play().catch(() => {});
    } catch (_) {}
  }

  playEffectApplied() {
    if (this.muted || typeof Audio === 'undefined') return;
    if (!this.effectAppliedAudio) {
      const url = new URL('../packs/media/audio/effects/faaah.mp3', import.meta.url).href;
      this.effectAppliedAudio = new Audio(url);
      this.effectAppliedAudio.preload = 'auto';
    }
    try {
      this.effectAppliedAudio.pause();
      this.effectAppliedAudio.currentTime = 0;
      this.effectAppliedAudio.volume = this.volume;
      this.effectAppliedAudio.play().catch(() => {});
    } catch (_) {}
  }

  playClownDodge() {
    // Пружинка «Хоба! Мимо!» для убегающей кнопки
    this._tone(280, 0, 0.14, 'sine', 0.34, 780);
    this._tone(520, 0.1, 0.12, 'triangle', 0.28, 960);
  }

  playWipeSqueak() {
    // Скрип протирания запотевшего/грязного стекла
    this._tone(950, 0, 0.07, 'sine', 0.2, 1450);
  }

  playSteal() {
    // Звук кражи монеток «Грабёж / Вампир»
    this._tone(659.25, 0, 0.09, 'triangle', 0.28);
    this._tone(880.0, 0.08, 0.11, 'triangle', 0.32);
    this._tone(1318.5, 0.17, 0.28, 'sine', 0.34);
  }

  playStrikeTheme() {
    this._tone(480, 0, 0.18, 'triangle', 0.28, 220);
  }

  playTick() {
    this._tone(920, 0, 0.05, 'sine', 0.16);
  }

  // --- Озвучка круглого таймера ---
  // Набор звуков собран как у телевизионного отсчёта, а не как «пик» будильника:
  // деревянный щелчок метронома, гул на входе в красную зону и мягкий удар в ноль.

  /** Деревянный щелчок: короткий шумовой всплеск + низкий корпус. */
  _woodClick(gainPeak = 0.16, pitch = 1) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Корпус щелчка — быстрый спад тона.
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(320 * pitch, now + 0.05);
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(gainPeak * this.volume, now + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(oscGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
    // Дерево — короткий шумовой «ток» поверх.
    const length = Math.floor(this.ctx.sampleRate * 0.03);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2100 * pitch;
    band.Q.value = 1.1;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = gainPeak * 0.55 * this.volume;
    noise.connect(band).connect(noiseGain).connect(this.ctx.destination);
    noise.start(now);
  }

  /** Тик обычного отсчёта: ровный, тихий, не раздражает на 30-секундном вопросе. */
  playDialWarn() {
    this._woodClick(0.1, 1);
  }

  /** Тик красной зоны: тот же щелчок, но выше и звонче — слышно, что время уходит. */
  playDialUrgent() {
    this._woodClick(0.17, 1.28);
    this._tone(2350, 0, 0.035, 'sine', 0.05);
  }

  /** Вход в красную зону: низкий гул с подъёмом, как «внимание» в студии. */
  playDialAlarm() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.linearRampToValueAtTime(196, now + 0.32);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.linearRampToValueAtTime(1500, now + 0.3);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.19 * this.volume, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(filter).connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
    // Мягкий колокольчик сверху — метка начала финала.
    this._tone(1174.66, 0.02, 0.34, 'sine', 0.1);
  }

  /** Время вышло: удар с оседанием, а не резкий сигнал. */
  playDialStop() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(196, now);
    osc.frequency.exponentialRampToValueAtTime(74, now + 0.55);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28 * this.volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.8);
    // Деревянный щелчок в начале удара, чтобы звук не был «электронным».
    this._woodClick(0.14, 0.86);
  }

  // --- Голосовой отсчёт ---
  // Изучил, как это делают в играх и на ТВ: последние секунды озвучивает голос
  // («десять… девять…»), а в ноль звучит короткая реплика. Файлы — собственная
  // генерация, по одному на каждое слово; паузы между словами уже внутри
  // файла, поэтому он просто играет с реальным ходом таймера.

  // Каждый файл — три слова подряд (последний — четыре). Голос склеивается в
  // живую цепочку: 10-9-8, 7-6-5, 4-3-2-1, а потом реплика «время вышло».
  static TIMER_VOICE_FILES = {
    'ru-10-8.wav': { start: 10, onsets: [0.07, 0.928, 1.726] },
    'ru-7-5.wav': { start: 7, onsets: [0.1, 1.078, 2.095] },
    'ru-4-1.wav': { start: 4, onsets: [0.229, 1.297, 2.295, 3.332] },
    'ru-timeup.wav': { start: 0, onsets: [0.02] }
  };

  _timerVoiceSrc(name) {
    return `./packs/media/audio/voice/timer/${name}`;
  }

  /** Предзагрузка: отсчёт должен звучать мгновенно, а не грузиться в тишине. */
  primeTimerVoice() {
    if (this._timerVoicePool) return this._timerVoicePool;
    this._timerVoicePool = {};
    if (typeof Audio === 'undefined') return this._timerVoicePool;
    for (const name of Object.keys(StudioAudio.TIMER_VOICE_FILES)) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = this._timerVoiceSrc(name);
      this._timerVoicePool[name] = audio;
    }
    return this._timerVoicePool;
  }

  /** Какой файл должен звучать при таком остатке (и с какого слова). */
  _timerVoiceCue(secondsLeft) {
    let best = null;
    for (const [name, info] of Object.entries(StudioAudio.TIMER_VOICE_FILES)) {
      if (!info.start) continue;
      if (secondsLeft > info.start) continue;
      const words = info.onsets.length;
      if (secondsLeft <= info.start - words) continue; // этот файл уже отзвучал
      if (!best || info.start < best.info.start) best = { name, info };
    }
    if (!best) return null;
    const wordIndex = best.info.start - secondsLeft;
    return {
      name: best.name,
      offset: best.info.onsets[Math.min(Math.max(wordIndex, 0), best.info.onsets.length - 1)] || 0
    };
  }

  /**
   * Держим голос синхронным с кольцом. Вызывается каждый кадр: если нужный
   * файл уже звучит — ничего не делает, иначе перематывает на нужное слово.
   * Так отсчёт идёт непрерывно, а при рассинхроне (вкладка уснула) догоняет.
   */
  syncTimerVoice(secondsLeft, { loud = false } = {}) {
    if (this.muted) return;
    const cue = this._timerVoiceCue(secondsLeft);
    if (!cue) return this.stopTimerVoice();
    const pool = this.primeTimerVoice();
    const audio = pool[cue.name];
    if (!audio) return;
    const current = this._timerVoicePlaying;
    if (current === audio && !audio.paused) {
      // Мягкая подстройка: голос ушёл больше чем на полсекунды — подтягиваем.
      if (Math.abs(audio.currentTime - cue.offset) > 0.55) audio.currentTime = cue.offset;
      return;
    }
    this.stopTimerVoice();
    try { audio.currentTime = cue.offset; } catch { /* ещё не готов */ }
    audio.volume = Math.min(1, (loud ? 0.95 : 0.75) * this.volume * 2);
    this._timerVoicePlaying = audio;
    audio.play().catch(() => { /* браузер не дал звук до первого клика */ });
  }

  stopTimerVoice() {
    const audio = this._timerVoicePlaying;
    if (!audio) return;
    try { audio.pause(); } catch { /* уже остановлен */ }
    this._timerVoicePlaying = null;
  }

  /** Финальная реплика «время вышло» — вместо пищалки. */
  playTimeUpVoice() {
    if (this.muted) return;
    const pool = this.primeTimerVoice();
    const audio = pool['ru-timeup.wav'];
    if (!audio) return;
    this.stopTimerVoice();
    try { audio.currentTime = 0; } catch { /* ещё не загрузился */ }
    audio.volume = this.muted ? 0 : Math.min(1, 0.95 * this.volume * 2);
    this._timerVoicePlaying = audio;
    audio.play().catch(() => { this.playDialStop(); });
  }

  // --- VFX-озвучка таймера ---
  // Собрана как звуковой дизайн к эффектам: разряды с треском, райзер на входе в
  // красную зону и взрыв в ноль. Всё синтезируется, поэтому файлов не нужно.

  static TIMER_AUDIO_KEY = 'si_timer_audio';

  // Режим держим в памяти: его спрашивают каждый кадр анимации таймера, а
  // localStorage читается синхронно и на телефоне подвешивает кадры. Диск
  // трогаем только когда режим действительно меняется.
  get timerMode() {
    if (this._timerMode) return this._timerMode;
    try {
      this._timerMode = localStorage.getItem(StudioAudio.TIMER_AUDIO_KEY) === 'voice' ? 'voice' : 'vfx';
    } catch {
      this._timerMode = 'vfx';
    }
    return this._timerMode;
  }

  set timerMode(mode) {
    const next = mode === 'voice' ? 'voice' : 'vfx';
    this._timerMode = next;
    try { localStorage.setItem(StudioAudio.TIMER_AUDIO_KEY, next); } catch { /* приватный режим */ }
  }

  toggleTimerMode() {
    this.timerMode = this.timerMode === 'vfx' ? 'voice' : 'vfx';
    if (this.timerMode === 'vfx') this.stopTimerVoice();
    return this.timerMode;
  }

  /** Общий шумовой буфер: из него собираются треск, райзер и взрыв. */
  _noiseBuffer(seconds = 1.2) {
    if (!this.ctx) return null;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Мягкое насыщение: делает синтез «жирнее», не срываясь в клиппинг. */
  _saturate(amount = 1.6) {
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i += 1) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = Math.tanh(x * amount);
    }
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = curve;
    shaper.oversample = '2x';
    return shaper;
  }

  /** Разряд: щелчок, свист вниз и треск — «зип» как у электрического эффекта. */
  playVfxTick(level = 0.35, at = 0) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + at;
    const pitch = 1 + level * 0.75;

    // Свист разряда вниз.
    const zap = this.ctx.createOscillator();
    const zapGain = this.ctx.createGain();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(1650 * pitch, now);
    zap.frequency.exponentialRampToValueAtTime(260 * pitch, now + 0.11);
    zapGain.gain.setValueAtTime(0.0001, now);
    // Уровень 0..1 задаёт и громкость, и яркость: у нуля тик почти шёпот.
    zapGain.gain.linearRampToValueAtTime((0.05 + 0.13 * level) * this.volume, now + 0.005);
    zapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    zap.connect(this._saturate(1.4)).connect(zapGain).connect(this.ctx.destination);
    zap.start(now);
    zap.stop(now + 0.15);

    // Треск: короткий шумовой всплеск с высоким фильтром.
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(0.12);
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(3200 * pitch, now);
    band.frequency.exponentialRampToValueAtTime(1200, now + 0.09);
    band.Q.value = 0.9;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime((0.04 + 0.11 * level) * this.volume, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    noise.connect(band).connect(noiseGain).connect(this.ctx.destination);
    noise.start(now);

    // Низкий «удар в грудь» под разрядом, чтобы тик не был писклявым.
    this._tone(148 * pitch, 0, 0.1, 'sine', 0.05 + 0.09 * level, 90 * pitch);
  }

  /** Райзер на входе в последние секунды: подъём шума и тона, как перед взрывом. */
  playVfxRiser(duration = 1.6) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(duration + 0.1);
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 2.2;
    band.frequency.setValueAtTime(320, now);
    band.frequency.exponentialRampToValueAtTime(5200, now + duration);
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.2 * this.volume, now + duration * 0.85);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    noise.connect(band).connect(noiseGain).connect(this.ctx.destination);
    noise.start(now);

    // Тон поднимается вместе с шумом — узнаваемый «взведённый» звук.
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.15 * this.volume, now + duration * 0.9);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Взрыв в ноль: бум, шумовой хвост и «стеклянный» звон сверху. */
  playVfxBoom() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Низ: падающая синусоида + насыщение = удар в грудь.
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.55);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.42 * this.volume, now + 0.01);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    sub.connect(this._saturate(1.8)).connect(subGain).connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.9);

    // Тело взрыва: шум с падающим фильтром.
    const blast = this.ctx.createBufferSource();
    blast.buffer = this._noiseBuffer(0.9);
    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(4800, now);
    lowpass.frequency.exponentialRampToValueAtTime(180, now + 0.7);
    const blastGain = this.ctx.createGain();
    blastGain.gain.setValueAtTime(0.34 * this.volume, now);
    blastGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    blast.connect(lowpass).connect(blastGain).connect(this.ctx.destination);
    blast.start(now);

    // Осколки: два коротких высоких звона, будто разлетелись искры.
    this._tone(2350, 0.02, 0.16, 'sine', 0.12);
    this._tone(3130, 0.06, 0.14, 'sine', 0.09);
    this._tone(1560, 0.12, 0.2, 'triangle', 0.07);
  }

  playTimeUp() {
    this._tone(349.23, 0, 0.22, 'triangle', 0.35);
    this._tone(261.63, 0.22, 0.45, 'triangle', 0.38);
  }

  playRoundStart() {
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
    chord.forEach((f, i) => {
      this._tone(f, i * 0.08, 0.45, 'triangle', 0.28);
    });
  }

  playHint() {
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, i) => {
      this._tone(f, i * 0.065, 0.28, 'sine', 0.24);
    });
  }

  playVictory() {
    const melody = [
      [523.25, 0, 0.16],
      [659.25, 0.15, 0.16],
      [783.99, 0.3, 0.16],
      [1046.5, 0.46, 0.32],
      [783.99, 0.78, 0.16],
      [1046.5, 0.95, 0.65]
    ];
    melody.forEach(([f, t, d]) => {
      this._tone(f, t, d, 'triangle', 0.36);
      this._tone(f * 0.5, t, d, 'sine', 0.22);
    });
  }
}

export const sound = new StudioAudio();
