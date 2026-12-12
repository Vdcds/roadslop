import { useEffect, useState } from "react";
import { audio } from "../audio/sound";
import { tapFire } from "../controls/state";
import { input } from "../controls/input";
import {
  cameras,
  paints,
  useGame,
  weathers,
  type DriveMode,
  type Difficulty,
  type Quality,
} from "../store/game";
import { restartDrive, resetVehicle, shiftGear } from "../game/simulation";
import { zoneAt } from "../environment/zones";
import { WindshieldRain } from "./WindshieldRain";
import { medals, sectorLength } from "../game/tour";
import { ControllerCheck } from "./ControllerCheck";
import { Fullscreen } from "./Fullscreen";
import { Icon } from "./Icons";
import { Soundtrack } from "./Soundtrack";

const modes: DriveMode[] = ["Endless Drive", "Cruise Mode", "Challenge Mode"];
const difficulties: Difficulty[] = ["Scenic", "Balanced", "Rush Hour"];
const qualities: Quality[] = ["Low", "Medium", "High"];
function Settings() {
  const game = useGame();
  return (
    <div className="settings-grid">
      <label>
        Camera
        <select
          aria-label="Camera"
          value={game.camera}
          onChange={(e) => {
            const value = cameras.find((v) => v === e.target.value);
            if (value) game.set({ camera: value });
          }}
        >
          {cameras.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Weather
        <select
          aria-label="Weather"
          value={game.weather}
          onChange={(e) => {
            const value = weathers.find((v) => v === e.target.value);
            if (value) game.set({ weather: value });
          }}
        >
          {weathers.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {game.phase === "paused" ? (
        <label>
          Drive mode
          <select
            aria-label="Drive mode"
            value={game.mode}
            onChange={(e) => {
              const value = modes.find((v) => v === e.target.value);
              if (value) game.set({ mode: value });
            }}
          >
            {modes.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      ) : (
        <label>
          Handling
          <select
            aria-label="Handling"
            value={game.trim}
            onChange={(e) =>
              game.set({ trim: e.target.value === "GT" ? "GT" : "RS" })
            }
          >
            <option value="GT">GT · Grand Tourer</option>
            <option value="RS">RS · Sport</option>
          </select>
        </label>
      )}
      <label>
        Difficulty
        <select
          aria-label="Difficulty"
          value={game.difficulty}
          onChange={(e) => {
            const value = difficulties.find((v) => v === e.target.value);
            if (value) game.set({ difficulty: value });
          }}
        >
          {difficulties.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Transmission
        <select
          aria-label="Transmission"
          value={game.transmission}
          onChange={(event) => {
            const value = event.target.value;
            if (value === "Automatic" || value === "Manual")
              game.set({ transmission: value });
          }}
        >
          <option>Automatic</option>
          <option>Manual</option>
        </select>
      </label>
      <label>
        Graphics
        <select
          aria-label="Graphics"
          value={game.quality}
          onChange={(e) => {
            const value = qualities.find((v) => v === e.target.value);
            if (value) game.set({ quality: value });
          }}
        >
          {qualities.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Traffic density
        <input
          type="range"
          min="0"
          max="1"
          step=".05"
          value={game.density}
          onChange={(e) => game.set({ density: Number(e.target.value) })}
        />
      </label>
      <label>
        Engine
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          value={game.engineVolume}
          onChange={(e) => game.set({ engineVolume: Number(e.target.value) })}
        />
      </label>
      <label>
        Environment
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          value={game.environmentVolume}
          onChange={(e) =>
            game.set({ environmentVolume: Number(e.target.value) })
          }
        />
      </label>
      <label>
        Music
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          value={game.musicVolume}
          onChange={(e) => game.set({ musicVolume: Number(e.target.value) })}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={game.autoWeather}
          onChange={(e) => game.set({ autoWeather: e.target.checked })}
        />{" "}
        Slowly cycle weather
      </label>{" "}
      <label className="check">
        <input
          type="checkbox"
          checked={game.adaptiveGraphics}
          onChange={(event) =>
            game.set({ adaptiveGraphics: event.target.checked })
          }
        />
        Adapt resolution for smoother driving
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={game.cannon}
          onChange={(e) => game.set({ cannon: e.target.checked })}
        />
        Roof pulse cannon &amp; rings
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={game.rumble}
          onChange={(e) => game.set({ rumble: e.target.checked })}
        />
        Controller vibration
      </label>
      <a
        className="credits-link"
        href="/assets/credits.html"
        target="_blank"
        rel="noreferrer"
      >
        Model, texture & lighting credits
      </a>
    </div>
  );
}
function Garage() {
  const game = useGame();
  return (
    <div className="garage">
      <div className="trim-choice" role="group" aria-label="Car trim">
        {(["GT", "RS"] as const).map((trim) => (
          <button
            key={trim}
            onClick={() => game.set({ trim })}
            aria-pressed={game.trim === trim}
            title={
              trim === "GT"
                ? "Grand Tourer · smooth handling"
                : "RS · sharper steering and faster acceleration"
            }
          >
            {trim}
          </button>
        ))}
      </div>
      <div className="swatches" role="group" aria-label="Paint finish">
        {(Object.keys(paints) as (keyof typeof paints)[]).map((paint) => (
          <button
            key={paint}
            title={paint}
            aria-label={paint}
            aria-pressed={game.paint === paint}
            onClick={() => game.set({ paint })}
          >
            <i style={{ backgroundColor: paints[paint] }} />
          </button>
        ))}
      </div>
    </div>
  );
}
function WeatherSwitch() {
  const { weather, set } = useGame();
  return (
    <button
      className="weather"
      title="Change weather"
      onClick={() =>
        set({
          weather: weathers[(weathers.indexOf(weather) + 1) % weathers.length],
        })
      }
    >
      <Icon
        name={
          weather === "Night"
            ? "moon"
            : weather === "Light rain" || weather === "Cloudy"
              ? "cloud"
              : "sun"
        }
      />
      {weather}
      <Icon name="down" />
    </button>
  );
}
function Instruments() {
  const game = useGame();
  const { tour } = game;
  const target = medals.find((tier) => tier.time >= tour.seconds);
  return (
    <>
      {game.mode === "Challenge Mode" && (
        <section className="challenge" aria-label="Timed kilometre">
          <div>
            <b>Sector {tour.sector}</b>
            <strong>{tour.seconds.toFixed(1)} s</strong>
            <span>
              {target
                ? target.name + " " + target.time + " s"
                : "Finish the split"}
            </span>
          </div>
          <div className="meter">
            <i
              style={{
                transform: "scaleX(" + tour.metres / sectorLength + ")",
              }}
            />
          </div>
          <div>
            <span>{Math.ceil(sectorLength - tour.metres)} m left</span>
            <span>
              {tour.chain > 0 && (
                <b>
                  ×{tour.chain} · {Math.ceil(tour.chainTime)}s　
                </b>
              )}
              {game.score.toLocaleString()} pts
            </span>
          </div>
        </section>
      )}
      <footer className="hud" inert={game.phase === "paused"}>
        <div className="journey">
          <span className="hud-label">
            <Icon name="road" />
            {zoneAt(game.distance * 1000 + 20).name}
          </span>
          <strong>
            {game.distance.toFixed(2)} <small>km</small>
          </strong>
          <button
            className="music"
            onClick={() => game.set({ music: !game.music })}
          >
            <span className={game.music ? "equalizer playing" : "equalizer"}>
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
            {game.music
              ? game.youtubeSource
                ? "YouTube soundtrack"
                : game.station
              : "Music paused"}
            <kbd>M</kbd>
          </button>
        </div>
        <div className="instruments">
          {game.cannon && (
            <div className="ring-counter">
              <Icon name="pulse" />
              <kbd>{game.controller ? "X" : "Space"}</kbd> Pulse{" "}
              <span>
                {game.rings} {game.rings === 1 ? "ring" : "rings"}
              </span>
            </div>
          )}
          <div className="rpm" aria-label={Math.round(game.rpm) + " rpm"}>
            {Array.from({ length: 32 }, (_, i) => (
              <i key={i} className={(game.rpm / 7000) * 32 > i ? "lit" : ""} />
            ))}
          </div>
          <div className="speed">
            <span className="gear">
              {game.transmission === "Manual" ? "M" : "D"}
              {game.gear}
            </span>
            <strong>
              {Math.round(game.speed).toString().padStart(3, "0")}
            </strong>
            <span>km/h</span>
          </div>
          <div className={game.boosting ? "boost active" : "boost"}>
            <Icon name="bolt" />
            {game.cooling ? "Charging" : "Boost"}
            <div className="meter">
              <i style={{ transform: "scaleX(" + game.charge + ")" }} />
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

export function Interface() {
  const game = useGame();
  const ready = game.phase === "ready";
  const [panel, setPanel] = useState<"controls" | "music" | "options" | null>(
    null,
  );
  const [audioError, setAudioError] = useState("");
  const [needsAudio, setNeedsAudio] = useState(false);
  useEffect(() => {
    if (!needsAudio) return;
    const resume = () => {
      void audio
        .start()
        .then(() => setNeedsAudio(false))
        .catch(() => setAudioError("Audio unavailable."));
    };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
    };
  }, [needsAudio]);
  const toggle = (next: typeof panel) => setPanel(panel === next ? null : next);
  useEffect(() => {
    if (!panel) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        setPanel(null);
      }
    };
    window.addEventListener("keydown", dismiss, true);
    return () => window.removeEventListener("keydown", dismiss, true);
  }, [panel]);
  useEffect(() => {
    setPanel(null);
  }, [game.phase]);
  async function begin(mode?: DriveMode) {
    game.start(mode);
    try {
      await audio.start();
      setNeedsAudio(audio.needsGesture);
      setAudioError("");
    } catch {
      setAudioError("Audio unavailable. Your drive is ready.");
    }
  }
  const settings = game.phase === "paused" || panel === "options";
  return (
    <div
      className={"interface " + (ready ? "is-ready" : "")}
      data-ui
      data-controller={game.controller || undefined}
    >
      {!ready && game.camera === "Cockpit" && game.weather === "Light rain" && (
        <WindshieldRain />
      )}
      <header className="topbar" inert={settings}>
        <a href="./" aria-label="AFTERGLOW home">
          <img src="/favicon.svg" alt="" />
          AFTERGLOW
        </a>
        <div className="top-actions">
          <button
            aria-expanded={panel === "controls"}
            onClick={() => toggle("controls")}
            aria-label="Show controls"
          >
            <Icon name={game.controller ? "pad" : "keys"} />
            <span>Controls</span>
          </button>
          <button
            aria-label="Soundtrack"
            aria-expanded={panel === "music"}
            aria-controls="soundtrack"
            onClick={() => toggle("music")}
          >
            <Icon name="sound" />
            <span>Soundtrack</span>
          </button>
          {!settings && <Fullscreen />}
          {ready ? (
            <button aria-label="Settings" onClick={() => toggle("options")}>
              <Icon name="settings" />
              <span>Settings</span>
            </button>
          ) : (
            <button onClick={game.pause} aria-label="Pause drive">
              <Icon name="pause" />
              <span>Pause</span>
            </button>
          )}
        </div>
      </header>
      {ready && (
        <>
          <section className="welcome" inert={settings}>
            <p className="route-label">
              {game.controller ? "Controller connected" : "Alpine foothills"}
            </p>
            <h1>
              Take the long
              <br />
              <em>way home.</em>
            </h1>
            <div className="launch">
              <div
                className="transmission-choice"
                role="group"
                aria-label="Transmission selection"
              >
                <button
                  aria-pressed={game.transmission === "Automatic"}
                  onClick={() => game.set({ transmission: "Automatic" })}
                >
                  Automatic
                </button>
                <button
                  aria-label="Manual · 9 up / 0 down"
                  aria-pressed={game.transmission === "Manual"}
                  onClick={() => game.set({ transmission: "Manual" })}
                >
                  Manual
                </button>
                {game.transmission === "Manual" && (
                  <small>
                    {game.controller ? "RB up / LB down" : "9 up / 0 down"}
                  </small>
                )}
              </div>
              <div className="start-actions">
                <button
                  className="primary"
                  onClick={() => void begin("Endless Drive")}
                >
                  {game.controller && <kbd aria-hidden="true">A</kbd>}Start
                  driving
                  <Icon name="arrow" />
                </button>
                <button
                  className="secondary"
                  onClick={() => void begin("Cruise Mode")}
                >
                  <Icon name="cruise" />
                  Just cruise
                </button>
              </div>
              <button
                className="time-trial"
                onClick={() => void begin("Challenge Mode")}
              >
                <Icon name="flag" />
                Challenge
                <span>
                  {game.best
                    ? "Best  " + game.best.toFixed(2) + " s"
                    : "1 km time trial"}
                </span>
              </button>
            </div>
          </section>
          <footer className="landing-footer" inert={settings}>
            <div>
              <WeatherSwitch />
              <a href="/assets/credits.html" target="_blank" rel="noreferrer">
                Credits
              </a>
            </div>
            <div className="paint-panel">
              <div className="car-label">
                {game.trim === "GT" ? "Grand Tourer" : "Sport RS"}
                <span>{game.paint}</span>
              </div>
              <Garage />
            </div>
          </footer>
        </>
      )}
      {game.phase === "driving" && (
        <>
          <div className="drive-status">
            <WeatherSwitch />
            <button
              onClick={() =>
                game.set({
                  camera:
                    cameras[
                      (cameras.indexOf(game.camera) + 1) % cameras.length
                    ],
                })
              }
              title="Change camera · C"
            >
              <Icon name="camera" />
              {game.camera}
            </button>
          </div>
          {game.distance < 0.015 && game.mode !== "Cruise Mode" && (
            <div className="hint">
              {game.controller ? (
                <>
                  <kbd>RT / LT</kbd> Gas &amp; brake <kbd>A</kbd> Boost{" "}
                  <kbd>Y</kbd> Camera
                </>
              ) : (
                <>
                  <kbd>W A S D</kbd> Drive <kbd>Shift</kbd> Boost <kbd>C</kbd>{" "}
                  Camera
                </>
              )}
              {game.transmission === "Manual" && (
                <>
                  <kbd>{game.controller ? "LB / RB" : "9 / 0"}</kbd> Shift
                </>
              )}
            </div>
          )}
        </>
      )}
      <Soundtrack open={panel === "music"} close={() => setPanel(null)} />
      {panel === "controls" && (
        <aside className="help">
          <button onClick={() => setPanel(null)} aria-label="Close controls">
            <Icon name="close" />
          </button>
          <h2>Driving guide</h2>
          <ControllerCheck />
          <p>
            W / ↑ Accelerate　 S / ↓ Brake
            <br />A D / ← → Steer　 Shift + gas Boost
            <br />
            Space Fire pulse　 F Rev
            <br /> C Camera　 R Reset
            <br />9 Upshift　 0 Downshift (Manual)
            <br />M Music　 N Next station　 Esc Pause
          </p>
          <p>Alt + Enter toggles fullscreen.</p>
          <p>
            Controller · Press a button to connect. Use the D-pad or left stick
            to navigate, A to select and B to go back. Left and right adjust
            settings.
          </p>
          <p>
            Steer with the left stick. RT accelerates, LT brakes, A boosts, X
            fires, B revs and Y changes view. Bumpers shift, R3 resets and Start
            pauses or resumes. D-pad left and right change stations, down
            toggles music.
          </p>
          <p>
            Line up with a glowing ring and hold Space, click the road or tap
            Fire. Each hit adds 22% boost and earns 150 points in Challenge.
            Switch off the cannon in Settings for a scenic drive.
          </p>
          <p>
            Keep right. Cruise matches traffic ahead. Select RS for faster
            acceleration and tighter steering.
          </p>
          <p>
            In Challenge, beat 27, 34 or 42 seconds per kilometre for gold,
            silver or bronze. Pass within 10 seconds to build a streak up to ×5.
            Close passes double the points and refill more boost.
          </p>
          <p>
            Contact breaks the streak. Cones and rails cost 1 second, traffic
            costs 2 and resetting costs 3.
          </p>
        </aside>
      )}
      {settings && (
        <div className="pause-backdrop">
          <section
            className="pause-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Drive settings"
          >
            <div className="pause-title">
              <div>
                <p>
                  {ready
                    ? "Before you go"
                    : game.mode + "  ·  " + game.distance.toFixed(2) + " km"}
                </p>
                <h2>{ready ? "Drive settings" : "Drive paused"}</h2>
              </div>
              <div className="dialog-actions">
                <Fullscreen />
                <button
                  onClick={() => (ready ? setPanel(null) : void begin())}
                  aria-label="Close settings"
                >
                  <Icon name="close" />
                </button>
              </div>
            </div>
            {game.controller && (
              <p className="controller-guide">
                D-pad ↕ Move　 ← → Adjust　 A Select　 B Back
              </p>
            )}
            {!ready && game.mode === "Challenge Mode" && (
              <p className="split-summary">
                {game.score} pts　{game.tour.passes} passes　
                {game.best
                  ? "Best kilometre " + game.best.toFixed(2) + " s"
                  : "Gold under 27 s"}
              </p>
            )}
            <Settings />
            <div className="pause-footer">
              {ready ? (
                <button className="primary" onClick={() => setPanel(null)}>
                  Done
                </button>
              ) : (
                <>
                  <button onClick={() => restartDrive("ready")}>
                    Main menu
                  </button>
                  <button
                    onClick={() => {
                      resetVehicle();
                      void begin();
                    }}
                  >
                    Reset car
                  </button>
                  <button onClick={() => restartDrive()}>Restart drive</button>
                  <button className="primary" onClick={() => void begin()}>
                    Back to the road
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {!ready && <Instruments />}
      {game.message && !settings && (
        <div className="toast" role="status">
          {game.message}
        </div>
      )}
      {needsAudio && !audioError && game.phase === "driving" && (
        <button
          className="enable-audio"
          onClick={() => void audio.start().then(() => setNeedsAudio(false))}
        >
          <Icon name="sound" />
          Enable sound
        </button>
      )}
      {audioError && (
        <div className="audio-error" role="status">
          {audioError}
        </div>
      )}
      {game.phase === "driving" && (
        <div className="touch-controls">
          {game.transmission === "Manual" && (
            <div className="touch-gears">
              <button onClick={() => shiftGear(-1)} aria-label="Downshift">
                −
              </button>
              <button onClick={() => shiftGear(1)} aria-label="Upshift">
                +
              </button>
            </div>
          )}
          {game.cannon && (
            <button
              className="touch-fire"
              aria-label="Fire pulse"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                tapFire();
                input.fire = true;
              }}
              onLostPointerCapture={() => {
                input.fire = false;
              }}
            >
              <Icon name="pulse" />
              Fire
            </button>
          )}
          {(["left", "right", "boost", "brake", "throttle"] as const).map(
            (key) => (
              <button
                key={key}
                aria-label={key}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  input[key] = true;
                }}
                onLostPointerCapture={() => {
                  input[key] = false;
                }}
              >
                {
                  {
                    left: "←",
                    right: "→",
                    boost: <Icon name="bolt" />,
                    brake: "Brake",
                    throttle: "Gas",
                  }[key]
                }
              </button>
            ),
          )}
        </div>
      )}
      {!game.loaded && (
        <div className="loading" role="status">
          <img src="/favicon.svg" alt="" />
          AFTERGLOW<small>Preparing the mountain pass</small>
        </div>
      )}
    </div>
  );
}
