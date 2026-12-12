import { random } from "../game/simulation";
const droplets = Array.from({ length: 32 }, (_, i) => ({
  x: random(i * 7) * 100,
  y: random(i * 17 + 1) * 80,
  size: 3 + random(i * 31) * 7,
  delay: -random(i + 5) * 12,
}));
export function WindshieldRain() {
  return (
    <div className="windshield-rain" aria-hidden="true">
      {droplets.map((drop, i) => (
        <i
          key={i}
          style={{
            left: drop.x + "%",
            top: drop.y + "%",
            width: drop.size,
            height: drop.size * 1.4,
            animationDelay: drop.delay + "s",
          }}
        />
      ))}
    </div>
  );
}
