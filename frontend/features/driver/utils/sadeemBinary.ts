import type { CompleteTaskPayload } from '../types/driver.types';

export const SADEEM_BIN_MIME = 'application/x-sadeem-bin';

const MAGIC_BYTE = 0x53; // 'S'
const PROTOCOL_VERSION = 0x01;

export const SADEEM_BIN_MESSAGE_TYPE = {
  COMPLETE_TASK: 0x01,
  CANCEL_UNAVAILABLE: 0x02,
} as const;

const COMPLETE_FLAGS = {
  HAS_ITEMS: 0x01,
  HAS_VERIFICATION_CODE: 0x02,
  HAS_ORDER_GROUP_ID: 0x04,
} as const;

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const SIX_DIGITS_REGEX = /^\d{6}$/;

function objectIdHexToBytes(hex: string): Uint8Array | null {
  if (!OBJECT_ID_REGEX.test(hex)) return null;
  const out = new Uint8Array(12);
  for (let i = 0; i < 12; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Encodes a CompleteTaskPayload into Sadeem's compact binary format (`application/x-sadeem-bin`).
 * Returns null if any field is outside the binary spec (caller falls back to JSON).
 */
export function encodeCompleteTaskBinary(
  payload: CompleteTaskPayload
): Uint8Array | null {
  let flags = 0;
  const parts: Uint8Array[] = [];

  if (payload.orderGroupId !== undefined) {
    const groupBytes = objectIdHexToBytes(payload.orderGroupId);
    if (!groupBytes) return null;
    flags |= COMPLETE_FLAGS.HAS_ORDER_GROUP_ID;
    parts.push(groupBytes);
  }

  if (payload.verificationCode !== undefined) {
    if (!SIX_DIGITS_REGEX.test(payload.verificationCode)) return null;
    flags |= COMPLETE_FLAGS.HAS_VERIFICATION_CODE;
    const codeBuf = new ArrayBuffer(4);
    new DataView(codeBuf).setUint32(0, Number(payload.verificationCode), false);
    parts.push(new Uint8Array(codeBuf));
  }

  if (Array.isArray(payload.items)) {
    if (payload.items.length > 255) return null;
    flags |= COMPLETE_FLAGS.HAS_ITEMS;
    const itemsBuf = new Uint8Array(1 + payload.items.length * 13);
    itemsBuf[0] = payload.items.length;
    let offset = 1;
    for (const item of payload.items) {
      const oidBytes = objectIdHexToBytes(item.orderId);
      if (!oidBytes) return null;
      itemsBuf.set(oidBytes, offset);
      itemsBuf[offset + 12] = item.outcome === 'succeeded' ? 0x01 : 0x00;
      offset += 13;
    }
    parts.push(itemsBuf);
  }

  const totalLength = 4 + parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(totalLength);
  out[0] = MAGIC_BYTE;
  out[1] = PROTOCOL_VERSION;
  out[2] = SADEEM_BIN_MESSAGE_TYPE.COMPLETE_TASK;
  out[3] = flags;

  let cursor = 4;
  for (const part of parts) {
    out.set(part, cursor);
    cursor += part.length;
  }

  return out;
}

/**
 * Encodes `{ cancellationReason }` into Sadeem binary format.
 */
export function encodeCancelUnavailableBinary(
  cancellationReason: string
): Uint8Array | null {
  const reasonBytes = new TextEncoder().encode(cancellationReason);
  if (reasonBytes.length > 65535) return null;

  const out = new Uint8Array(5 + reasonBytes.length);
  out[0] = MAGIC_BYTE;
  out[1] = PROTOCOL_VERSION;
  out[2] = SADEEM_BIN_MESSAGE_TYPE.CANCEL_UNAVAILABLE;
  new DataView(out.buffer).setUint16(3, reasonBytes.length, false);
  out.set(reasonBytes, 5);
  return out;
}
