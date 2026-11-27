import React from 'react';
import { Download, LogOut, Plus } from 'lucide-react';
import { MAX_TEAM_MEMBERS } from '../firebase';
import { HondaWingSvg } from './HondaBackgroundMark';

export type ActiveView = 'inventory' | 'catalog' | 'movements' | 'sales';

interface HeaderProps {
  activeView: ActiveView;
  canEdit: boolean;
  teamCount: number;
  onSelectView: (view: ActiveView) => void;
  onExportBackupCsv: () => void;
  onExportBackupJson: () => void;
  onOpenTeam: () => void;
  onOpenCreate: () => void;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  canEdit,
  teamCount,
  onSelectView,
  onExportBackupCsv,
  onExportBackupJson,
  onOpenTeam,
  onOpenCreate,
  onSignOut,
}) => {
  return (
    <header className="h-16 bg-white border-t-[3px] border-t-[#CC0000] border-b border-black/10 px-3 sm:px-6 flex items-center justify-between gap-3 sm:gap-6 shrink-0 print:hidden">
      {/* Zone 1: Single-line Brand Wordmark */}
      <a
        href="#top"
        onClick={(e) => {
          e.preventDefault();
          onSelectView('inventory');
        }}
        className="inline-flex items-center gap-2 font-display text-sm sm:text-lg font-bold tracking-tight text-[#121417] whitespace-nowrap min-w-0 shrink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CC0000]"
      >
        <HondaWingSvg className="w-8 h-5 sm:w-9 sm:h-6 text-[#CC0000] shrink-0" />
        <span className="truncate">Control Honda Occidente</span>
      </a>

      {/* Zone 2: Clean single-line text nav links */}
      <nav
        aria-label="Navegación principal"
        className="hidden md:flex items-center gap-5 text-sm font-medium text-[#5A6169]"
      >
        <button
          type="button"
          onClick={() => onSelectView('inventory')}
          className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-4 hover:text-[#121417] ${
            activeView === 'inventory' ? 'text-[#CC0000] underline font-semibold' : 'hover:underline'
          }`}
        >
          Inventario
        </button>
        <button
          type="button"
          onClick={() => onSelectView('catalog')}
          className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-4 hover:text-[#121417] ${
            activeView === 'catalog' ? 'text-[#CC0000] underline font-semibold' : 'hover:underline'
          }`}
        >
          Catálogo
        </button>
        {canEdit && (
          <>
            <button
              type="button"
              onClick={() => onSelectView('movements')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-4 hover:text-[#121417] ${
                activeView === 'movements' ? 'text-[#CC0000] underline font-semibold' : 'hover:underline'
              }`}
            >
              Movimientos
            </button>
            <button
              type="button"
              onClick={() => onSelectView('sales')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-4 hover:text-[#121417] ${
                activeView === 'sales' ? 'text-[#CC0000] underline font-semibold' : 'hover:underline'
              }`}
            >
              Ventas
            </button>
          </>
        )}
        {canEdit && (
          <button
            type="button"
            onClick={onOpenTeam}
            className="hover:text-[#121417] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Equipo ({teamCount}/{MAX_TEAM_MEMBERS})
          </button>
        )}
        <button
          type="button"
          onClick={onExportBackupJson}
          title="Descargar respaldo completo en formato JSON"
          className="hover:text-[#121417] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          JSON
        </button>
        {canEdit && (
          <button
            type="button"
            onClick={onSignOut}
            className="hover:text-[#121417] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Salir
          </button>
        )}
      </nav>

      {/* Zone 3: Top Backup Button + Primary Action */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onExportBackupCsv}
          title="Descargar respaldo completo en Excel (CSV) con inventario y ventas con fechas"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-h-[38px] sm:min-h-[40px] rounded-lg border border-black/15 bg-white hover:bg-[#F6F7F8] text-[#121417] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CC0000]"
        >
          <Download className="w-4 h-4 text-[#CC0000] shrink-0" aria-hidden="true" />
          <span>Respaldo</span>
        </button>

        {canEdit ? (
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 min-h-[38px] sm:min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] active:scale-[0.99] text-white text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CC0000]"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Nueva Motocicleta</span>
            <span className="sm:hidden">Nueva</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 min-h-[38px] sm:min-h-[40px] rounded-lg border border-black/12 bg-white hover:bg-[#F6F7F8] text-[#121417] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Cerrar sesión</span>
            <span className="sm:hidden">Salir</span>
          </button>
        )}
      </div>
    </header>
  );
};
