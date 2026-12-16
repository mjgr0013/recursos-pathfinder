import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ActivityLogModal } from '../../src/components/ActivityLogModal';

describe('ActivityLogModal', () => {
  const props = { isOpen: true, characterName: 'Kyra', entries: [], onClear: vi.fn(), onClose: vi.fn() };

  it('renders nothing when closed and an explanation when empty', () => {
    expect(renderToString(<ActivityLogModal {...props} isOpen={false} />)).toBe('');
    const html = renderToString(<ActivityLogModal {...props} />);
    expect(html).toContain('Aún no hay nada registrado');
    expect(html).not.toContain('Vaciar registro');
  });

  it('renders entries with filters and the clear action', () => {
    const html = renderToString(
      <ActivityLogModal
        {...props}
        entries={[{ id: '1', timestamp: '2026-01-01T10:00:00.000Z', kind: 'spell', title: 'Bendecir', detail: 'Nivel 1' }]}
      />
    );
    expect(html).toContain('Bendecir');
    expect(html).toContain('Filtrar registro');
    expect(html).toContain('Vaciar registro');
  });
});
