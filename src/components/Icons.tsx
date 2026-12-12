const paths = {
  play: "M6 4l13 8-13 8Z",
  skip: "M5 5l11 7-11 7ZM19 5v14",
  previous: "M19 5 8 12l11 7ZM5 5v14",
  files:
    "M9 17V5l11-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0",

  expand: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  shrink: "M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4",
  pad: "M8 6h8c3 0 4 2 5 7l1 4c.5 3-2 4-4 2l-3-3H9l-3 3c-2 2-4.5 1-4-2l1-4c1-5 2-7 5-7ZM6 11h4m-2-2v4m7-1h.2m2-2h.2",

  pulse:
    "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6M11 12h2",
  keys: "M3 5h18v14H3z M6 9h1m2 0h1m2 0h1m2 0h1m2 0h.1M6 12h1m2 0h1m2 0h1m2 0h1m2 0h.1M8 15h8",
  sound: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  settings:
    "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  arrow: "M3 12h17m-7-7 7 7-7 7",
  cruise: "M2 13c3-6 7-6 10 0s7 6 10 0c-3-6-7-6-10 0s-7 6-10 0Z",
  flag: "M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4",
  moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",
  cloud: "M6 17a4.5 4.5 0 1 1 1-9 6 6 0 0 1 11 2 3.5 3.5 0 1 1 0 7Z",
  pause: "M8 5v14m8-14v14",
  camera: "M3 7h4l2-3h6l2 3h4v12H3Z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  bolt: "M14 2 5 14h6l-1 8 9-12h-6z",
  down: "m6 10 6 6 6-6",
  close: "M6 6l12 12M6 18 18 6",
  road: "M3 21 9 3m12 18L15 3m-3 0v2m0 4v3m0 4v5",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "pause" ? 3 : 1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
