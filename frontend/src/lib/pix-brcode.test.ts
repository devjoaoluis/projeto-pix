import { describe, expect, it } from 'vitest';
import {
  computeCrc16,
  looksLikePixBrCode,
  parsePixBrCode,
} from './pix-brcode';

const encoder = new TextEncoder();

function tlv(id: string, value: string) {
  return `${id}${encoder.encode(value).length.toString().padStart(2, '0')}${value}`;
}

export function buildSampleBrCode(params: {
  pixKey: string;
  merchantName: string;
  amount: string;
  description?: string;
  txId?: string;
}) {
  const mai = [
    tlv('00', 'br.gov.bcb.pix'),
    tlv('01', params.pixKey),
    ...(params.description ? [tlv('02', params.description)] : []),
  ].join('');
  const add = tlv('05', params.txId ?? 'PIXTEST123');
  const withoutCrc =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('26', mai) +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('54', params.amount) +
    tlv('58', 'BR') +
    tlv('59', params.merchantName) +
    tlv('60', 'SAO PAULO') +
    tlv('62', add) +
    '6304';
  return `${withoutCrc}${computeCrc16(withoutCrc)}`;
}

describe('parser de Pix Copia e Cola (BR Code)', () => {
  it('identifica chave, titular, valor e descrição de um código válido', () => {
    const code = buildSampleBrCode({
      pixKey: 'maria@exemplo.com',
      merchantName: 'MARIA SOUZA',
      amount: '42.75',
      description: 'Pedido 99',
    });

    expect(looksLikePixBrCode(code)).toBe(true);
    expect(parsePixBrCode(code)).toEqual({
      rawCode: code,
      pixKey: 'maria@exemplo.com',
      amount: '42.75',
      merchantName: 'MARIA SOUZA',
      merchantCity: 'SAO PAULO',
      description: 'Pedido 99',
      txId: 'PIXTEST123',
    });
  });

  it('rejeita códigos com CRC inválido e não confunde chave comum com BR Code', () => {
    const code = buildSampleBrCode({
      pixKey: 'maria@exemplo.com',
      merchantName: 'MARIA SOUZA',
      amount: '10.00',
    });
    const corrupted = `${code.slice(0, -1)}${code.endsWith('0') ? '1' : '0'}`;

    expect(looksLikePixBrCode(corrupted)).toBe(true);
    expect(parsePixBrCode(corrupted)).toBeNull();
    expect(looksLikePixBrCode('maria@exemplo.com')).toBe(false);
    expect(parsePixBrCode('maria@exemplo.com')).toBeNull();
  });
});
