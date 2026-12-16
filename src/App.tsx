import { useState, useEffect, useRef } from 'react';
import { CharacterState, ResourceItem } from './domain/types';
import {
  loadCharacterRoster,
  saveCharacterRoster,
} from './storage/local-storage';
import { CharacterVariables } from './domain/variables';
import {
  CharacterRosterState,
  createBlankCharacter,
  addCharacterToRoster,
  switchActiveCharacter,
  deleteCharacterFromRoster,
  updateActiveCharacterInRoster,
  getActiveCharacter,
  replaceActiveCharacter,
  MAX_CHARACTERS,
} from './domain/roster';
import { CharacterHeader } from './components/CharacterHeader';
import { HealthTracker } from './components/HealthTracker';
import { DailyResourcesTracker } from './components/DailyResourcesTracker';
import { ResourceList } from './components/ResourceList';
import { LongRestModal } from './components/LongRestModal';
import { BackupModal } from './components/BackupModal';
import { CharacterRosterModal } from './components/CharacterRosterModal';
import { FormulaGuideModal } from './components/FormulaGuideModal';
import { ActivityLogModal } from './components/ActivityLogModal';
import { TopBarActions } from './components/TopBarActions';
import {
  restoreResource,
  deleteResource,
  updateResourceDetails,
  UpdateResourceDetailsInput,
  sortResources,
} from './domain/resources';
import { restoreSpellSlot } from './domain/spells';
import {
  castSpellWithLog,
  clearActivityLog,
  longRestWithLog,
  spendResourceWithLog,
  updateHealthWithLog,
  updateResourceMaxUsesWithLog,
  updateResourceUsesWithLog,
  updateSpellSlotMaxWithLog,
  updateSpellSlotValuesWithLog,
} from './domain/activity-log';
import { generateRandomCharacter } from './domain/generator';
import {
  ThemeId,
  AVAILABLE_THEMES,
  getStoredTheme,
  saveTheme,
  applyThemeToDocument,
  toggleTheme,
} from './domain/theme';
import { LayoutMode, getStoredLayout, saveLayout, toggleLayout } from './domain/layout';

export default function App() {
  const [theme, setTheme] = useState<ThemeId>(() => getStoredTheme());
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(() => getStoredLayout());
  const [roster, setRoster] = useState<CharacterRosterState>(() => loadCharacterRoster());
  const [isRosterModalOpen, setIsRosterModalOpen] = useState(false);
  const [isLongRestModalOpen, setIsLongRestModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isFormulaGuideOpen, setIsFormulaGuideOpen] = useState(false);
  const [isActivityLogOpen, setIsActivityLogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const characterState = getActiveCharacter(roster);

  useEffect(() => {
    applyThemeToDocument(theme);
    saveTheme(theme);
  }, [theme]);

  const handleSelectTheme = (newTheme: ThemeId) => {
    setTheme(newTheme);
    const config = AVAILABLE_THEMES.find((t) => t.id === newTheme);
    showToast(`Tema cambiado a ${config ? `${config.name} ${config.icon}` : newTheme}`);
  };

  useEffect(() => {
    saveLayout(layoutMode);
  }, [layoutMode]);

  const handleToggleLayout = () => {
    const next = toggleLayout(layoutMode);
    setLayoutMode(next);
    showToast(next === 'resources' ? 'Modo recursos activado' : 'Vista estándar');
  };

  const handleToggleTheme = () => {
    handleSelectTheme(toggleTheme(theme));
  };

  // Único punto de persistencia: cualquier cambio del roster se guarda aquí.
  useEffect(() => {
    saveCharacterRoster(roster);
  }, [roster]);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  const setCharacterState = (updater: CharacterState | ((prev: CharacterState) => CharacterState)) => {
    setRoster((prevRoster) => {
      const currentActive = getActiveCharacter(prevRoster);
      const updated = typeof updater === 'function' ? updater(currentActive) : updater;
      return updateActiveCharacterInRoster(prevRoster, updated);
    });
  };

  const showToast = (msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => setToastMessage(null), 2500);
  };

  // Los alias (nivel, bab, caster_mod…) los genera buildNormalizedVariables.
  const characterVariables: CharacterVariables = {
    nivel_personaje: characterState.profile.level,
    ataque_base: characterState.profile.baseAttackBonus ?? 0,
    modificador_lanzador: characterState.profile.casterModifier ?? 0,
  };

  const handleSpendResource = (id: string) => {
    setCharacterState((prev) => spendResourceWithLog(prev, id));
  };

  const handleRestoreResource = (id: string) => {
    setCharacterState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === id ? restoreResource(r) : r)),
    }));
  };

  const handleDeleteResource = (id: string) => {
    setCharacterState((prev) => ({
      ...prev,
      resources: deleteResource(prev.resources, id),
    }));
    showToast('Recurso eliminado');
  };

  const handleAddResource = (newResource: ResourceItem) => {
    setCharacterState((prev) => ({
      ...prev,
      resources: sortResources([...prev.resources, newResource]),
    }));
    showToast('Recurso añadido');
  };

  const handleUpdateResourceMaxUses = (id: string, newMax: number) => {
    setCharacterState((prev) => updateResourceMaxUsesWithLog(prev, id, newMax));
    showToast('Usos máximos actualizados');
  };

  const handleUpdateResourceUses = (id: string, newAvailable: number, newMax: number) => {
    setCharacterState((prev) => updateResourceUsesWithLog(prev, id, newAvailable, newMax));
    showToast('Usos actualizados');
  };

  const handleUpdateResourceDetails = (id: string, details: UpdateResourceDetailsInput) => {
    setCharacterState((prev) => ({
      ...prev,
      resources: updateResourceDetails(prev.resources, id, details),
    }));
    showToast('Detalles actualizados');
  };

  const handleSpendSlot = (level: number, resourceId?: string) => {
    setCharacterState((prev) => castSpellWithLog(prev, level, resourceId));
  };

  const handleRestoreSlot = (level: number) => {
    setCharacterState((prev) => ({
      ...prev,
      spellSlots: restoreSpellSlot(prev.spellSlots, level),
    }));
  };

  const handleUpdateMaxSlots = (level: number, newMax: number) => {
    setCharacterState((prev) => updateSpellSlotMaxWithLog(prev, level, newMax));
    showToast(`Espacios nivel ${level} actualizados`);
  };

  const handleUpdateSpellSlotValues = (level: number, newAvailable: number, newMax: number) => {
    setCharacterState((prev) => updateSpellSlotValuesWithLog(prev, level, newAvailable, newMax));
    showToast(`Espacios nivel ${level} actualizados`);
  };

  const handleConfirmLongRest = () => {
    setCharacterState((prev) => longRestWithLog(prev));
    setIsLongRestModalOpen(false);
    showToast('¡Descanso Largo completado! Recursos, espacios y salud restaurados.');
  };

  const handleImportCharacter = (importedState: CharacterState) => {
    setRoster((prev) =>
      replaceActiveCharacter(prev, {
        ...importedState,
        resources: sortResources(importedState.resources),
      })
    );
    showToast(`Ficha de "${importedState.profile.name}" cargada`);
  };

  const handleResetCharacter = () => {
    setRoster((prev) => replaceActiveCharacter(prev, createBlankCharacter()));
    showToast('Ficha reiniciada');
  };

  const handleSelectCharacter = (id: string) => {
    const res = switchActiveCharacter(roster, id);
    if (res.success) {
      setRoster(res.roster);
      const active = getActiveCharacter(res.roster);
      showToast(`Cargado: "${active.profile.name}"`);
    }
  };

  const handleCreateCharacter = () => {
    const blank = createBlankCharacter(roster.characters.length + 1);
    const res = addCharacterToRoster(roster, blank);
    if (res.success) {
      setRoster(res.roster);
      showToast('¡Nuevo personaje creado! Puedes personalizarlo.');
    } else if (res.error) {
      showToast(res.error);
    }
  };

  const handleCreateRandomCharacterInRoster = () => {
    const randomChar = generateRandomCharacter();
    const res = addCharacterToRoster(roster, randomChar);
    if (res.success) {
      setRoster(res.roster);
      showToast(`¡Personaje "${randomChar.profile.name}" añadido en nueva ranura!`);
    } else if (res.error) {
      showToast(res.error);
    }
  };

  const handleDeleteCharacter = (id: string) => {
    const updated = deleteCharacterFromRoster(roster, id);
    setRoster(updated);
    const active = getActiveCharacter(updated);
    showToast(`Personaje eliminado. Activo: "${active.profile.name}"`);
  };

  const isResourcesMode = layoutMode === 'resources';

  const characterHeader = (
    <CharacterHeader
      profile={characterState.profile}
      onUpdateProfile={(updated) =>
        setCharacterState((prev) => ({
          ...prev,
          profile: { ...prev.profile, ...updated },
        }))
      }
    />
  );

  const healthTracker = (
    <HealthTracker
      health={characterState.health}
      onUpdateHealth={(newHealth, action) =>
        setCharacterState((prev) => updateHealthWithLog(prev, newHealth, action))
      }
    />
  );

  const dailyResourcesTracker = (
    <DailyResourcesTracker
      spellSlots={characterState.spellSlots}
      resources={characterState.resources}
      onUpdateMaxSlots={handleUpdateMaxSlots}
      onUpdateSlotValues={handleUpdateSpellSlotValues}
      onSpendResource={handleSpendResource}
      onRestoreResource={handleRestoreResource}
      onUpdateResourceMaxUses={handleUpdateResourceMaxUses}
      onUpdateResourceUses={handleUpdateResourceUses}
    />
  );

  const resourceList = (
    <ResourceList
      layout={layoutMode}
      resources={characterState.resources}
      spellSlots={characterState.spellSlots}
      characterLevel={characterState.profile.level}
      characterVariables={characterVariables}
      onSpendResource={handleSpendResource}
      onRestoreResource={handleRestoreResource}
      onDeleteResource={handleDeleteResource}
      onAddResource={handleAddResource}
      onSpendSpellSlot={handleSpendSlot}
      onRestoreSpellSlot={handleRestoreSlot}
      onUpdateResourceDetails={handleUpdateResourceDetails}
    />
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-900 dark:text-slate-100 flex flex-col items-center px-3 py-3 md:px-6 md:py-5 max-w-lg md:max-w-4xl lg:max-w-6xl xl:max-w-7xl mx-auto w-full pb-16 transition-colors duration-150 print:min-h-0 print:bg-white print:text-slate-900 print:p-0 print:max-w-none print:pb-0">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-3 z-50 bg-amber-500 text-slate-950 px-4 py-2 rounded-xl font-bold text-xs shadow-lg animate-bounce print:hidden">
          {toastMessage}
        </div>
      )}

      {/* Main App Bar (Solo en pantalla) */}
      <header className="w-full flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800 print:hidden">
        <h1 className="text-base md:text-lg font-bold tracking-wide text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
          <span>⚔️</span> Recursos Pathfinder
        </h1>

        <TopBarActions
          charactersCount={roster.characters.length}
          maxCharacters={MAX_CHARACTERS}
          currentTheme={theme}
          onSelectTheme={handleSelectTheme}
          onToggleTheme={handleToggleTheme}
          onOpenRoster={() => setIsRosterModalOpen(true)}
          onOpenBackup={() => setIsBackupModalOpen(true)}
          onOpenFormulaGuide={() => setIsFormulaGuideOpen(true)}
          onOpenActivityLog={() => setIsActivityLogOpen(true)}
          onOpenLongRest={() => setIsLongRestModalOpen(true)}
          onExportPdf={() => window.print()}
          layoutMode={layoutMode}
          onToggleLayout={handleToggleLayout}
        />
      </header>

      {/* Print Header: Encabezado formal de la ficha de personaje en papel */}
      <div className="hidden print:flex items-center justify-between border-b-2 border-slate-900 pb-2 mb-3 w-full">
        <div className="flex items-center gap-2">
          <span className="text-xl">⚔️</span>
          <div>
            <h1 className="text-base font-black tracking-wide text-slate-900 uppercase print:text-xs">
              Recursos Pathfinder • Ficha de Personaje
            </h1>
            <p className="text-[10px] text-slate-600 font-medium">
              Puntos de Golpe, Recursos Diarios, Conjuros y Rasgos
            </p>
          </div>
        </div>
        <div className="text-right text-[10px] text-slate-600 font-bold">
          <span>{characterState.profile.name}</span> • <span>Nivel {characterState.profile.level}</span>
        </div>
      </div>

      {isResourcesMode ? (
        /* Modo recursos: panel superior en 3 columnas y cards de conjuros/rasgos en 2 columnas debajo.
           En papel se imprime igual que la vista estándar. */
        <main className="w-full flex-1 flex flex-col gap-3 print:block print:w-full">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start print:grid-cols-2 print:gap-3">
            {characterHeader}
            {healthTracker}
            <div className="min-w-0 print:col-span-2">{dailyResourcesTracker}</div>
          </div>

          <div className="w-full min-w-0 print:mt-4 print:p-0">{resourceList}</div>
        </main>
      ) : (
        <main className="w-full flex-1 flex flex-col lg:flex-row lg:items-start lg:gap-6 print:block print:w-full print:gap-0">
          {/* Left Column on Desktop / Top Area on Mobile & Tablet */}
          <div className="w-full lg:w-[380px] xl:w-[420px] shrink-0 flex flex-col gap-3 lg:sticky lg:top-4 self-start lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1 print:w-full print:static print:max-h-none print:overflow-visible print:p-0 print:gap-3">
            {/* On Tablet portrait (md) and Print, CharacterHeader and HealthTracker sit side-by-side */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-3 print:grid-cols-2 print:gap-3">
              {characterHeader}
              {healthTracker}
            </div>

            {dailyResourcesTracker}
          </div>

          {/* Right Column on Desktop / Bottom Area on Mobile & Tablet */}
          <div className="w-full flex-1 min-w-0 mt-3 lg:mt-0 print:w-full print:mt-4 print:p-0">{resourceList}</div>
        </main>
      )}

      {/* Long Rest Modal */}
      <LongRestModal
        isOpen={isLongRestModalOpen}
        onConfirm={handleConfirmLongRest}
        onClose={() => setIsLongRestModalOpen(false)}
      />

      {/* Activity Log Modal */}
      <ActivityLogModal
        isOpen={isActivityLogOpen}
        characterName={characterState.profile.name}
        entries={characterState.activityLog ?? []}
        onClear={() => setCharacterState(clearActivityLog)}
        onClose={() => setIsActivityLogOpen(false)}
      />

      {/* Backup Export / Import Modal */}
      <BackupModal
        isOpen={isBackupModalOpen}
        characterState={characterState}
        onImportCharacter={handleImportCharacter}
        onResetCharacter={handleResetCharacter}
        onClose={() => setIsBackupModalOpen(false)}
      />

      {/* Character Roster Management Modal */}
      <CharacterRosterModal
        isOpen={isRosterModalOpen}
        roster={roster}
        onSelectCharacter={handleSelectCharacter}
        onCreateCharacter={handleCreateCharacter}
        onCreateRandomCharacter={handleCreateRandomCharacterInRoster}
        onDeleteCharacter={handleDeleteCharacter}
        onClose={() => setIsRosterModalOpen(false)}
      />

      {/* Formula Guide Modal */}
      <FormulaGuideModal
        isOpen={isFormulaGuideOpen}
        variables={characterVariables}
        onClose={() => setIsFormulaGuideOpen(false)}
      />
    </div>
  );
}
