export type YouTubeSource = { url: string } & (
  | { kind: "video"; videoId: string }
  | {
      kind: "playlist";
      listId: string;
      videoId: string | null;
      index: number | null;
    }
);

const youtubeHosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
]);
const videoIdPattern = /^[\w-]{11}$/;
const listIdPattern = /^[\w-]{2,160}$/;

export function parseYouTubeSource(value: string): YouTubeSource | null {
  const text = value.trim();
  let link: URL;
  try {
    link = new URL(text.includes("://") ? text : "https://" + text);
  } catch {
    return null;
  }
  if (
    !youtubeHosts.has(link.hostname) ||
    (link.protocol !== "https:" && link.protocol !== "http:") ||
    link.username ||
    link.password ||
    link.port
  )
    return null;

  const path = link.pathname.replace(/\/$/, "");
  let videoId: string | null;
  if (link.hostname.endsWith("youtu.be")) {
    videoId = path.slice(1);
  } else if (path === "/watch") {
    videoId = link.searchParams.get("v");
  } else if (path === "/playlist" || path === "/embed/videoseries") {
    videoId = null;
  } else {
    const match = path.match(/^\/(?:shorts|live|embed)\/([\w-]+)$/);
    if (!match) return null;
    videoId = match[1];
  }
  if (videoId !== null && !videoIdPattern.test(videoId)) return null;
  const listId = link.searchParams.get("list");
  if (listId !== null && !listIdPattern.test(listId)) return null;

  const canonical = new URL(
    videoId ? "/watch" : "/playlist",
    "https://www.youtube.com",
  );
  if (videoId) canonical.searchParams.set("v", videoId);
  if (!listId)
    return videoId ? { kind: "video", videoId, url: canonical.href } : null;

  canonical.searchParams.set("list", listId);
  const position = Number(link.searchParams.get("index"));
  const index =
    Number.isSafeInteger(position) && position > 0 ? position : null;
  if (index !== null) canonical.searchParams.set("index", String(index));
  return { kind: "playlist", listId, videoId, index, url: canonical.href };
}

export function youtubeEmbedUrl(source: YouTubeSource, origin: string) {
  const url = new URL(
    source.videoId ? "/embed/" + source.videoId : "/embed/videoseries",
    "https://www.youtube.com",
  );
  url.searchParams.set("enablejsapi", "1");
  url.searchParams.set("playsinline", "1");
  url.searchParams.set("origin", origin);
  if (source.kind === "playlist") {
    url.searchParams.set("listType", "playlist");
    url.searchParams.set("list", source.listId);
    if (source.index !== null)
      url.searchParams.set("index", String(source.index - 1));
  }
  return url.href;
}

type PlayerEvent = { target: YouTubePlayer };

export type YouTubePlayer = {
  nextVideo(): void;
  previousVideo(): void;
  seekTo(time: number, allowSeekAhead: boolean): void;
  getVideoData?(): { title?: string };
  destroy(): void;
  getPlayerState(): number;
  pauseVideo(): void;
  playVideo(): void;
  setVolume(volume: number): void;
};

type YouTubeApi = {
  Player: new (
    frame: HTMLIFrameElement,
    options: {
      events: {
        onAutoplayBlocked(): void;
        onReady(event: PlayerEvent): void;
        onError(event: PlayerEvent & { data: number }): void;
        onStateChange(event: PlayerEvent & { data: number }): void;
      };
    },
  ) => YouTubePlayer;
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiRequest: Promise<YouTubeApi> | undefined;

export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiRequest ??= new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement("script");
    const previousCallback = window.onYouTubeIframeAPIReady;
    const cleanup = () => {
      window.clearTimeout(timeout);
      window.onYouTubeIframeAPIReady = previousCallback;
    };
    const fail = () => {
      cleanup();
      script.remove();
      apiRequest = undefined;
      reject(new Error("YouTube did not load."));
    };
    const timeout = window.setTimeout(fail, 12000);
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = fail;
    window.onYouTubeIframeAPIReady = () => {
      if (!window.YT?.Player) {
        fail();
        return;
      }
      cleanup();
      resolve(window.YT);
      previousCallback?.();
    };
    document.head.append(script);
  });
  return apiRequest;
}
