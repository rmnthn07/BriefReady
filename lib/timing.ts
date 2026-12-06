/**
 * Single source of truth for the intro choreography (seconds).
 * Tuned against the reference video – tweak here to retime everything.
 */
export const T = {
  raysIn: 0.75, // sunburst rays draw in
  labelIn: 0.6, // "Haven Estates" fades up
  hold: 0.55, // pause with logo centred
  labelOut: 0.25, // wordmark disappears
  fly: 0.8, // logo travels to the sidebar slot
  reveal: 1.05, // circular clip-path reveal
  revealOverlap: 0.32, // reveal starts before logo fully lands
  stagger: 0.06, // content blur-in stagger
};

export const EASE = {
  out: "power3.out",
  inOut: "power3.inOut",
  expo: "expo.out",
};

export const EASE_BEZIER: [number, number, number, number] = [0.22, 1, 0.36, 1];
