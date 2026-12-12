// Timed kilometres run back to back. A slow split never interrupts the drive.
export const sectorLength = 1000;
export const medals = [
  { name: "Gold", time: 27, points: 1000 },
  { name: "Silver", time: 34, points: 600 },
  { name: "Bronze", time: 42, points: 300 },
];

export function newTour() {
  return {
    sector: 1,
    metres: 0,
    seconds: 0,
    chain: 0,
    chainTime: 0,
    points: 0,
    passes: 0,
  };
}
export type Tour = ReturnType<typeof newTour>;

export function breakChain(tour: Tour, penalty: number) {
  tour.chain = 0;
  tour.chainTime = 0;
  tour.seconds += penalty;
}

export function overtake(tour: Tour, close: boolean) {
  tour.chain = Math.min(5, tour.chain + 1);
  tour.chainTime = 10;
  tour.passes++;
  const points = (close ? 200 : 100) * tour.chain;
  tour.points += points;
  return points;
}

export function runSector(tour: Tour, travel: number, dt: number) {
  tour.chainTime = Math.max(0, tour.chainTime - dt);
  if (!tour.chainTime) tour.chain = 0;
  if (!travel && !tour.metres && tour.sector === 1) return;
  tour.metres += travel;
  tour.seconds += dt;
  if (tour.metres < sectorLength) return;
  tour.metres -= sectorLength;
  const remainder = (dt * tour.metres) / travel;
  const time = tour.seconds - remainder;
  const medal = medals.find((tier) => time <= tier.time);
  tour.points += medal?.points ?? 0;
  tour.seconds = remainder;
  return { sector: tour.sector++, time, medal };
}
