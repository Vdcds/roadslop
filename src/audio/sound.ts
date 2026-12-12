import { pulseRun } from "../game/pulses";
import { createFM } from "./fm";
import { createRadio } from "./radio";
import { analog, input } from "../controls/state";
import {
  latestImpact,
  vehicle,
  traffic,
  activeTrafficCount,
} from "../game/simulation";
import { useGame } from "../store/game";

class Soundscape {
  private context: AudioContext | null = null;
  private output: DynamicsCompressorNode | null = null;
  private engine: OscillatorNode[] = [];
  private engineGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private stopRadio?: () => void;
  private passing?: GainNode;
  private passingPan?: StereoPannerNode;
  private passingFilter?: BiquadFilterNode;
  private noise: AudioBufferSourceNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private lastPulse = -Infinity;
  private lastBurst: typeof pulseRun.burst = null;
  private lastGear = 1;
  private shiftUntil = 0;
  private lastImpact: typeof latestImpact = null;
  private impactSoundTime = -Infinity;
  private unsubscribe: (() => void) | null = null;
  get needsGesture() {
    return this.context?.state === "suspended";
  }
  async start() {
    if (this.context) {
      await this.context.resume();
      return;
    }
    const context = new AudioContext();
    this.context = context;
    const compressor = context.createDynamicsCompressor();
    this.output = compressor;
    compressor.connect(context.destination);
    this.engineGain = context.createGain();
    this.engineGain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 600;
    this.engineFilter = filter;
    this.engineGain.connect(filter);
    filter.connect(compressor);
    const real = new Float32Array(16),
      imaginary = new Float32Array(16);
    for (let harmonic = 1; harmonic < 16; harmonic++)
      imaginary[harmonic] = (harmonic % 2 ? 1 : 0.45) / Math.pow(harmonic, 1.3);
    const exhaustWave = context.createPeriodicWave(real, imaginary);
    for (let i = 0; i < 3; i++) {
      const oscillator = context.createOscillator();
      oscillator.setPeriodicWave(exhaustWave);
      oscillator.detune.value = i === 1 ? -7 : i === 2 ? 7 : 0;
      oscillator.frequency.value = 40 + i * 20;
      oscillator.connect(this.engineGain);
      oscillator.start();
      this.engine.push(oscillator);
    }
    const buffer = context.createBuffer(
      1,
      context.sampleRate * 3,
      context.sampleRate,
    );
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.noise = context.createBufferSource();
    this.noise.buffer = buffer;
    this.noise.loop = true;
    const windFilter = context.createBiquadFilter();
    this.airFilter = windFilter;
    windFilter.type = "lowpass";
    windFilter.frequency.value = 1100;
    this.windGain = context.createGain();
    this.windGain.gain.value = 0;
    this.noise.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(compressor);
    this.noise.start();
    const tireFilter = context.createBiquadFilter();
    tireFilter.type = "bandpass";
    tireFilter.frequency.value = 350;
    tireFilter.Q.value = 0.6;
    this.tireGain = context.createGain();
    this.tireGain.gain.value = 0;
    this.noise.connect(tireFilter);
    tireFilter.connect(this.tireGain);
    this.tireGain.connect(compressor);
    const rainFilter = context.createBiquadFilter();
    rainFilter.type = "highpass";
    rainFilter.frequency.value = 1800;
    this.rainGain = context.createGain();
    this.rainGain.gain.value = 0;
    this.noise.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(compressor);
    this.unsubscribe = useGame.subscribe((state, previous) => {
      if (state.phase !== previous.phase) this.update();
    });
    this.musicGain = context.createGain();
    this.musicGain.gain.value = 0;
    const fm = createFM(context, compressor, buffer);
    this.musicGain.connect(fm.input);
    const stopSynth = createRadio(context, this.musicGain, buffer);
    const player = new Audio();
    const media = context.createMediaElementSource(player);
    const fileGain = context.createGain();
    media.connect(fileGain).connect(fm.input);
    let url = "";
    const fail = () =>
      useGame.setState({ music: false, radioStatus: "Cannot play this file" });
    player.onerror = () => {
      if (url) fail();
    };
    player.onended = () => {
      const { files, localTrack } = useGame.getState();
      if (!localTrack || !files.length) return;
      const next = files[(files.indexOf(localTrack) + 1) % files.length];
      if (next === localTrack) {
        player.currentTime = 0;
        void player.play().catch(fail);
        return;
      }
      useGame.setState({
        localTrack: next,
        trackTitle: next.name.replace(/\.[^.]+$/, ""),
      });
    };
    let current: File | null = null;
    const syncFile = () => {
      const state = useGame.getState();
      if (current !== state.localTrack) {
        player.pause();
        if (url) URL.revokeObjectURL(url);
        current = state.localTrack;
        url = current ? URL.createObjectURL(current) : "";
        if (current) player.src = url;
        else {
          player.removeAttribute("src");
          player.load();
        }
      }
      fileGain.gain.setTargetAtTime(
        state.musicVolume * 0.66,
        context.currentTime,
        0.02,
      );
      if (current && state.music && state.phase !== "paused") {
        if (player.paused) {
          const requested = url;
          void player.play().catch((e) => {
            if (requested === url && e.name !== "AbortError") fail();
          });
        }
      } else player.pause();
    };
    const unsubscribeFile = useGame.subscribe((state, previous) => {
      if (
        state.localTrack !== previous.localTrack ||
        state.music !== previous.music ||
        state.phase !== previous.phase ||
        state.musicVolume !== previous.musicVolume
      )
        syncFile();
    });
    syncFile();
    this.stopRadio = () => {
      unsubscribeFile();
      player.pause();
      player.onerror = null;
      player.onended = null;
      if (url) URL.revokeObjectURL(url);
      media.disconnect();
      fileGain.disconnect();
      stopSynth();
      fm.dispose();
    };
    this.passing = context.createGain();
    this.passing.gain.value = 0;
    this.passingPan = context.createStereoPanner();
    this.passingFilter = context.createBiquadFilter();
    this.passingFilter.type = "bandpass";
    this.noise
      .connect(this.passingFilter)
      .connect(this.passing)
      .connect(this.passingPan)
      .connect(compressor);
  }
  private playImpact(severity: number, volume: number) {
    const context = this.context;
    const output = this.output;
    const noiseBuffer = this.noise?.buffer;
    if (!context || !output || !noiseBuffer || volume === 0) return;
    const now = context.currentTime;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.linearRampToValueAtTime(
      volume * (0.2 + severity * 0.5),
      now + 0.013,
    );
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.51);
    envelope.connect(output);
    const metal = context.createBufferSource();
    const filter = context.createBiquadFilter();
    metal.buffer = noiseBuffer;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1350 + severity * 2050, now);
    filter.frequency.exponentialRampToValueAtTime(230, now + 0.32);
    metal.connect(filter);
    filter.connect(envelope);

    const thump = context.createOscillator();
    thump.frequency.setValueAtTime(82, now);
    thump.frequency.exponentialRampToValueAtTime(33, now + 0.19);
    thump.connect(envelope);
    metal.start(now);
    metal.stop(now + 0.52);
    thump.start(now);
    thump.stop(now + 0.21);
    thump.onended = () => thump.disconnect();
    metal.onended = () => {
      metal.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
  }
  update() {
    const context = this.context;
    if (!context) return;
    const settings = useGame.getState(),
      playing = settings.phase === "driving";
    const time = context.currentTime;
    if (
      this.lastPulse !== pulseRun.lastShot ||
      this.lastBurst !== pulseRun.burst
    ) {
      const hit = pulseRun.burst && this.lastBurst !== pulseRun.burst;
      this.lastPulse = pulseRun.lastShot;
      this.lastBurst = pulseRun.burst;
      if (
        playing &&
        settings.cannon &&
        settings.environmentVolume > 0 &&
        Number.isFinite(this.lastPulse) &&
        this.output
      ) {
        const tone = context.createOscillator(),
          envelope = context.createGain();
        const duration = hit ? 0.31 : 0.15;
        tone.type = hit ? "sine" : "triangle";
        tone.frequency.setValueAtTime(hit ? 659 : 820, time);
        tone.frequency.exponentialRampToValueAtTime(
          hit ? 1318 : 93,
          time + duration * 0.63,
        );
        envelope.gain.setValueAtTime(0, time);
        envelope.gain.linearRampToValueAtTime(
          0.31 * settings.environmentVolume,
          time + 0.006,
        );
        envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
        tone.connect(envelope).connect(this.output);
        tone.start(time);
        tone.stop(time + duration);
      }
    }
    if (latestImpact !== this.lastImpact) {
      this.lastImpact = latestImpact;
      if (playing && latestImpact && time - this.impactSoundTime >= 0.12) {
        this.playImpact(
          latestImpact.severity,
          Math.max(settings.engineVolume, settings.environmentVolume),
        );
        this.impactSoundTime = time;
      }
    }
    if (vehicle.gear !== this.lastGear) {
      this.shiftUntil = time + 0.13;
      this.lastGear = vehicle.gear;
    }
    let pass = 0,
      side = 0,
      pitch = 0;
    const count = activeTrafficCount();
    for (let i = 0; i < count; i++) {
      const car = traffic[i];
      const dx = car.lane + (car.motion?.offset ?? 0) - vehicle.x;
      const dz = car.s - vehicle.s;
      const relative = Math.abs(vehicle.speed - car.actualSpeed);
      const level =
        Math.min(1, relative / 50) / (1 + (dz / 7) ** 2 + (dx / 5) ** 2);
      if (level > pass) {
        pass = level;
        side = Math.max(-1, Math.min(1, dx / 4));
        pitch = 620 + Math.tanh(dz / 4) * relative * 4;
      }
    }
    this.passing?.gain.setTargetAtTime(
      playing ? settings.environmentVolume * pass * 0.46 : 0,
      time,
      0.055,
    );
    this.passingPan?.pan.setTargetAtTime(side, time, 0.08);
    this.passingFilter?.frequency.setTargetAtTime(pitch, time, 0.06);
    const load = input.rev || analog.rev ? 1 : 0.3 + vehicle.throttle * 0.7;
    const pace = Math.min(1.2, vehicle.speed / 52);
    const shift = time < this.shiftUntil ? 0.4 : 1;
    this.engineFilter?.frequency.setTargetAtTime(
      220 + vehicle.rpm * 0.12 + load * 350,
      time,
      0.12,
    );
    this.tireGain?.gain.setTargetAtTime(
      playing
        ? settings.environmentVolume *
            (pace * 0.065 + vehicle.slip * 0.12 + vehicle.brake * pace * 0.065)
        : 0,
      time,
      0.3,
    );
    this.rainGain?.gain.setTargetAtTime(
      playing && settings.weather === "Light rain"
        ? settings.environmentVolume * 0.07
        : 0,
      time,
      1.5,
    );
    this.airFilter?.frequency.setTargetAtTime(420 + pace * 1300, time, 0.5);
    this.engine.forEach((oscillator, i) =>
      oscillator.frequency.setTargetAtTime(
        (vehicle.rpm / 60) * (1 + i * 0.5),
        time,
        0.07,
      ),
    );
    this.engineGain?.gain.setTargetAtTime(
      playing ? settings.engineVolume * (0.035 + load * 0.05) * shift : 0,
      time,
      0.1,
    );
    this.windGain?.gain.setTargetAtTime(
      playing
        ? settings.environmentVolume *
            (0.008 + 0.13 * pace ** 1.6 + vehicle.boost * 0.09)
        : 0,
      time,
      0.4,
    );
    this.musicGain?.gain.setTargetAtTime(
      settings.phase !== "paused" &&
        settings.music &&
        !settings.youtubeSource &&
        !settings.localTrack
        ? settings.musicVolume * 0.76
        : 0,
      time,
      0.065,
    );
  }
  dispose() {
    this.unsubscribe?.();
    this.stopRadio?.();
    this.engine.forEach((node) => node.stop());
    this.noise?.stop();
    void this.context?.close();
    this.context = null;
    this.output = null;
    this.lastImpact = null;
    this.impactSoundTime = -Infinity;
    this.engine = [];
  }
}
export const audio = new Soundscape();
