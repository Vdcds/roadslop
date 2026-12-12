import { useGame, type stations } from "../store/game";
import { vehicle } from "../game/simulation";

type Station = (typeof stations)[number];
export const programmes: Record<
  Station,
  { style: string; bpm: number; chords: number[][] }
> = {
  "Sunset Run": {
    style: "Synthwave",
    bpm: 104,
    chords: [
      [38, 53, 57, 60, 64],
      [34, 53, 57, 62, 65],
      [41, 53, 57, 60, 67],
      [36, 52, 55, 60, 62],
      [38, 53, 57, 60, 65],
      [34, 53, 57, 60, 62],
      [43, 55, 58, 62, 69],
      [36, 52, 55, 60, 67],
    ],
  },
  "Night Signal": {
    style: "Downtempo",
    bpm: 82,
    chords: [
      [33, 52, 55, 60, 64],
      [40, 52, 55, 59, 62],
      [41, 52, 57, 60, 64],
      [38, 53, 57, 60, 64],
      [33, 52, 55, 59, 60],
      [36, 52, 55, 59, 64],
      [41, 53, 57, 60, 67],
      [40, 52, 56, 59, 64],
    ],
  },
  "Evening frequencies": {
    style: "Ambient",
    bpm: 60,
    chords: [
      [36, 48, 55, 59, 64],
      [33, 48, 55, 60, 64],
      [41, 48, 53, 57, 64],
      [43, 50, 55, 60, 62],
    ],
  },
};

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// Schedule on the audio clock so rendering and scenery streaming cannot swing the beat.
export function createRadio(
  ctx: AudioContext,
  output: GainNode,
  noise: AudioBuffer,
) {
  const echo = ctx.createDelay();
  const wet = ctx.createGain();
  wet.gain.value = 0.24;
  echo.connect(wet).connect(output);
  let next = ctx.currentTime + 0.04;
  let step = 0;
  let station = useGame.getState().station;

  function voice(
    source: OscillatorNode | AudioBufferSourceNode,
    time: number,
    level: number,
    attack: number,
    duration: number,
    pan = 0,
    filter?: BiquadFilterNode,
  ) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    if (filter) source.connect(filter).connect(gain);
    else source.connect(gain);
    if (pan) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      gain.connect(stereo);
      stereo.connect(output);
      stereo.connect(echo);
    } else gain.connect(output);
    source.start(time);
    source.stop(time + duration + 0.01);
  }
  function note(
    key: number,
    at: number,
    duration: number,
    volume: number,
    pan = 0,
    attack = 0.009,
    type: OscillatorType = "sine",
  ) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz(key);
    voice(osc, at, volume, attack, duration, pan);
  }
  function percussion(time: number, snare: boolean, level: number) {
    const filter = ctx.createBiquadFilter();
    filter.type = snare ? "bandpass" : "highpass";
    filter.frequency.value = snare ? 1650 : 7300;
    const hit = ctx.createBufferSource();
    hit.buffer = noise;
    voice(
      hit,
      time,
      level,
      0.004,
      snare ? 0.28 : 0.09,
      snare ? -0.12 : 0.25,
      filter,
    );
  }
  function playStep(at: number) {
    const { bpm, chords } = programmes[station];
    const bar = Math.floor(step / 8);
    const beat = step % 8;
    const chord = chords[bar % chords.length];
    const ambient = station === "Evening frequencies";
    const fast = station === "Sunset Run";
    const length = 30 / bpm;
    const energy = Math.min(1, vehicle.speed / 50);
    const swing = !fast && beat % 2 ? 0.032 : 0;
    const breakBar = bar % 16 === 15;
    if (!beat) {
      echo.delayTime.setTargetAtTime(length * 1.5, at, 0.04);
      chord.slice(1).forEach((key, i) => {
        note(
          key,
          at + i * 0.025,
          length * 14,
          0.088,
          (i - 1.5) * 0.33,
          ambient ? 0.95 : 0.44,
        );
        note(
          key + 0.075,
          at + i * 0.032,
          length * 12,
          0.032,
          (1.5 - i) * 0.32,
          0.56,
          "triangle",
        );
      });
    }
    if (ambient) {
      if (!beat) note(chord[0], at, 6, 0.1, 0, 0.45);
      if (beat === 3 || beat === 6)
        note(chord[beat === 3 ? 3 : 2] + 12, at, 3, 0.04, 0.32, 0.06);
      return length;
    }
    if (!breakBar || beat < 4) {
      if (
        beat === 0 ||
        beat === 4 ||
        (fast ? beat % 2 === 0 : beat === 3 && bar % 2 === 1)
      ) {
        const kick = ctx.createOscillator();
        kick.frequency.setValueAtTime(152, at);
        kick.frequency.exponentialRampToValueAtTime(44, at + 0.105);
        voice(kick, at, 0.32, 0.006, 0.38);
      }
      if (beat === 2 || beat === 6) {
        percussion(at, true, 0.115);
        note(54, at, 0.12, 0.054);
      }
      if (beat % 2) percussion(at + swing, false, 0.025 + energy * 0.026);
      if (fast || [0, 3, 5].includes(beat))
        note(
          chord[0] + (fast && beat === 7 ? 12 : 0),
          at + 0.035 + swing,
          length * 1.86,
          beat % 2 ? 0.15 : 0.12,
          0,
          0.029,
          "triangle",
        );
    }
    const motif =
      bar % 4 < 2 ? [3, 0, 4, 2, 0, 3, 0, 1] : [4, 0, 0, 3, 2, 0, 1, 0];
    const degree = motif[beat];
    if (degree && (fast || beat !== 3)) {
      const octave = bar % 16 >= 8 && beat === 0 ? 24 : 12;
      note(
        chord[degree] + octave,
        at + swing,
        length * 3.6,
        0.056 + energy * 0.022,
        beat % 2 ? 0.34 : -0.37,
        0.018,
      );
      note(chord[degree] + octave + 12, at + swing, length * 0.92, 0.012, 0.18);
    }
    return length;
  }
  function schedule() {
    const game = useGame.getState();
    if (game.station !== station) {
      station = game.station;
      step = 0;
      next = ctx.currentTime + 0.05;
    }
    if (
      game.phase === "paused" ||
      game.localTrack ||
      !game.music ||
      game.youtubeSource ||
      !game.musicVolume
    )
      return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.02;
    while (next < ctx.currentTime + 0.46) {
      next += playStep(next);
      step++;
    }
  }
  const timer = window.setInterval(schedule, 65);
  return () => {
    window.clearInterval(timer);
    echo.disconnect();
    wet.disconnect();
  };
}
