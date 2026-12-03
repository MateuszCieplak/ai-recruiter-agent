#!/usr/bin/env node
// Użycie: node scripts/gen-token.mjs <label> <api|web> [daily=200] [expires=ISO, domyślnie +30 dni]
// Wypisuje losowy token (pokaż go odbiorcy JEDEN raz) oraz wpis JSON do ACCESS_TOKENS (tylko hash SHA-256).
import { createHash, randomBytes } from "node:crypto";

function fail(msg) {
  console.error(`Błąd: ${msg}`);
  console.error("Użycie: node scripts/gen-token.mjs <label> <api|web> [daily] [expires ISO-8601]");
  process.exit(1);
}

const [label, kind, dailyArg, expiresArg] = process.argv.slice(2);
if (!label || !/^[A-Za-z0-9_.-]{1,64}$/.test(label)) fail("label: 1–64 znaki [A-Za-z0-9_.-]");
if (kind !== "api" && kind !== "web") fail("kind musi być 'api' albo 'web'");

const daily = dailyArg === undefined ? 200 : Number(dailyArg);
if (!Number.isInteger(daily) || daily <= 0 || daily > 100000) fail("daily: dodatnia liczba całkowita");

let expires;
if (expiresArg) {
  const t = Date.parse(expiresArg);
  if (!Number.isFinite(t)) fail("expires: niepoprawna data ISO-8601");
  if (t <= Date.now()) fail("expires: data musi być w przyszłości");
  expires = new Date(t).toISOString();
} else {
  expires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
}

const token = `mkm_${randomBytes(32).toString("base64url")}`;
const sha256 = createHash("sha256").update(token, "utf8").digest("hex");
const entry = { label, kind, sha256, expires, daily };

console.log(kind === "web" ? "Kod logowania (token web):" : "Token API (Authorization: Bearer ...):");
console.log(token);
console.log("");
console.log("Wpis do ACCESS_TOKENS (dołącz do tablicy JSON w zmiennych środowiskowych Vercel):");
console.log(JSON.stringify(entry));
