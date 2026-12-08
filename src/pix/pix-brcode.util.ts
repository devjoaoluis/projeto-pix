export interface ParsedPixBrCode {
  rawCode: string;
  pixKey: string;
  amount: string | null;
  merchantName: string | null;
  merchantCity: string | null;
  description: string | null;
  txId: string | null;
}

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

function parseTlvBuffer(bytes: Buffer): Record<string, string> | null {
  const result: Record<string, string> = {};
  let offset = 0;
  while (offset < bytes.length) {
    if (offset + 4 > bytes.length) return null;
    const id = bytes.subarray(offset, offset + 2).toString('utf8');
    const lenText = bytes.subarray(offset + 2, offset + 4).toString('ascii');
    if (!/^\d{2}$/.test(lenText)) return null;
    const len = Number(lenText);
    const start = offset + 4;
    const end = start + len;
    if (end > bytes.length) return null;
    result[id] = bytes.subarray(start, end).toString('utf8');
    offset = end;
  }
  return result;
}

export function parsePixBrCode(raw: string): ParsedPixBrCode | null {
  const code = raw.trim();
  if (!code.startsWith('000201') || code.length < 12) return null;

  const crcMatch = code.match(/6304([0-9A-Fa-f]{4})$/);
  if (!crcMatch) return null;

  const payloadWithoutCrc = code.slice(0, -4);
  if (computeCrc16(payloadWithoutCrc) !== crcMatch[1].toUpperCase()) {
    return null;
  }

  const root = parseTlvBuffer(Buffer.from(code, 'utf8'));
  if (!root || root['00'] !== '01' || !root['26']) return null;

  const merchantInfo = parseTlvBuffer(Buffer.from(root['26'], 'utf8'));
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
    if (
      !/^\d+(?:\.\d{1,2})?$/.test(root['54']) ||
      !Number.isFinite(parsed) ||
      parsed <= 0
    ) {
      return null;
    }
    amount = parsed.toFixed(2);
  }

  const additional = root['62']
    ? parseTlvBuffer(Buffer.from(root['62'], 'utf8'))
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
