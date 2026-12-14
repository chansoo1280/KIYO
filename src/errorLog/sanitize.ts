const CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const FRAME_PATTERN = /([\w.-]+\.(?:js|mjs|cjs|jsx|ts|tsx)):(\d{1,7}):(\d{1,7})/;
const MAX_FRAMES = 5;

function readStringProp(value: unknown, key: string, allowNumber = false): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  try {
    const prop = (value as Record<string, unknown>)[key];
    if (typeof prop === "string") return prop;
    if (allowNumber && typeof prop === "number" && Number.isInteger(prop)) return `CODE_${prop}`;
  } catch {
    return undefined;
  }
  return undefined;
}

function asCode(candidate: string | undefined): string | undefined {
  if (candidate === undefined) return undefined;
  return CODE_PATTERN.test(candidate) ? candidate : undefined;
}

export function toKind(err: unknown): string {
  let data: unknown;
  try {
    data = typeof err === "object" && err !== null ? (err as { data?: unknown }).data : undefined;
  } catch {
    data = undefined;
  }
  const candidates = [
    readStringProp(err, "code"),
    readStringProp(err, "errorCode", true),
    readStringProp(data, "errorCode", true),
    readStringProp(err, "name"),
  ];
  for (const candidate of candidates) {
    const code = asCode(candidate);
    if (code) return code;
  }
  if (typeof err === "string") return "StringThrown";
  return "UNKNOWN";
}

export function toFrames(err: unknown): string[] {
  const stack = readStringProp(err, "stack");
  if (!stack) return [];
  const lines = stack.split("\n").slice(1);
  const frames: string[] = [];
  for (const line of lines) {
    const match = FRAME_PATTERN.exec(line);
    if (!match) continue;
    frames.push(`${match[1]}:${match[2]}:${match[3]}`);
    if (frames.length >= MAX_FRAMES) break;
  }
  return frames;
}

const SAFE_SEGMENT = /^[a-z][a-z-]{0,31}$/;

export function toRoute(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] ?? "";
  const segments = path.split("/").filter((segment) => segment.length > 0);
  if (segments.length === 0) return "/";
  return `/${segments.map((segment) => (SAFE_SEGMENT.test(segment) ? segment : ":id")).join("/")}`;
}

const ENV_PATTERN = /[^\x20-\x7E]/g;

export function toEnvValue(value: unknown): string {
  if (typeof value !== "string") return "unknown";
  const cleaned = value.replace(ENV_PATTERN, "").trim().slice(0, 64);
  return cleaned.length > 0 ? cleaned : "unknown";
}
