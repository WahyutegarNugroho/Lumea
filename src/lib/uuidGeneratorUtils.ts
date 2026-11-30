export interface UuidBatchOptions {
  quantity: number;
  uppercase: boolean;
  hyphens: boolean;
  asJson?: boolean;
}

export interface UuidBatchResult {
  uuids: string[];
  formatted: string;
  clampedQuantity: number;
}

export const MIN_UUID_QUANTITY = 1;
export const MAX_UUID_QUANTITY = 100;

/**
 * Clamps requested batch size safely into [1, 100].
 */
export function clampUuidQuantity(value: number): number {
  if (!Number.isFinite(value)) return MIN_UUID_QUANTITY;
  return Math.min(Math.max(Math.round(value), MIN_UUID_QUANTITY), MAX_UUID_QUANTITY);
}

/**
 * Generates a cryptographically random RFC 4122 v4 UUID using Web Crypto API.
 */
export function generateUuidV4(options?: {
  uppercase?: boolean;
  hyphens?: boolean;
}): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const withHyphens = options?.hyphens !== false;
  const raw = withHyphens
    ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    : hex;

  return options?.uppercase ? raw.toUpperCase() : raw;
}

/**
 * Generates a batch of RFC 4122 v4 UUIDs formatted as lines or a JSON array.
 */
export function generateUuidBatch(options: UuidBatchOptions): UuidBatchResult {
  const clampedQuantity = clampUuidQuantity(options.quantity);
  const uuids: string[] = [];

  for (let i = 0; i < clampedQuantity; i++) {
    uuids.push(
      generateUuidV4({
        uppercase: options.uppercase,
        hyphens: options.hyphens,
      })
    );
  }

  const formatted = options.asJson
    ? JSON.stringify(uuids, null, 2)
    : uuids.join('\n');

  return { uuids, formatted, clampedQuantity };
}
