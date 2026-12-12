import { useEffect, useState } from "react";
import { Icon } from "./Icons";

export function Fullscreen() {
  const [active, setActive] = useState(!!document.fullscreenElement);
  const [blocked, setBlocked] = useState(false);
  const supported = document.fullscreenEnabled;
  async function toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setBlocked(true);
    }
  }
  useEffect(() => {
    if (!supported) return;
    const sync = () => {
      setActive(!!document.fullscreenElement);
      setBlocked(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.altKey && e.key === "Enter" && !e.repeat) {
        e.preventDefault();
        void toggle();
      }
    };
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("keydown", key);
    };
  }, [supported]);
  useEffect(() => {
    if (!blocked) return;
    const timer = setTimeout(() => setBlocked(false), 4500);
    return () => clearTimeout(timer);
  }, [blocked]);
  if (!supported) return null;
  const label = active ? "Exit fullscreen" : "Enter fullscreen";
  return (
    <>
      <button
        className="fullscreen"
        aria-label={label}
        title={label + " · Alt + Enter"}
        onClick={() => void toggle()}
      >
        <Icon name={active ? "shrink" : "expand"} />
      </button>
      {blocked && (
        <span className="fullscreen-note" role="status">
          Click the fullscreen icon or press Alt + Enter.
        </span>
      )}
    </>
  );
}
