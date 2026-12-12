import { useGame } from "../store/game";

// Only the station synth and the local media element feed this bus.
// Narrow the bandwidth, lift the mids and level transients like a car radio.
export function createFM(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noise: AudioBuffer,
) {
  const input = ctx.createGain(),
    direct = ctx.createGain(),
    broadcast = ctx.createGain();
  const high = ctx.createBiquadFilter(),
    mid = ctx.createBiquadFilter(),
    low = ctx.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 145;
  mid.type = "peaking";
  mid.frequency.value = 1550;
  mid.gain.value = 3.8;
  mid.Q.value = 0.82;
  low.type = "lowpass";
  low.frequency.value = 5350;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -26;
  limiter.ratio.value = 4;
  limiter.attack.value = 0.005;
  limiter.release.value = 0.18;
  input.connect(direct).connect(destination);
  input
    .connect(high)
    .connect(mid)
    .connect(low)
    .connect(limiter)
    .connect(broadcast)
    .connect(destination);
  function setMode(on: boolean) {
    direct.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.018);
    broadcast.gain.setTargetAtTime(on ? 0.97 : 0, ctx.currentTime, 0.018);
  }
  const initial = useGame.getState().fm;
  broadcast.gain.value = initial ? 0.97 : 0;
  direct.gain.value = initial ? 0 : 1;
  const unsubscribe = useGame.subscribe((state, previous) => {
    if (state.fm !== previous.fm) setMode(state.fm);
    if (
      !state.fm ||
      !state.music ||
      state.phase === "paused" ||
      state.youtubeSource ||
      !state.musicVolume
    )
      return;
    if (
      state.station === previous.station &&
      state.localTrack === previous.localTrack &&
      !previous.youtubeSource
    )
      return;
    // A short sweep of static between presets, never a continuous hiss.
    const sweep = ctx.createBufferSource(),
      band = ctx.createBiquadFilter(),
      env = ctx.createGain();
    const now = ctx.currentTime;
    sweep.buffer = noise;
    band.type = "bandpass";
    band.Q.value = 1.7;
    band.frequency.setValueAtTime(670, now);
    band.frequency.exponentialRampToValueAtTime(3700, now + 0.126);
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(0.105 * state.musicVolume, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    sweep.connect(band).connect(env).connect(high);
    sweep.start(now);
    sweep.stop(now + 0.175);
  });
  return {
    input,
    dispose() {
      unsubscribe();
      input.disconnect();
      broadcast.disconnect();
      direct.disconnect();
    },
  };
}
