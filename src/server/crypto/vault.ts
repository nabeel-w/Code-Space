import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

export interface Vault {
  /**
   * `context` names the record the value belongs to. It is not stored, and
   * decrypting needs the same one, so a value moved to another record is useless.
   */
  encrypt(text: string, context: string): string;
  decrypt(sealed: string, context: string): string;
  /** True when a value was not encrypted with the current key. */
  isStale(sealed: string): boolean;
}

/** Reads `id:key,id:key`, where each key is 32 bytes in base64. The first one encrypts. */
export function parseKeys(value: string): Map<string, Buffer> {
  const keys = new Map<string, Buffer>();
  for (const entry of value.split(",")) {
    const [, id, encoded] = /^\s*([a-z0-9]{1,16}):([A-Za-z0-9+/_-]+=*)\s*$/.exec(entry) ?? [];
    const key = Buffer.from(encoded ?? "", "base64");
    // Never quote the entry in the error: it may hold a real key.
    if (!id || key.length !== 32) throw new Error("each entry must be id:key, with a 32-byte key");
    if (keys.has(id)) throw new Error(`key id "${id}" is used twice`);
    keys.set(id, key);
  }
  return keys;
}

export function createVault(keys: Map<string, Buffer>): Vault {
  const [currentId, currentKey] = [...keys][0];

  return {
    encrypt(text, context) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, currentKey, iv, { authTagLength: TAG_BYTES });
      cipher.setAAD(Buffer.from(context));
      const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
      const payload = Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
      return `${VERSION}.${currentId}.${payload}`;
    },

    decrypt(sealed, context) {
      const [version, id, payload] = sealed.split(".");
      const key = keys.get(id);
      if (version !== VERSION || !key || !payload) {
        throw new Error("This value was encrypted with a key that is not configured.");
      }
      const bytes = Buffer.from(payload, "base64url");
      const decipher = createDecipheriv(ALGORITHM, key, bytes.subarray(0, IV_BYTES), {
        authTagLength: TAG_BYTES,
      });
      decipher.setAAD(Buffer.from(context));
      decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      const body = bytes.subarray(IV_BYTES + TAG_BYTES);
      return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
    },

    isStale: (sealed) => !sealed.startsWith(`${VERSION}.${currentId}.`),
  };
}

// The contexts are part of the encryption. Changing one makes existing values unreadable.
export const snippetContext = (userId: string, id: string) => `snippet:${userId}:${id}`;
export const variableContext = (userId: string, name: string) => `variable:${userId}:${name}`;
export const agentContext = (id: string) => `agent:${id}`;
