// Security utilities: salted SHA-256 PIN hashing, weak PIN detection, lockout, recovery codes, WebAuthn biometrics

const PIN_SALT = 'tallyo-local-pin-v2::';
const RECOVERY_SALT = 'tallyo-recovery-v2::';

// Pure JS SHA-256 fallback so hashing works synchronously & even on non-HTTPS origins
function rightRotate(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

export function sha256Hex(ascii: string): string {
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, number> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let msg = ascii + '\x80';
  while ((msg.length % 64) - 56) msg += '\x00';
  for (let i = 0; i < msg.length; i++) {
    const j = msg.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export function hashPin(pin: string): string {
  return sha256Hex(`${PIN_SALT}${pin}`);
}

export function verifyPinHash(pin: string, expectedHash?: string): boolean {
  if (!expectedHash || !/^\d{6}$/.test(pin)) return false;
  return hashPin(pin) === expectedHash;
}

export function generateRecoveryCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = (len: number) => {
    const arr = new Uint8Array(len);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => chars[b % chars.length]).join('');
  };
  return `TLY-${part(4)}-${part(4)}`;
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '');
}

export function hashRecoveryCode(code: string): string {
  return sha256Hex(`${RECOVERY_SALT}${normalizeRecoveryCode(code)}`);
}

export function verifyRecoveryCode(input: string, expectedHash?: string): boolean {
  if (!expectedHash) return false;
  return hashRecoveryCode(input) === expectedHash;
}

export interface WeakPinResult {
  weak: boolean;
  reason?: 'repeated' | 'sequence' | 'pattern' | 'birthdate' | 'common';
}

const COMMON_WEAK_PINS = new Set([
  '123456',
  '654321',
  '000000',
  '111111',
  '222222',
  '333333',
  '444444',
  '555555',
  '666666',
  '777777',
  '888888',
  '999999',
  '121212',
  '112233',
  '123123',
  '123321',
  '102030',
  '010203',
  '101010',
  '010101',
  '696969',
  '131313',
  '147258',
  '258025',
  '159753',
  '000001',
  '123450',
]);

function looksLikeBirthDate(pin: string): boolean {
  const a = Number(pin.slice(0, 2));
  const b = Number(pin.slice(2, 4));
  const c = Number(pin.slice(4, 6));

  // DDMMYY (e.g., 170845, 050398, 211202)
  const validDay = (d: number) => d >= 1 && d <= 31;
  const validMonth = (m: number) => m >= 1 && m <= 12;
  const validBirthYear2 = (y: number) => (y >= 40 && y <= 99) || (y >= 0 && y <= 26);

  if (validDay(a) && validMonth(b) && validBirthYear2(c)) return true;
  // MMDDYY
  if (validMonth(a) && validDay(b) && validBirthYear2(c)) return true;
  // YYMMDD
  if (validBirthYear2(a) && validMonth(b) && validDay(c)) return true;
  // YYYYMM (e.g. 199805, 200112)
  const year4 = Number(pin.slice(0, 4));
  if (year4 >= 1940 && year4 <= 2026 && validMonth(c)) return true;

  return false;
}

export function checkWeakPin(pin: string): WeakPinResult {
  if (!/^\d{6}$/.test(pin)) return { weak: false };
  if (COMMON_WEAK_PINS.has(pin)) return { weak: true, reason: 'common' };

  // All same digit (e.g. 777777)
  if (/^(\d)\1{5}$/.test(pin)) return { weak: true, reason: 'repeated' };

  // Repeating pairs or triples: ABABAB, ABCABC, AABBCC, AAABBB
  if (
    (pin.slice(0, 2) === pin.slice(2, 4) && pin.slice(2, 4) === pin.slice(4, 6)) ||
    pin.slice(0, 3) === pin.slice(3, 6) ||
    (pin[0] === pin[1] && pin[2] === pin[3] && pin[4] === pin[5]) ||
    (pin[0] === pin[1] && pin[1] === pin[2] && pin[3] === pin[4] && pin[4] === pin[5])
  ) {
    return { weak: true, reason: 'pattern' };
  }

  // Strictly ascending or descending digits (step +1 or -1)
  let asc = true;
  let desc = true;
  for (let i = 1; i < 6; i++) {
    const diff = Number(pin[i]) - Number(pin[i - 1]);
    if (diff !== 1) asc = false;
    if (diff !== -1) desc = false;
  }
  if (asc || desc) return { weak: true, reason: 'sequence' };

  // Birth date patterns (DDMMYY / MMDDYY / YYMMDD / YYYYMM)
  if (looksLikeBirthDate(pin)) return { weak: true, reason: 'birthdate' };

  return { weak: false };
}

// Progressive Lockout: after 5 failures -> 30s, 6th -> 60s, 7th -> 300s (5m), 8+ -> 900s (15m)
export function getLockoutDurationMs(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  if (failedAttempts === 5) return 30_000;
  if (failedAttempts === 6) return 60_000;
  if (failedAttempts === 7) return 5 * 60_000;
  return 15 * 60_000;
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) return `${mins}:${String(secs).padStart(2, '0')}`;
  return `${secs}d`;
}

// WebAuthn Platform Biometrics (Face ID / Touch ID / Android Fingerprint / Windows Hello)
export async function isBiometricSupported(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export async function registerBiometricCredential(userLabel: string): Promise<string | null> {
  try {
    const supported = await isBiometricSupported();
    if (!supported) return null;
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'Tallyo' },
        user: {
          id: userId,
          name: userLabel || 'tallyo-user',
          displayName: userLabel || 'Tallyo User',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) return null;
    return bufferToBase64(cred.rawId);
  } catch {
    return null;
  }
}

export async function verifyBiometricCredential(credentialIdBase64: string): Promise<boolean> {
  try {
    const supported = await isBiometricSupported();
    if (!supported || !credentialIdBase64) return false;
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64ToBuffer(credentialIdBase64),
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}
