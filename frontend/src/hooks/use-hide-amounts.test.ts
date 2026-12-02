import { describe, expect, it } from 'vitest';
import {
  HIDE_AMOUNTS_KEY,
  readHideAmounts,
  writeHideAmounts,
} from './use-hide-amounts';

const fakeStore = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe('ocultar valores', () => {
  it('começa visível e persiste a escolha', () => {
    const store = fakeStore();
    expect(readHideAmounts(store)).toBe(false);
    writeHideAmounts(true, store);
    expect(store.getItem(HIDE_AMOUNTS_KEY)).toBe('1');
    expect(readHideAmounts(store)).toBe(true);
    writeHideAmounts(false, store);
    expect(readHideAmounts(store)).toBe(false);
  });
  it('não quebra quando o armazenamento falha', () => {
    const broken = {
      getItem: () => {
        throw new Error('negado');
      },
      setItem: () => {
        throw new Error('negado');
      },
    };
    expect(readHideAmounts(broken)).toBe(false);
    expect(() => writeHideAmounts(true, broken)).not.toThrow();
  });
});
