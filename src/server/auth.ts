import crypto from "node:crypto";

const SESSION_COOKIE = "storyforge_session";

export function getSessionCookieName() {
  return SESSION_COOKIE;
}

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, passwordHash: string) {
  const [salt, stored] = passwordHash.split(":");
  if (!salt || !stored) {
    return false;
  }
  const candidate = crypto.scryptSync(password, salt, 64);
  const storedBuffer = Buffer.from(stored, "hex");
  if (candidate.length !== storedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidate, storedBuffer);
}
