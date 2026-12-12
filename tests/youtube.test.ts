import assert from "node:assert/strict";
import { test } from "node:test";
import { parseYouTubeSource, youtubeEmbedUrl } from "../src/audio/youtube";

test("YouTube Mix links keep the seed video, playlist, and position", () => {
  const source = parseYouTubeSource(
    "youtu.be/bM7SZ5SBzyY?list=RDbM7SZ5SBzyY&index=3&si=tracking",
  );
  assert.ok(source && source.kind === "playlist");
  assert.equal(source.url, "https://www.youtube.com/watch?v=bM7SZ5SBzyY&list=RDbM7SZ5SBzyY&index=3");
  const embed = new URL(youtubeEmbedUrl(source, "http://localhost:5173"));
  assert.equal(embed.pathname, "/embed/bM7SZ5SBzyY");
  assert.equal(embed.searchParams.get("list"), "RDbM7SZ5SBzyY");
  assert.equal(embed.searchParams.get("index"), "2");
  assert.equal(embed.searchParams.get("origin"), "http://localhost:5173");
});

test("YouTube Music, standalone playlists, and videos produce playable embed URLs", () => {
  const playlist = parseYouTubeSource("https://music.youtube.com/playlist?list=PLC77007E23FF423C6");
  const song = parseYouTubeSource("https://m.youtube.com/watch?v=bM7SZ5SBzyY");
  assert.ok(playlist && song);
  assert.equal(new URL(youtubeEmbedUrl(playlist, "http://localhost")).pathname, "/embed/videoseries");
  assert.equal(new URL(youtubeEmbedUrl(song, "http://localhost")).pathname, "/embed/bM7SZ5SBzyY");
});

test("malformed IDs and misleading YouTube hosts are rejected", () => {
  for (const url of [
    "https://youtube.com.example.org/watch?v=bM7SZ5SBzyY",
    "https://youtube.com@example.org/watch?v=bM7SZ5SBzyY",
    "https://youtube.com/watch?v=short",
    "http://youtube.com/playlist?list=RD%2Finvalid",
    "https://youtube.com/channel/bM7SZ5SBzyY",
  ]) assert.equal(parseYouTubeSource(url), null);
});
