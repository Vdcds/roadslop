import {
  loadYouTubeApi,
  parseYouTubeSource,
  youtubeEmbedUrl,
  type YouTubePlayer,
  type YouTubeSource,
} from "./youtube";

const status = document.querySelector<HTMLElement>("#status")!;
const external = document.querySelector<HTMLAnchorElement>("#external")!;
const fallback = document.querySelector<HTMLButtonElement>("#fallback")!;
const host = document.querySelector<HTMLElement>("#player")!;
let player: YouTubePlayer | undefined;
let source: YouTubeSource | null = null;
let volume = 48,
  requested = false,
  gamePaused = false,
  ready = false;
let generation = 0;
let timeout: number;
function tell(message: string, playing?: boolean, title?: string) {
  status.textContent = message;
  window.opener?.postMessage(
    {
      type: "now-playing",
      source: source?.url,
      status: message,
      title,
      playing,
    },
    location.origin,
  );
}
function canPlay() {
  return requested && !gamePaused && !document.hidden;
}
function sync() {
  if (!ready || !player) return;
  const state = player.getPlayerState();
  player.setVolume(volume);
  if (!canPlay()) {
    if (state === 1 || state === 3) {
      player.pauseVideo();
      tell(document.hidden ? "Show player to resume" : "Paused");
    }
    return;
  }
  if (state !== 1 && state !== 3) player.playVideo();
}
async function mount(track: YouTubeSource) {
  const run = ++generation;
  ready = false;
  player?.destroy();
  player = undefined;
  fallback.hidden = true;
  external.href = track.url;
  external.hidden = false;
  const fail = () => {
    if (run !== generation) return;
    clearTimeout(timeout);
    fallback.hidden = !(track.kind === "playlist" && track.videoId);
    tell("Unavailable in player. Open on YouTube.", false);
  };
  clearTimeout(timeout);
  timeout = window.setTimeout(fail, 16000);
  tell("Connecting…");
  try {
    const api = await loadYouTubeApi();
    if (run !== generation) return;
    const frame = document.createElement("iframe");
    frame.src = youtubeEmbedUrl(track, location.origin);
    frame.title = "YouTube player";
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    host.replaceChildren(frame);
    player = new api.Player(frame, {
      events: {
        onReady: ({ target }) => {
          if (run !== generation) return;
          clearTimeout(timeout);
          player = target;
          ready = true;
          tell("Press Play in this window");
          sync();
        },
        onAutoplayBlocked: () => {
          if (run === generation) tell("Press Play in this window", false);
        },
        onStateChange: ({ target, data }) => {
          if (run !== generation) return;
          if (data === 1) {
            if (document.hidden || gamePaused) {
              target.pauseVideo();
              return;
            }
            requested = true;
            tell("On air", true, target.getVideoData?.()?.title);
          } else if (data === 3) tell("Tuning…");
          else if (data === 2 && canPlay()) {
            requested = false;
            tell("Paused", false);
          } else if (data === 0 && track.kind === "video") {
            requested = false;
            tell("Ended", false);
          }
        },
        onError: fail,
      },
    });
  } catch {
    fail();
  }
}
fallback.onclick = () =>
  window.opener?.postMessage({ type: "play-single" }, location.origin);
window.addEventListener("message", (e) => {
  if (
    !window.opener ||
    e.source !== window.opener ||
    e.origin !== location.origin
  )
    return;
  const data = e.data;
  if (!data || typeof data.source !== "string") return;
  const next = parseYouTubeSource(data.source);
  if (!next) return;
  volume = Math.round(data.volume * 100);
  requested = data.play === true;
  gamePaused = data.paused === true;
  if (next.url !== source?.url) {
    source = next;
    void mount(next);
    return;
  }
  if (!ready || !player) return;
  if (!canPlay()) return sync();
  if (data.command === "next") player.nextVideo();
  else if (data.command === "previous") player.previousVideo();
  else if (data.command === "restart") {
    player.seekTo(0, true);
    player.playVideo();
  } else sync();
});
document.addEventListener("visibilitychange", sync);
window.addEventListener("pagehide", () => {
  generation++;
  ready = false;
  document.removeEventListener("visibilitychange", sync);
  clearTimeout(timeout);
  player?.destroy();
  player = undefined;
});
if (window.opener)
  window.opener.postMessage({ type: "receiver-ready" }, location.origin);
else
  status.textContent =
    "Open a YouTube preset from Afterglow’s Soundtrack menu.";
