// A straight two-stop fade (from-black/70 to-transparent) leaves a visible edge where it ends,
// because the darkness stops changing all at once. These stops follow an ease curve instead,
// so the fade dies out gradually and the edge disappears.
const POS = [0, 19, 34, 47, 56.5, 65, 73, 80.2, 86.1, 91, 95.2, 98.2, 100];
const ALPHA = [1, 0.738, 0.541, 0.382, 0.278, 0.194, 0.126, 0.075, 0.042, 0.021, 0.008, 0.002, 0];

type Direction = "to top" | "to bottom" | "to left" | "to right";

/**
 * An eased `linear-gradient`: `color` at `opacity` where the fade starts (`start`, in % along
 * `direction`), dying out smoothly to fully transparent at `end`.
 * `easedFade("to top", "#000", 0.7, 0, 50)` darkens the bottom half of a cover.
 */
export function easedFade(direction: Direction, color: string, opacity = 1, start = 0, end = 100): string {
  const stops = POS.map((p, i) => {
    const at = +(start + ((end - start) * p) / 100).toFixed(2);
    const pct = +(opacity * ALPHA[i] * 100).toFixed(2);
    return `color-mix(in oklab, ${color} ${pct}%, transparent) ${at}%`;
  });
  return `linear-gradient(${direction}, ${stops.join(", ")})`;
}

/** An even veil of `color` at `opacity`, to stack under an eased fade. */
export function veil(color: string, opacity: number): string {
  const c = `color-mix(in oklab, ${color} ${+(opacity * 100).toFixed(2)}%, transparent)`;
  return `linear-gradient(${c}, ${c})`;
}
