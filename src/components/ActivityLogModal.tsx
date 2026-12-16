import React, { useState } from 'react';
import { ActivityKind, ActivityLogEntry } from '../domain/types';
import { ACTIVITY_KINDS, groupActivityByDay } from '../domain/activity-log';
import { ModalOverlay } from './ModalOverlay';

interface ActivityLogModalProps {
  isOpen: boolean;
  characterName: string;
  entries: ActivityLogEntry[];
  onClear: () => void;
  onClose: () => void;
}

const TITLE_COLORS: Partial<Record<ActivityKind, string>> = {
  damage: 'text-rose-700 dark:text-rose-400',
  heal: 'text-emerald-700 dark:text-emerald-400',
};

export const ActivityLogModal: React.FC<ActivityLogModalProps> = ({ isOpen, ...props }) =>
  // El contenido se desmonta al cerrar, así el filtro y la confirmación empiezan limpios.
  isOpen ? <ActivityLogContent {...props} /> : null;

const ActivityLogContent: React.FC<Omit<ActivityLogModalProps, 'isOpen'>> = ({
  characterName,
  entries,
  onClear,
  onClose,
}) => {
  const [filter, setFilter] = useState<ActivityKind | 'all'>('all');
  const [isConfirmingClear, setIsConfirmingClear] = useState(false);

  const visible = filter === 'all' ? entries : entries.filter((e) => e.kind === filter);
  const filters: { id: ActivityKind | 'all'; label: string }[] = [
    { id: 'all', label: 'Todo' },
    ...ACTIVITY_KINDS.map(({ id, label, icon }) => ({ id, label: `${icon} ${label}` })),
  ];

  return (
    <ModalOverlay onClose={onClose} className="print:hidden" aria-label="Registro de actividad">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-log-title"
        className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col p-4 shadow-2xl cursor-default text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-3 border-b border-slate-200 dark:border-slate-700">
          <div className="min-w-0">
            <h3 id="activity-log-title" className="text-base font-bold">
              <span aria-hidden="true">📖</span> Registro
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{characterName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-btn px-3 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 font-bold"
            aria-label="Cerrar registro"
          >
            ✕
          </button>
        </div>

        {entries.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3" role="group" aria-label="Filtrar registro">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                aria-pressed={filter === f.id}
                className={`touch-btn px-2.5 rounded-lg border text-xs font-bold transition-colors ${
                  filter === f.id
                    ? 'bg-amber-500 text-slate-950 border-amber-600'
                    : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-700 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {visible.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {entries.length === 0
                ? 'Aún no hay nada registrado. Aquí aparecerán los conjuros, rasgos, daños y curaciones que vayas usando.'
                : 'No hay entradas de este tipo.'}
            </p>
          ) : (
            groupActivityByDay(visible).map((day) => (
              <section key={day.label} className="mb-3">
                <h4 className="sticky top-0 bg-white dark:bg-slate-800 py-1 text-xs font-bold text-slate-500 dark:text-slate-400 first-letter:uppercase">
                  {day.label}
                </h4>
                <ul className="divide-y divide-slate-200 dark:divide-slate-700">
                  {day.entries.map((entry) => (
                    <li key={entry.id} className="flex items-start gap-2.5 py-2">
                      <span aria-hidden="true">{ACTIVITY_KINDS.find((k) => k.id === entry.kind)?.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold break-words ${TITLE_COLORS[entry.kind] ?? ''}`}>{entry.title}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{entry.detail}</p>
                      </div>
                      <time dateTime={entry.timestamp} className="text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                      </time>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        {entries.length > 0 && (
          <div className="pt-3 mt-1 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
            {isConfirmingClear ? (
              <>
                <span className="text-xs font-bold text-rose-700 dark:text-rose-400 mr-auto">¿Borrar todo el registro?</span>
                <button
                  type="button"
                  onClick={() => setIsConfirmingClear(false)}
                  className="touch-btn px-3 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    setIsConfirmingClear(false);
                  }}
                  className="touch-btn px-3 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
                >
                  Borrar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setIsConfirmingClear(true)}
                className="touch-btn px-3 rounded-lg text-xs font-bold text-slate-600 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
              >
                Vaciar registro
              </button>
            )}
          </div>
        )}
      </div>
    </ModalOverlay>
  );
};
