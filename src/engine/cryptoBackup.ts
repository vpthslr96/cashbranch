export interface EncryptedBackupEnvelope {
  format: 'cashbranch-encrypted-v1';
  alg: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 250_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API недоступен в этой среде');
  }
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export function isEncryptedBackup(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as Partial<EncryptedBackupEnvelope>;
    return (
      Boolean(parsed) &&
      parsed.format === 'cashbranch-encrypted-v1' &&
      typeof parsed.ciphertext === 'string'
    );
  } catch {
    return false;
  }
}

export async function encryptBackupJson(plainJson: string, password: string): Promise<string> {
  if (password.length < 4) {
    throw new Error('Пароль должен содержать минимум 4 символа');
  }
  const subtle = globalThis.crypto.subtle;
  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  const ivBuf = new ArrayBuffer(12);
  const iv = new Uint8Array(ivBuf);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS, ['encrypt']);
  const encoded = new TextEncoder().encode(plainJson);
  const encrypted = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const envelope: EncryptedBackupEnvelope = {
    format: 'cashbranch-encrypted-v1',
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackupJson(envelopeJson: string, password: string): Promise<string> {
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(envelopeJson) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('Неверный пароль или повреждённый файл бэкапа');
  }

  if (
    !envelope ||
    envelope.format !== 'cashbranch-encrypted-v1' ||
    !envelope.salt ||
    !envelope.iv ||
    !envelope.ciphertext
  ) {
    throw new Error('Неверный формат зашифрованного файла');
  }

  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const iterations = envelope.iterations || PBKDF2_ITERATIONS;

    const key = await deriveAesKey(password, salt, iterations, ['decrypt']);
    const decrypted = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext,
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    throw new Error('Неверный пароль или повреждённый файл бэкапа');
  }
}
