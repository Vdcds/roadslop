import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  loadYouTubeApi,
  parseYouTubeSource,
  youtubeEmbedUrl,
  type YouTubeSource,
} from "../audio/youtube";
import { programmes } from "../audio/radio";
import { stations, useGame } from "../store/game";

type SavedTrack = { name: string; source: YouTubeSource };
type PlayerStatus =
  { kind: "loading" | "ready" } | { kind: "error"; message: string };
const storageKey = "afterglow.soundtrack";

function readLibrary(): SavedTrack[] {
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

function defaultName(source: YouTubeSource) {
  if (source.kind === "video") return "YouTube video · " + source.videoId;
  const type = source.listId.startsWith("RD") ? "Mix" : "Playlist";
  return type + " · " + source.listId.slice(-11);
}

function YouTubePlayer({ source }: { source: YouTubeSource }) {
  const mount = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<PlayerStatus>({ kind: "loading" });
  const music = useGame((state) => state.music);

  useEffect(() => {
    const container = mount.current;
    if (!container) return;
    let disposePlayer: (() => void) | undefined;
    let cancelled = false;
    let resume = false;
    const unavailable = () => {
      if (!cancelled) {
        setStatus({
          kind: "error",
          message: "YouTube could not load this player.",
        });
      }
    };
    const timeout = window.setTimeout(unavailable, 15000);
    const canPlay = () => {
      const { phase, music } = useGame.getState();
      return (
        music && !document.hidden && (phase === "ready" || phase === "driving")
      );
    };

    void loadYouTubeApi()
      .then((api) => {
        if (cancelled) return;
        const frame = document.createElement("iframe");
        frame.src = youtubeEmbedUrl(source, window.location.origin);
        frame.title = "YouTube soundtrack";
        frame.dataset.soundtrackPlayer = "";
        frame.referrerPolicy = "strict-origin-when-cross-origin";
        frame.allow =
          "autoplay; encrypted-media; picture-in-picture; fullscreen";
        frame.allowFullscreen = true;
        container.append(frame);
        let unsubscribe: (() => void) | undefined;
        let updatePlayback: (() => void) | undefined;
        const player = new api.Player(frame, {
          events: {
            onReady: ({ target }) => {
              if (cancelled) return;
              window.clearTimeout(timeout);
              setStatus((status) =>
                status.kind === "loading" ? { kind: "ready" } : status,
              );
              target.setVolume(useGame.getState().musicVolume * 100);
              updatePlayback = () => {
                if (!canPlay()) {
                  const state = target.getPlayerState();
                  if (state === 1 || state === 3) {
                    resume = true;
                    target.pauseVideo();
                  }
                } else if (resume) {
                  resume = false;
                  target.playVideo();
                }
              };
              unsubscribe = useGame.subscribe((current, previous) => {
                if (current.musicVolume !== previous.musicVolume)
                  target.setVolume(current.musicVolume * 100);
                if (
                  current.phase !== previous.phase ||
                  current.music !== previous.music
                )
                  updatePlayback?.();
              });
              document.addEventListener("visibilitychange", updatePlayback);
              updatePlayback();
            },
            onStateChange: ({ target, data }) => {
              if (!cancelled && (data === 1 || data === 3)) {
                if (!canPlay()) {
                  target.pauseVideo();
                } else if (data === 1) {
                  setStatus({ kind: "ready" });
                }
              }
            },
            onError: () => {
              if (cancelled) return;
              window.clearTimeout(timeout);
              setStatus({
                kind: "error",
                message:
                  "YouTube says this link is unavailable in the embedded player.",
              });
            },
          },
        });
        disposePlayer = () => {
          unsubscribe?.();
          if (updatePlayback)
            document.removeEventListener("visibilitychange", updatePlayback);
          player.destroy();
        };
      })
      .catch(unavailable);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      disposePlayer?.();
      container.replaceChildren();
    };
  }, [source]);

  return (
    <div className="soundtrack-player">
      <div className="soundtrack-player-bar">
        <button
          aria-pressed={music}
          onClick={() => useGame.getState().set({ music: !music })}
        >
          {music ? "Mute music" : "Enable music"}
        </button>
        <a href={source.url} target="_blank" rel="noreferrer">
          Open on YouTube ↗
        </a>
      </div>
      <div className="soundtrack-frame" ref={mount} />
      {status.kind === "loading" && (
        <p className="soundtrack-loading" role="status">
          Loading YouTube player…
        </p>
      )}
      {status.kind === "error" && (
        <div className="soundtrack-error" role="status">
          <p>{status.message}</p>
          {source.kind === "playlist" && source.videoId && (
            <button
              onClick={() => {
                const video = parseYouTubeSource("youtu.be/" + source.videoId);
                if (video)
                  useGame.getState().set({ youtubeSource: video, music: true });
              }}
            >
              Try the linked video
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function Soundtrack({
  open,
  close,
}: {
  open: boolean;
  close: () => void;
}) {
  const source = useGame((state) => state.youtubeSource);
  const station = useGame((state) => state.station);
  const phase = useGame((state) => state.phase);
  const [library, setLibrary] = useState(readLibrary);
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");

  function saveLibrary(tracks: SavedTrack[]) {
    setLibrary(tracks);
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify(
          tracks.map(({ name, source }) => ({ name, url: source.url })),
        ),
      );
    } catch {
      setMessage("Saved for this session. Browser storage is unavailable.");
      return false;
    }
    return true;
  }

  function select(youtubeSource: YouTubeSource | null) {
    useGame.getState().set({ youtubeSource, music: true });
    close();
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trackSource = parseYouTubeSource(link);
    if (!trackSource) {
      setMessage("Paste a YouTube video, playlist, or Mix link.");
      return;
    }
    const previous = library.find(
      (entry) => entry.source.url === trackSource.url,
    );
    const track = {
      name: name.trim() || previous?.name || defaultName(trackSource),
      source: trackSource,
    };
    const saved = saveLibrary([
      track,
      ...library.filter((entry) => entry.source.url !== trackSource.url),
    ]);
    setLink("");
    setName("");
    if (saved) {
      setMessage("");
      select(trackSource);
    } else {
      useGame.getState().set({ youtubeSource: trackSource, music: true });
    }
  }

  if (!source && !open) return null;
  return (
    <aside
      className="soundtrack"
      id="soundtrack"
      aria-label="Soundtrack"
      hidden={phase !== "ready" && phase !== "driving"}
    >
      {source && <YouTubePlayer key={source.url} source={source} />}
      {open && (
        <div className="soundtrack-library">
          <div className="soundtrack-heading">
            <h2>Soundtrack</h2>
            <button aria-label="Close soundtrack library" onClick={close}>
              ✕
            </button>
          </div>
          <ul className="soundtrack-tracks stations">
            {stations.map((name) => (
              <li key={name}>
                <button
                  aria-pressed={!source && name === station}
                  onClick={() => {
                    useGame.getState().set({ station: name });
                    select(null);
                  }}
                >
                  {name}
                  <small>
                    {programmes[name].style} · {programmes[name].bpm} BPM
                  </small>
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={add}>
            <label htmlFor="soundtrack-link">YouTube link</label>
            <input
              id="soundtrack-link"
              value={link}
              onChange={(event) => {
                setLink(event.target.value);
                setMessage("");
              }}
              inputMode="url"
              placeholder="Video, playlist or Mix"
              required
            />
            <div className="soundtrack-add">
              <input
                aria-label="Track name (optional)"
                placeholder="Name (optional)"
                value={name}
                maxLength={70}
                onChange={(event) => setName(event.target.value)}
              />
              <button className="primary" type="submit">
                Add
              </button>
            </div>
          </form>
          {message && (
            <p className="soundtrack-error" role="status">
              {message}
            </p>
          )}
          <ul className="soundtrack-tracks">
            {library.map((track) => (
              <li key={track.source.url}>
                <button
                  aria-pressed={track.source.url === source?.url}
                  onClick={() => select(track.source)}
                >
                  {track.name}
                </button>
                <button
                  aria-label={"Remove " + track.name}
                  onClick={() => {
                    setMessage("");
                    saveLibrary(library.filter((entry) => entry !== track));
                    if (track.source.url === source?.url)
                      useGame.getState().set({ youtubeSource: null });
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
