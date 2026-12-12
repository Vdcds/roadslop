import { create } from "zustand";
import type { YouTubeSource } from "../audio/youtube";
import { newTour, type Tour } from "../game/tour";

export const cameras = ["Chase", "Hood", "Cockpit", "Cinematic"] as const;
export const weathers = [
  "Golden hour",
  "Blue hour",
  "Cloudy",
  "Light rain",
  "Night",
] as const;
export const paints = {
  Vermilion: "#d43821",
  Pearl: "#e4e2d9",
  Midnight: "#183961",
  Juniper: "#156053",
  Graphite: "#383843",
};
export const stations = [
  "Sunset Run",
  "Night Signal",
  "Evening frequencies",
] as const;
export type Weather = (typeof weathers)[number];
export type CameraMode = (typeof cameras)[number];
export type DriveMode = "Endless Drive" | "Cruise Mode" | "Challenge Mode";
export type Difficulty = "Scenic" | "Balanced" | "Rush Hour";
export type Transmission = "Automatic" | "Manual";
export type Quality = "Low" | "Medium" | "High";
type Settings = {
  transmission: Transmission;
  weather: Weather;
  camera: CameraMode;
  mode: DriveMode;
  difficulty: Difficulty;
  quality: Quality;
  density: number;
  engineVolume: number;
  musicVolume: number;
  environmentVolume: number;
  music: boolean;
  fm: boolean;
  youtubeSource: YouTubeSource | null;
  autoWeather: boolean;
  adaptiveGraphics: boolean;
  cannon: boolean;
  rumble: boolean;
  paint: keyof typeof paints;
  trim: "GT" | "RS";
  station: (typeof stations)[number];
  best: number;
};

type GameState = Settings & {
  phase: "ready" | "driving" | "paused";
  files: File[];
  localTrack: File | null;
  trackTitle: string;
  radioStatus: string;
  loaded: boolean;
  controller: boolean;
  speed: number;
  distance: number;
  gear: number;
  rpm: number;
  charge: number;
  boosting: boolean;
  cooling: boolean;
  score: number;
  rings: number;
  tour: Tour;
  message: string;
  set: (settings: Partial<Settings>) => void;
  start: (mode?: DriveMode) => void;
  pause: () => void;
};
const defaults: Settings = {
  transmission: "Automatic",
  weather: "Golden hour",
  camera: "Chase",
  mode: "Endless Drive",
  difficulty: "Balanced",
  quality: "Low",
  density: 0.55,
  engineVolume: 0.4,
  musicVolume: 0.48,
  environmentVolume: 0.35,
  music: true,
  fm: true,
  youtubeSource: null,
  autoWeather: false,
  adaptiveGraphics: true,
  cannon: true,
  rumble: true,
  paint: "Vermilion",
  trim: "GT",
  station: stations[0],
  best: 0,
};
const preferences = "afterglow.preferences.v2";
function readSettings() {
  const settings = { ...defaults };
  if (typeof window === "undefined") return settings;
  try {
    const data = JSON.parse(localStorage.getItem(preferences) ?? "{}");
    for (const [key, value] of Object.entries(defaults)) {
      const saved = data[key];
      if (
        (typeof value === "boolean" && typeof saved === "boolean") ||
        (typeof value === "number" &&
          Number.isFinite(saved) &&
          saved >= 0 &&
          (key === "best" || saved <= 1))
      )
        Object.assign(settings, { [key]: saved });
    }
    if (Object.hasOwn(paints, data.paint)) settings.paint = data.paint;
    if (stations.includes(data.station)) settings.station = data.station;
    if (["GT", "RS"].includes(data.trim)) settings.trim = data.trim;
    if (["Low", "Medium", "High"].includes(data.quality))
      settings.quality = data.quality;
    if (["Automatic", "Manual"].includes(data.transmission))
      settings.transmission = data.transmission;
    if (["Scenic", "Balanced", "Rush Hour"].includes(data.difficulty))
      settings.difficulty = data.difficulty;
  } catch {
    /* Storage is optional. */
  }
  return settings;
}

export const useGame = create<GameState>((set, get) => ({
  ...readSettings(),
  phase: "ready",
  files: [],
  localTrack: null,
  trackTitle: "",
  radioStatus: "",
  loaded: false,
  controller: false,
  speed: 0,
  distance: 0,
  gear: 1,
  rpm: 900,
  charge: 1,
  boosting: false,
  cooling: false,
  score: 0,
  rings: 0,
  tour: newTour(),
  message: "",
  set: (settings) => {
    set(settings);
    if (typeof window === "undefined") return;
    try {
      const state = get();
      const saved = Object.keys(defaults)
        .filter(
          (key) =>
            !["youtubeSource", "mode", "weather", "camera"].includes(key),
        )
        .map((key) => [key, state[key as keyof Settings]]);
      localStorage.setItem(
        preferences,
        JSON.stringify(Object.fromEntries(saved)),
      );
    } catch {
      /* Keep the current session usable in private browsing. */
    }
  },
  start: (mode) =>
    set((state) => ({ phase: "driving", mode: mode ?? state.mode })),
  pause: () =>
    set((state) => ({
      phase:
        state.phase === "driving"
          ? "paused"
          : state.phase === "paused"
            ? "driving"
            : state.phase,
    })),
}));
