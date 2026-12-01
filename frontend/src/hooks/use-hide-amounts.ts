import { useCallback, useState } from 'react';

export const HIDE_AMOUNTS_KEY = 'pix:hide-amounts';
export const HIDDEN_MONEY = 'R$ ••••';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function readHideAmounts(store?: Store) {
  try {
    return (store ?? localStorage).getItem(HIDE_AMOUNTS_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeHideAmounts(value: boolean, store?: Store) {
  try {
    (store ?? localStorage).setItem(HIDE_AMOUNTS_KEY, value ? '1' : '0');
  } catch {
    /* armazenamento indisponível: vale só nesta sessão */
  }
}

export function useHideAmounts() {
  const [hidden, setHidden] = useState(() => readHideAmounts());
  const toggle = useCallback(() => {
    setHidden((current) => {
      writeHideAmounts(!current);
      return !current;
    });
  }, []);
  return { hidden, toggle };
}
