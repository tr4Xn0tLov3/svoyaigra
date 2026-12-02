/**
 * Голосовые проклятия: меняем голос игрока на выходе, а не в записи.
 *
 * Микрофонный поток идёт двумя путями:
 *   - в SpeechMeter (индикатор «говорит») — нетронутый, чтобы детектор не
 *     сходил с ума от писка;
 *   - в Web Audio: MediaStreamSource → питч-шифтер → Destination.
 * Из полученного потока берётся трек и подменяет собой тот, что уходил пирам
 * (`RTCRtpSender.replaceTrack`), поэтому собеседники слышат уже изменённый
 * голос, а сам игрок себя — нет (он свой поток не слушает).
 *
 * Питч-шифтер — два кольцевых буфера, читаемых с разной скоростью (техника
 * «двухголовой» перемотки): одна голова идёт быстрее и задирает высоту,
 * вторая медленнее и возвращает переполнение. Перекрёстное затухание прячет
 * стык, поэтому речь не «дробится».
 */

const CHUNK = 4096;

class RingBuffer {
  constructor(size) {
    this.size = size;
    this.data = new Float32Array(size);
    this.pos = 0;
    this.filled = 0;
  }

  push(samples) {
    for (let i = 0; i < samples.length; i++) {
      this.data[this.pos] = samples[i];
      this.pos = (this.pos + 1) % this.size;
      this.filled = Math.min(this.size, this.filled + 1);
    }
  }

  /** Линейная интерполяция по «плавающей» позиции от начала буфера. */
  read(offset) {
    const index = this.pos - this.filled + offset;
    const i0 = ((Math.floor(index) % this.size) + this.size) % this.size;
    const i1 = (i0 + 1) % this.size;
    const frac = index - Math.floor(index);
    return this.data[i0] * (1 - frac) + this.data[i1] * frac;
  }
}

/**
 * Сдвиг высоты без изменения длины. `ratio` > 1 — выше (бурундук),
 * < 1 — ниже (монстр). 1.0 пропускает звук насквозь.
 */
class PitchShifter {
  constructor(context, ratio = 1) {
    this.context = context;
    this.ratio = ratio;
    this.bufferSize = 1 << 12;
    this.buffer = new RingBuffer(this.bufferSize);
    // Читающие головы разнесены на полбуфера и идут в противоположных
    // направлениях: одна переполняется, вторая опустошается, вместе — ровно.
    this.readA = 0;
    this.readB = this.bufferSize / 2;
    this.fade = 0;
  }

  process(input) {
    if (this.ratio === 1) return input;
    this.buffer.push(input);
    const out = new Float32Array(input.length);
    const step = this.ratio;
    for (let i = 0; i < input.length; i++) {
      const a = this.buffer.read(this.readA);
      const b = this.buffer.read(this.readB);
      // Треугольное окно: на краю головы звук тише, в центре — громче.
      const weightA = 1 - Math.abs(this.readA / this.bufferSize - 0.5) * 2;
      const weightB = 1 - weightA;
      out[i] = a * weightA + b * weightB;
      this.readA += step;
      this.readB += 2 - step;
      if (this.readA >= this.bufferSize) this.readA -= this.bufferSize;
      if (this.readB >= this.bufferSize) this.readB -= this.bufferSize;
    }
    return out;
  }
}

/**
 * Возвращает поток с изменённым голосом. Если браузер не умеет
 * MediaStreamDestination, вернётся исходный поток — лучше без эффекта, чем без голоса.
 */
export function createVoiceEffectStream(stream, { semitones = 7 } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx || !stream || typeof AudioWorkletNode === 'undefined') {
    return { stream, dispose: () => {} };
  }
  const context = new AudioCtx();
  const source = context.createMediaStreamSource(stream);
  const destination = context.createMediaStreamDestination();
  const ratio = Math.pow(2, semitones / 12);
  const shifter = new PitchShifter(context, ratio);

  const node = context.createScriptProcessor(CHUNK, 1, 1);
  node.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    const output = event.outputBuffer.getChannelData(0);
    output.set(shifter.process(input));
  };
  // ScriptProcessor держит цепочку живой, только пока куда-то подключён.
  const sink = context.createGain();
  sink.gain.value = 0;
  source.connect(node);
  node.connect(destination);
  node.connect(sink);
  sink.connect(context.destination);
  if (context.state === 'suspended') context.resume().catch(() => {});

  return {
    stream: destination.stream,
    dispose: () => {
      try { node.disconnect(); } catch { /* уже отключён */ }
      try { sink.disconnect(); } catch { /* уже отключён */ }
      try { source.disconnect(); } catch { /* уже отключён */ }
      context.close().catch(() => {});
    },
  };
}

/** Человеческие названия для баннера и подсказки. */
export const VOICE_EFFECTS = {
  chipmunk: { semitones: 7, label: 'писклявый голос' },
  monster: { semitones: -6, label: 'голос монстра' },
};
