import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export function appSecret(): string {
  const secret = process.env.APP_SECRET?.trim() ?? "";
  if (secret.length < 32) throw new Error("APP_SECRET must be at least 32 characters.");
  return secret;
}

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

function safeEqual(a: Buffer, b: Buffer) {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checks a hex HMAC-SHA256 signature without leaking how much of it matched. */
export const validHmac = (message: string, signature: string, secret: string) =>
  safeEqual(createHmac("sha256", secret).update(message).digest(), Buffer.from(/^[0-9a-f]{64}$/i.test(signature) ? signature : "", "hex"));

const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, SCRYPT, (error, key) => (error ? reject(error) : resolve(key))),
  );

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await derive(password, salt)).toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt = "", hash = ""] = stored.split(".");
  return safeEqual(await derive(password, Buffer.from(salt, "base64")), Buffer.from(hash, "base64"));
}

const encryptionKey = () => createHash("sha256").update(`encrypt:${appSecret()}`).digest();

export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decrypt(stored: string) {
  const data = Buffer.from(stored, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}

const sign = (payload: string) => createHmac("sha256", `turn:${appSecret()}`).update(payload).digest("base64url");

/** Proves an answer request follows a question that was already counted. */
export function createTurn(clientId: string, ttlMs = 120_000) {
  const payload = `${clientId}.${Date.now() + ttlMs}.${randomToken(9)}`;
  return `${payload}.${sign(payload)}`;
}

/** Returns the single-use id of a valid turn, or null. */
export function readTurn(turn: string, clientId: string): string | null {
  const parts = turn.split(".");
  if (parts.length !== 4) return null;
  const [owner, expires, nonce, signature] = parts as [string, string, string, string];
  if (!safeEqual(Buffer.from(sign(`${owner}.${expires}.${nonce}`)), Buffer.from(signature))) return null;
  if (owner !== clientId || Number(expires) < Date.now()) return null;
  return nonce;
}

/** WordPress keeps update details for up to a day, so the link has to outlive that. */
export function createDownload(clientId: string, ttlMs = 3 * 86_400_000) {
  const payload = `download.${clientId}.${Date.now() + ttlMs}`;
  return `${payload}.${sign(payload)}`;
}

export function validDownload(pass: string) {
  const [kind, clientId, expires, signature, ...rest] = pass.split(".");
  if (kind !== "download" || !clientId || !expires || !signature || rest.length) return false;
  return safeEqual(Buffer.from(sign(`${kind}.${clientId}.${expires}`)), Buffer.from(signature)) && Number(expires) > Date.now();
}
