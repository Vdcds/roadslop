import {
  chooseStation,
  storageKey,
  readLibrary,
  type SavedTrack,
  dial,
  nowPlaying,
  playFile,
  playYouTube,
  showPlayer,
  toggleMusic,
  tune,
} from "../audio/receiver";
import { Icon } from "./Icons";
import { useState, type FormEvent } from "react";
import { parseYouTubeSource, type YouTubeSource } from "../audio/youtube";
import { programmes } from "../audio/radio";
import { stations, useGame } from "../store/game";

function defaultName(source: YouTubeSource) {
  if (source.kind === "video") return "YouTube video · " + source.videoId;
  const type = source.listId.startsWith("RD") ? "Mix" : "Playlist";
  return type + " · " + source.listId.slice(-11);
}

function Transport() {
  const music = useGame((s) => s.music);

  return (
    <div className="transport">
      <button aria-label="Previous track or station" onClick={() => tune(-1)}>
        <Icon name="previous" />
      </button>
      <button
        aria-label={music ? "Pause music" : "Play music"}
        onClick={toggleMusic}
      >
        <Icon name={music ? "pause" : "play"} />
      </button>
      <button aria-label="Next track or station" onClick={() => tune(1)}>
        <Icon name="skip" />
      </button>
    </div>
  );
}

export function RadioHUD({ open }: { open: () => void }) {
  const { title, source, status } = nowPlaying();
  const notice =
    status === "Press Play in this window" || status === "Show player to resume"
      ? "Open player ↗"
      : status.startsWith("Unavailable")
        ? "Unavailable · View player ↗"
        : status === "Ended" || status === "Cannot play this file"
          ? status
          : "";
  const music = useGame((s) => s.music);
  return (
    <div className="music">
      <button
        className="radio-summary"
        onClick={notice.includes("↗") ? showPlayer : open}
        aria-label={
          notice.includes("↗") ? "View YouTube player" : "Open radio · " + title
        }
        title={title}
      >
        <span className={music ? "equalizer playing" : "equalizer"}>
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="radio-copy">
          <span>
            {source}{" "}
            {!notice && status && status !== "On air" && music
              ? " · " + status
              : ""}
          </span>
          <span>{notice || (music ? title : "Music paused")}</span>
        </span>
      </button>
      <Transport />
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
  const game = useGame();
  const { youtubeSource: source, station, files, localTrack } = game;
  const [library, setLibrary] = useState(readLibrary);
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"FM" | "YouTube" | "My music">("FM");

  function save(tracks: SavedTrack[]) {
    setLibrary(tracks);
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(
          tracks.map((t) => ({ name: t.name, url: t.source.url })),
        ),
      );
    } catch {
      setMessage("Saved for this session only.");
    }
  }
  function select(track: SavedTrack) {
    if (playYouTube(track.source, track.name)) {
      setMessage("");
      close();
    } else
      setMessage(
        "Allow pop-ups to open the YouTube player, then select your saved track.",
      );
  }
  function add(event: FormEvent) {
    event.preventDefault();
    const parsed = parseYouTubeSource(link);
    if (!parsed) {
      setMessage("Paste a YouTube video, Mix or playlist link.");
      return;
    }
    const previous = library.find((entry) => entry.source.url === parsed.url);
    const track = {
      source: parsed,
      name: name.trim() || previous?.name || defaultName(parsed),
    };
    save([track, ...library.filter((t) => t.source.url !== parsed.url)]);
    setLink("");
    setName("");
    select(track);
  }
  if (!open || game.phase === "paused") return null;
  const now = nowPlaying();
  const fmActive = !source && !localTrack;
  const preset = stations.indexOf(station);
  return (
    <aside className="soundtrack" id="soundtrack" aria-label="Soundtrack">
      <div className="soundtrack-library">
        <div className="soundtrack-heading">
          <h2>
            Afterglow <em>Radio</em>
          </h2>
          <button aria-label="Close soundtrack library" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <section className="receiver">
          <div className="receiver-id">
            <span>{now.source}</span>
            <span>{now.status || (game.music ? "On air" : "Paused")}</span>
          </div>
          <div className="receiver-title" title={now.title}>
            {now.title}
          </div>
          {fmActive && (
            <div className="dial" aria-hidden="true">
              <div>
                <i
                  style={{
                    left: ((Number(dial[preset]) - 88) / 20) * 100 + "%",
                  }}
                />
              </div>
              <div>
                {[88, 92, 96, 100, 104, 108].map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </div>
            </div>
          )}
          <div className="receiver-controls">
            <Transport />
            {source ? (
              <button className="fm-switch" onClick={showPlayer}>
                View player ↗
              </button>
            ) : (
              <button
                className="fm-switch"
                aria-pressed={game.fm}
                onClick={() => game.set({ fm: !game.fm })}
              >
                FM filter {game.fm ? "on" : "off"}
              </button>
            )}
          </div>
          <label className="radio-volume">
            <Icon name="sound" />
            <input
              type="range"
              aria-label="Radio volume"
              min="0"
              max="1"
              step=".01"
              value={game.musicVolume}
              onChange={(e) =>
                game.set({ musicVolume: e.target.valueAsNumber })
              }
            />
            {Math.round(game.musicVolume * 100)}%
          </label>
        </section>
        <div className="radio-tabs">
          {(["FM", "YouTube", "My music"] as const).map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t);
                setMessage("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === "FM" && (
          <ul className="soundtrack-tracks stations">
            {stations.map((s, i) => (
              <li key={s}>
                <button
                  aria-pressed={fmActive && station === s}
                  onClick={() => {
                    chooseStation(s);
                    close();
                  }}
                >
                  <span className="frequency">{dial[i]}</span>
                  <span>
                    {s}
                    <small>
                      {programmes[s].style} · {programmes[s].bpm} BPM
                    </small>
                  </span>
                  {fmActive && station === s && <Icon name="sound" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        {tab === "YouTube" && (
          <>
            <p className="receiver-note">
              YouTube plays in its own window. Keep it visible beside the game.
              The FM filter works with stations and your files.
            </p>
            <form onSubmit={add}>
              <input
                aria-label="YouTube link"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setMessage("");
                }}
                inputMode="url"
                placeholder="Paste a video, playlist or Mix link"
                required
              />
              <div className="soundtrack-add">
                <input
                  aria-label="Track name (optional)"
                  placeholder="Preset name (optional)"
                  value={name}
                  maxLength={70}
                  onChange={(e) => setName(e.target.value)}
                />
                <button className="primary" type="submit">
                  Save &amp; play ↗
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
                    aria-pressed={source?.url === track.source.url}
                    onClick={() => select(track)}
                  >
                    {track.name}
                  </button>
                  <a
                    href={track.source.url}
                    target="_blank"
                    rel="noopener"
                    aria-label={"Open " + track.name + " on YouTube"}
                  >
                    ↗
                  </a>
                  <button
                    aria-label={"Remove " + track.name}
                    onClick={() => {
                      save(library.filter((t) => t !== track));
                      if (source?.url === track.source.url)
                        chooseStation(station);
                    }}
                  >
                    <Icon name="close" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {tab === "My music" && (
          <>
            <p className="receiver-note">
              Play audio files through the car stereo. Files stay on this device
              for this session.
            </p>
            <label className="file-picker">
              <Icon name="files" />
              Add music files
              <input
                type="file"
                aria-label="Add music files"
                multiple
                accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
                onChange={(e) => {
                  const selection = Array.from(e.target.files ?? []);
                  if (!selection.length) return;
                  useGame.setState({ files: [...files, ...selection] });
                  playFile(selection[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <ul className="soundtrack-tracks">
              {files.map((file, index) => (
                <li key={index}>
                  <button
                    aria-pressed={file === localTrack}
                    onClick={() => {
                      playFile(file);
                      close();
                    }}
                  >
                    {file.name}
                  </button>
                  <button
                    aria-label={"Remove " + file.name}
                    onClick={() => {
                      const next = files.filter((f) => f !== file);
                      useGame.setState({ files: next });
                      if (localTrack === file) {
                        if (next.length) playFile(next[index % next.length]);
                        else chooseStation(station);
                      }
                    }}
                  >
                    <Icon name="close" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </aside>
  );
}
