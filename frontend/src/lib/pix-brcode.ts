export interface ParsedPixBrCode {
  rawCode: string;
  pixKey: string;
  amount: string | null;
  merchantName: string | null;
  merchantCity: string | null;
  description: string | null;
  txId: string | null;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function computeCrc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function parseTlvBytes(bytes: Uint8Array): Record<string, string> | null {
  const result: Record<string, string> = {};
  let offset = 0;
  while (offset < bytes.length) {
    if (offset + 4 > bytes.length) return null;
    const id = decoder.decode(bytes.subarray(offset, offset + 2));
    const lenText = decoder.decode(bytes.subarray(offset + 2, offset + 4));
    if (!/^\d{2}$/.test(lenText)) return null;
    const len = Number(lenText);
    const start = offset + 4;
    const end = start + len;
    if (end > bytes.length) return null;
    result[id] = decoder.decode(bytes.subarray(start, end));
    offset = end;
  }
  return result;
}

export function looksLikePixBrCode(value: string): boolean {
  return value.trim().startsWith('000201');
}

export function parsePixBrCode(raw: string): ParsedPixBrCode | null {
  const code = raw.trim();
  if (!looksLikePixBrCode(code) || code.length < 12) return null;

  const crcMatch = code.match(/6304([0-9A-Fa-f]{4})$/);
  if (!crcMatch) return null;

  const payloadWithoutCrc = code.slice(0, -4);
  const expectedCrc = crcMatch[1].toUpperCase();
  if (computeCrc16(payloadWithoutCrc) !== expectedCrc) return null;

  const root = parseTlvBytes(encoder.encode(code));
  if (!root || root['00'] !== '01' || !root['26']) return null;

  const merchantInfo = parseTlvBytes(encoder.encode(root['26']));
  if (
    !merchantInfo ||
    merchantInfo['00']?.toLowerCase() !== 'br.gov.bcb.pix' ||
    !merchantInfo['01']?.trim()
  ) {
    return null;
  }

  let amount: string | null = null;
  if (root['54'] !== undefined) {
    const parsed = Number(root['54']);
    if (!/^\d+(?:\.\d{1,2})?$/.test(root['54']) || !Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    amount = parsed.toFixed(2);
  }

  const additional = root['62']
    ? parseTlvBytes(encoder.encode(root['62']))
    : null;

  return {
    rawCode: code,
    pixKey: merchantInfo['01'].trim(),
    amount,
    merchantName: root['59']?.trim() || null,
    merchantCity: root['60']?.trim() || null,
    description: merchantInfo['02']?.trim() || null,
    txId: additional?.['05']?.trim() || null,
  };
}
