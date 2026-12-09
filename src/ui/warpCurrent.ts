import { chance } from "@andornaut/game-kit/runtime/random";

import { WARP_COLOURS } from "../data/uiColours.ts";

const TAU = 2 * Math.PI;
const angles = Array.from({ length: 48 }, (_, i) => (i * TAU) / 48);
const radii = [210, 170, 136, 102, 80, 55, 35, 21];
const CURRENT_SPEED = 1.2;

export function createWarpCurrent(seed: number) {
  // Keep the authored cosmetic sequence local to this play, including for seed zero.
  let state = seed || 1;
  const next = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
  const direction = chance(next, 0.5) ? -1 : 1;
  const bands = radii.map((radius, i) => {
    const size = radius * (0.95 + next() * 0.1);
    const phase = TAU * next();
    const speed = direction * (0.95 + 0.9 * next()) * (1 + i * 0.065);
    const bend = 0.22 + 0.16 * next();
    const drift = (10 - i) * (0.7 + next() * 0.65);
    return { bend, counterflow: i % 3 === 1 ? -1 : 1, drift, phase, size, speed };
  });
  const x = new Float64Array(angles.length);
  const y = new Float64Array(angles.length);

  return (ctx: CanvasRenderingContext2D, width: number, height: number, seconds: number) => {
    const t = seconds * CURRENT_SPEED;
    const scaleX = width / 360;
    const scaleY = height / 180;
    ctx.fillStyle = WARP_COLOURS.currentField;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < bands.length; i++) {
      const band = bands[i]!;
      const slow = Math.sin(1.31 * t + band.phase);
      const surge = Math.sin(3.53 * t + band.phase) * Math.sin(0.93 * t - band.phase);
      const turn = band.speed * t + band.phase + 0.46 * surge;
      const lag = turn * band.counterflow;
      const cx = 180 + band.drift * Math.sin(t * 1.47 + band.phase);
      const cy = 90 + band.drift * 0.45 * Math.cos(t * 2.13 + band.phase);
      for (let j = 0; j < angles.length; j++) {
        const angle = angles[j]!;
        const fold = Math.sin(2 * angle + lag);
        const flow = angle + band.bend * fold + 0.13 * Math.cos(3 * angle - turn);
        const distance =
          band.size *
          (1 +
            0.2 * fold +
            0.14 * Math.cos(3 * angle - 0.81 * turn) +
            0.085 * surge * Math.sin(5 * angle + band.phase) +
            0.085 * slow);
        x[j] = scaleX * (cx + 1.08 * distance * Math.cos(flow));
        y[j] = scaleY * (cy + 0.72 * distance * Math.sin(flow));
      }
      ctx.beginPath();
      const last = angles.length - 1;
      ctx.moveTo((x[last]! + x[0]!) / 2, (y[last]! + y[0]!) / 2);
      for (let j = 0; j < angles.length; j++) {
        const next = (j + 1) % angles.length;
        ctx.quadraticCurveTo(x[j]!, y[j]!, (x[j]! + x[next]!) / 2, (y[j]! + y[next]!) / 2);
      }
      ctx.closePath();
      ctx.fillStyle = WARP_COLOURS.currentBands[i]!;
      ctx.fill();
    }
  };
}
