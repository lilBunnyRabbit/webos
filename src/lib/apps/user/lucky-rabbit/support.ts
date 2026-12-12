import type { Ritual } from "./seed";

export type Support = Record<Ritual, string | null>;

export const CHECKING: Support = {
  draw: null,
  type: null,
  tap: null,
  shake: "Checking for a motion sensor.",
  breathe: "Checking for a microphone.",
  look: "Checking for a camera.",
};

const MOTION_WAIT_MS = 1000;

interface MotionPermission {
  requestPermission?: () => Promise<PermissionState>;
}

function motion_permission(): MotionPermission["requestPermission"] {
  const type = (globalThis as unknown as { DeviceMotionEvent?: MotionPermission }).DeviceMotionEvent;
  return typeof type?.requestPermission === "function" ? type.requestPermission.bind(type) : undefined;
}

// Safari only grants motion from a tap, so it is asked when the ritual starts, never while probing.
export async function request_motion(): Promise<boolean> {
  const request = motion_permission();
  return !request || (await request()) === "granted";
}

// Desktop Chrome has DeviceMotionEvent but no sensor: it fires nothing, or one event of nulls.
function probe_motion(): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (found: boolean) => {
      clearTimeout(timer);
      window.removeEventListener("devicemotion", on_motion);
      resolve(found);
    };
    const on_motion = (event: DeviceMotionEvent) => {
      if (event.accelerationIncludingGravity?.x != null) finish(true);
    };
    const timer = setTimeout(() => finish(false), MOTION_WAIT_MS);
    window.addEventListener("devicemotion", on_motion);
  });
}

async function motion_support(): Promise<string | null> {
  if (!("DeviceMotionEvent" in window)) return "This browser can't read motion.";
  if (motion_permission() || (await probe_motion())) return null;
  return "No motion sensor here. Shake works on phones and tablets.";
}

async function media_support(): Promise<Pick<Support, "breathe" | "look">> {
  if (!navigator.mediaDevices?.getUserMedia) {
    return { breathe: "This browser can't use a microphone.", look: "This browser can't use a camera." };
  }
  const devices = await navigator.mediaDevices.enumerateDevices().catch(() => null);
  const has = (kind: MediaDeviceKind) => devices === null || devices.some((device) => device.kind === kind);
  return {
    breathe: has("audioinput") ? null : "No microphone found.",
    look: has("videoinput") ? null : "No camera found.",
  };
}

export async function check_support(): Promise<Support> {
  const [shake, media] = await Promise.all([motion_support(), media_support()]);
  return { draw: null, type: null, tap: null, shake, ...media };
}

export function media_error(reason: unknown, device: "microphone" | "camera"): string {
  const name = reason instanceof DOMException ? reason.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return `The ${device} was blocked. Allow it in the browser's site settings and try again.`;
  if (name === "NotFoundError" || name === "OverconstrainedError") return `No ${device} found.`;
  if (name === "NotReadableError") return `The ${device} is busy in another app.`;
  return `Couldn't start the ${device}.`;
}
