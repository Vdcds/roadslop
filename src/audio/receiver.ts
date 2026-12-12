import { stations, useGame } from "../store/game";
import { audio } from "./sound";
import { parseYouTubeSource, type YouTubeSource } from "./youtube";

export type SavedTrack = { name: string; source: YouTubeSource };
export const storageKey = "afterglow.soundtrack";

export function readLibrary(): SavedTrack[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "[]",
    );
    if (!Array.isArray(saved)) return [];
    const library: SavedTrack[] = [];
    for (const entry of saved) {
      if (
        typeof entry !== "object" ||
        entry === null ||
        typeof entry.url !== "string" ||
        typeof entry.name !== "string"
      )
        continue;
      const source = parseYouTubeSource(entry.url);
      if (source) library.push({ name: entry.name, source });
    }
    return library;
  } catch {
    return [];
  }
}

export const dial = ["88.6", "96.4", "104.2"];
let playerWindow: Window | null = null;
let disposeWindow: (() => void) | undefined;

export function playerFocused() {
  try {
    return (
      !!playerWindow && !playerWindow.closed && playerWindow.document.hasFocus()
    );
  } catch {
    return false;
  }
}

export function showPlayer() {
  if (playerWindow && !playerWindow.closed) playerWindow.focus();
}

function send(command: string) {
  const game = useGame.getState();
  playerWindow?.postMessage(
    {
      command,
      source: game.youtubeSource?.url,
      volume: game.musicVolume,
      play: game.music,
      paused: game.phase === "paused",
    },
    location.origin,
  );
}

export function playYouTube(source: YouTubeSource, label: string) {
  if (playerWindow && !playerWindow.closed) {
    if (useGame.getState().youtubeSource?.url === source.url) {
      showPlayer();
      useGame.getState().set({ music: true });
      send("sync");
    } else {
      useGame.setState({
        youtubeSource: source,
        trackTitle: label,
        radioStatus: "Connecting…",
        music: true,
      });
    }
    return true;
  }
  const left = Math.round(
    window.screenX + Math.max(0, window.outerWidth - 500),
  );
  const top = Math.round(window.screenY + 72);
  const popup = window.open(
    "/radio.html",
    "_blank",
    `popup,width=480,height=390,left=${left},top=${top}`,
  );
  if (!popup) return false;
  disposeWindow?.();
  playerWindow = popup;
  useGame.setState({
    youtubeSource: source,
    localTrack: null,
    trackTitle: label,
    radioStatus: "Connecting…",
    music: true,
  });
  const receive = (event: MessageEvent) => {
    if (event.origin !== location.origin || event.source !== popup) return;
    const data = event.data;
    if (data?.type === "receiver-ready") send("sync");
    if (data?.type === "play-single") {
      const id = useGame.getState().youtubeSource?.videoId;
      const single = id && parseYouTubeSource("youtu.be/" + id);
      if (single) playYouTube(single, "YouTube video");
      return;
    }
    if (
      data?.type !== "now-playing" ||
      data.source !== useGame.getState().youtubeSource?.url
    )
      return;
    if (typeof data.title === "string" && data.title)
      useGame.setState({ trackTitle: data.title.slice(0, 180) });
    if (typeof data.status === "string")
      useGame.setState({ radioStatus: data.status });
    const game = useGame.getState();
    if (
      game.phase !== "paused" &&
      typeof data.playing === "boolean" &&
      data.playing !== game.music
    )
      useGame.setState({ music: data.playing });
  };
  const unsubscribe = useGame.subscribe((state, last) => {
    if (!state.youtubeSource) {
      disposeWindow?.();
      return;
    }
    if (
      state.youtubeSource !== last.youtubeSource ||
      state.phase !== last.phase ||
      state.music !== last.music ||
      state.musicVolume !== last.musicVolume
    )
      send("sync");
  });
  const timer = window.setInterval(() => {
    if (!popup.closed) return;
    disposeWindow?.();
    useGame.setState({
      youtubeSource: null,
      music: false,
      trackTitle: "",
      radioStatus: "",
    });
  }, 400);
  window.addEventListener("message", receive);
  const cleanup = () => {
    window.clearInterval(timer);
    unsubscribe();
    window.removeEventListener("message", receive);
    window.removeEventListener("pagehide", cleanup);
    if (!popup.closed) popup.close();
    playerWindow = null;
    disposeWindow = undefined;
  };
  disposeWindow = cleanup;
  window.addEventListener("pagehide", cleanup);
  return true;
}

export function chooseStation(station: (typeof stations)[number]) {
  useGame.setState({ localTrack: null, trackTitle: "", radioStatus: "" });
  useGame.getState().set({ station, youtubeSource: null, music: true });
  void audio
    .start()
    .catch(() => useGame.setState({ radioStatus: "Audio unavailable" }));
}

export function playFile(file: File) {
  useGame.setState({
    localTrack: file,
    trackTitle: file.name.replace(/\.[^.]+$/, ""),
    radioStatus: "",
    youtubeSource: null,
    music: true,
  });
  void audio
    .start()
    .catch(() => useGame.setState({ radioStatus: "Audio unavailable" }));
}

export function tune(step: 1 | -1) {
  const game = useGame.getState();
  if (game.youtubeSource) {
    if (game.youtubeSource.kind === "playlist") {
      if (!game.music) game.set({ music: true });
      send(step === 1 ? "next" : "previous");
    } else {
      const tracks = readLibrary();
      const index = tracks.findIndex(
        (t) => t.source.url === game.youtubeSource?.url,
      );
      if (index >= 0 && tracks.length > 1) {
        const next = tracks[(index + step + tracks.length) % tracks.length];
        playYouTube(next.source, next.name);
      } else {
        if (!game.music) game.set({ music: true });
        send("restart");
      }
    }
  } else if (game.localTrack && game.files.length) {
    const index = game.files.indexOf(game.localTrack);
    playFile(
      game.files[(index + step + game.files.length) % game.files.length],
    );
  } else {
    chooseStation(
      stations[
        (stations.indexOf(game.station) + step + stations.length) %
          stations.length
      ],
    );
  }
}

export function toggleMusic() {
  const game = useGame.getState();
  game.set({ music: !game.music });
  if (!game.music && !game.youtubeSource)
    void audio
      .start()
      .catch(() => useGame.setState({ radioStatus: "Audio unavailable" }));
}

export function nowPlaying() {
  const state = useGame.getState();
  const index = stations.indexOf(state.station);
  return {
    source: state.youtubeSource
      ? "YouTube"
      : state.localTrack
        ? "My music"
        : dial[index] + " FM",
    title: state.trackTitle || state.station,
    status: state.radioStatus,
  };
}
