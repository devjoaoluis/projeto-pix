import { describe, expect, it, vi } from 'vitest';
import { uuid } from './utils';

describe('uuid', () => {
  it('gera UUID v4 válido mesmo sem crypto.randomUUID (página em HTTP)', () => {
    const original = crypto.randomUUID;
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    try {
      const ids = new Set(Array.from({ length: 50 }, () => uuid()));
      expect(ids.size).toBe(50);
      for (const id of ids)
        expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(crypto.randomUUID).toBe(original);
  });
});
