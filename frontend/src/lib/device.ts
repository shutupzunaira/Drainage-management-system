/** Device capability checks used to skip heavy visuals on low-end phones. */

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

interface NavigatorExtras {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
}

/**
 * True for devices where the WebGL hero would hurt more than help:
 * small/touch screens, ≤4 GB RAM, ≤4 cores, Save-Data, or slow networks.
 */
export function isLowEndDevice(): boolean {
  if (typeof window === "undefined") return true;
  const nav = navigator as Navigator & NavigatorExtras;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const small = window.innerWidth < 900;
  const memory = nav.deviceMemory !== undefined && nav.deviceMemory <= 4;
  const cores = (nav.hardwareConcurrency ?? 8) <= 4;
  const saveData = !!nav.connection?.saveData;
  const slow = /(^|-)2g|3g/.test(nav.connection?.effectiveType ?? "");
  return coarse || small || memory || cores || saveData || slow;
}

export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}
