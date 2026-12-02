import { useCallback, useSyncExternalStore } from 'react';

// Conta escolhida uma vez e lembrada entre as páginas (e entre recarregamentos).
const KEY = 'pix:selected-account';
const EVENT = 'pix:selected-account-change';

function read() {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useSelectedAccount(): [string, (id: string) => void] {
  const value = useSyncExternalStore(subscribe, read, () => '');
  const set = useCallback((id: string) => {
    try {
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
    } catch {
      /* armazenamento indisponível: segue só em memória da página */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [value, set];
}
