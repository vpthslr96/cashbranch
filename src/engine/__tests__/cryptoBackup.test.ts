import { describe, expect, it } from 'vitest';
import {
  decryptBackupJson,
  encryptBackupJson,
  isEncryptedBackup,
} from '../cryptoBackup';

describe('cryptoBackup (Web Crypto AES-GCM)', () => {
  it('encrypts and decrypts JSON backup roundtrip with Cyrillic text', async () => {
    const payload = JSON.stringify({
      version: 1,
      note: 'Личные финансы BYN / USD',
      accounts: [{ name: 'Основная карта', balance: 4200 }],
    });

    const encrypted = await encryptBackupJson(payload, 'super-secret-2026');
    expect(isEncryptedBackup(encrypted)).toBe(true);
    expect(isEncryptedBackup(payload)).toBe(false);
    expect(encrypted).not.toContain('Основная карта');

    const decrypted = await decryptBackupJson(encrypted, 'super-secret-2026');
    expect(decrypted).toBe(payload);
  });

  it('rejects wrong password cleanly', async () => {
    const encrypted = await encryptBackupJson('{"ok":true}', 'correct-pass');
    await expect(decryptBackupJson(encrypted, 'wrong-pass')).rejects.toThrow(
      /Неверный пароль/,
    );
  });

  it('rejects tampered ciphertext cleanly', async () => {
    const encrypted = await encryptBackupJson('{"ok":true}', 'pass1234');
    const parsed = JSON.parse(encrypted) as { ciphertext: string };
    parsed.ciphertext = 'AAAA' + parsed.ciphertext.slice(4);
    await expect(decryptBackupJson(JSON.stringify(parsed), 'pass1234')).rejects.toThrow();
  });
});
