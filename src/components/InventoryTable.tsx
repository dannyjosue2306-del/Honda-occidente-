import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Hash,
  Pencil,
  Plus,
  Split,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { Motorcycle } from '../types';
import { formatCurrency, getColorSwatchHex, getStatusStyle } from '../utils/formatters';
import { MotoImage } from './MotoImage';

interface InventoryTableProps {
  motorcycles: Motorcycle[];
  canEdit: boolean;
  selectedId: string | null;
  adjustingId: string | null;
  onSelect: (moto: Motorcycle) => void;
  onEdit: (moto: Motorcycle) => void;
  onRequestDelete: (motos: Motorcycle[]) => void;
  onSubdivide: (moto: Motorcycle) => void;
  onOpenCreate: () => void;
}

interface ModelGroup {
  key: string;
  brand: string;
  model: string;
  year: number;
  cc: number;
  category: string;
  sku: string;
  salePrice: number;
  imageUrl: string;
  units: Motorcycle[];
  totalStock: number;
  warehouseCounts: Array<{ name: string; count: number }>;
  distinctColors: string[];
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case 'En Stock':
      return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'Stock Bajo':
      return <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'Reservada':
      return <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'En Taller':
      return <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    default:
      return <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  }
}

export const InventoryTable: React.FC<InventoryTableProps> = ({
  motorcycles,
  canEdit,
  selectedId,
  adjustingId,
  onSelect,
  onEdit,
  onRequestDelete,
  onSubdivide,
  onOpenCreate,
}) => {
  // Groups are expanded by default so every unit's color and chassis are immediately visible
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const validCheckedSet = useMemo(() => {
    const existing = new Set(motorcycles.map((m) => m.id));
    return new Set(checkedIds.filter((id) => existing.has(id)));
  }, [checkedIds, motorcycles]);

  const checkedMotos = useMemo(
    () => motorcycles.filter((m) => validCheckedSet.has(m.id)),
    [motorcycles, validCheckedSet]
  );

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const groups = useMemo<ModelGroup[]>(() => {
    const map = new Map<string, ModelGroup>();

    for (const m of motorcycles) {
      const key = `${m.brand.trim().toLowerCase()}|${m.model.trim().toLowerCase()}|${m.year}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          brand: m.brand,
          model: m.model,
          year: m.year,
          cc: m.cc,
          category: m.category,
          sku: m.sku,
          salePrice: m.salePrice,
          imageUrl: m.imageUrl,
          units: [],
          totalStock: 0,
          warehouseCounts: [],
          distinctColors: [],
        };
        map.set(key, group);
      }
      group.units.push(m);
      group.totalStock += m.stock;
      if (m.color && !group.distinctColors.includes(m.color)) {
        group.distinctColors.push(m.color);
      }
    }

    for (const group of map.values()) {
      const whMap = new Map<string, number>();
      for (const u of group.units) {
        if (u.stock > 0 || group.units.length === 1) {
          whMap.set(u.location, (whMap.get(u.location) ?? 0) + u.stock);
        }
      }
      group.warehouseCounts = Array.from(whMap.entries()).map(([name, count]) => ({
        name,
        count,
      }));
      group.units.sort((a, b) => a.vin.localeCompare(b.vin));
    }

    return Array.from(map.values());
  }, [motorcycles]);

  const allCollapsed = groups.length > 0 && groups.every((g) => collapsedMap[g.key]);

  const toggleAll = () => {
    if (allCollapsed) {
      setCollapsedMap({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of groups) next[g.key] = true;
      setCollapsedMap(next);
    }
  };

  if (motorcycles.length === 0) {
    return (
      <div className="bg-white border border-black/10 rounded-xl p-12 text-center">
        <p className="font-display text-base font-semibold text-[#121417]">
          No hay motocicletas que coincidan con tu búsqueda
        </p>
        <p className="text-sm text-[#5A6169] mt-1.5 max-w-md mx-auto">
          Ajusta los filtros de bodega, categoría o estado{canEdit ? ', o registra una nueva unidad en el inventario.' : '.'}
        </p>
        {canEdit && (
          <button
            type="button"
            onClick={onOpenCreate}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Registrar Primera Motocicleta</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-black/10 rounded-xl overflow-hidden">
      {/* Sub-header summary & Expand/Collapse + Batch Delete control */}
      <div className="px-4 py-2.5 bg-[#F6F7F8] border-b border-black/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-[#5A6169]">
            <strong className="font-semibold text-[#121417] font-mono tabular-nums">
              {groups.length}
            </strong>{' '}
            {groups.length === 1 ? 'modelo' : 'modelos'} ·{' '}
            <strong className="font-semibold text-[#121417] font-mono tabular-nums">
              {motorcycles.length}
            </strong>{' '}
            {motorcycles.length === 1 ? 'registro de unidad' : 'unidades subdivididas por chasis y color'}
          </div>

          {canEdit && checkedMotos.length > 0 && (
            <div className="flex items-center gap-2 pl-2 border-l border-black/15">
              <button
                type="button"
                onClick={() => onRequestDelete(checkedMotos)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Eliminar {checkedMotos.length}{' '}
                  {checkedMotos.length === 1 ? 'seleccionada' : 'seleccionadas'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCheckedIds([])}
                className="text-xs text-[#5A6169] hover:text-[#121417] cursor-pointer"
              >
                Limpiar
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={toggleAll}
          className="inline-flex items-center gap-1.5 font-medium text-[#121417] hover:text-[#CC0000] transition-colors cursor-pointer"
        >
          {allCollapsed ? (
            <>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Expandir todas las subdivisiones</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Colapsar subdivisiones</span>
            </>
          )}
        </button>
      </div>

      <div className="overflow-x-auto custom-scroll">
        <table className="w-full text-left border-collapse min-w-[900px]">
          <thead>
            <tr className="border-b border-black/10 bg-white text-xs font-semibold text-[#5A6169]">
              <th className="py-3 px-4">Modelo / Unidad</th>
              <th className="py-3 px-3">Color</th>
              <th className="py-3 px-3"># Chasis (VIN)</th>
              <th className="py-3 px-3"># Motor</th>
              <th className="py-3 px-3">Bodega</th>
              {canEdit && <th className="py-3 px-3 text-right">Precio Venta</th>}
              <th className="py-3 px-3 text-center">Unidades</th>
              <th className="py-3 px-4">Estado / Acción</th>
            </tr>
          </thead>

          <tbody className="text-sm divide-y divide-black/8">
            {groups.map((group) => {
              const isCollapsed = Boolean(collapsedMap[group.key]);
              const availableCount = group.units
                .filter((u) => u.status === 'En Stock' || u.status === 'Stock Bajo')
                .reduce((sum, u) => sum + u.stock, 0);

              return (
                <React.Fragment key={group.key}>
                  {/* Parent Model Row */}
                  <tr
                    onClick={() =>
                      setCollapsedMap((prev) => ({
                        ...prev,
                        [group.key]: !prev[group.key],
                      }))
                    }
                    className="bg-white hover:bg-[#F6F7F8]/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-6 h-6 rounded-md border border-black/10 bg-[#F6F7F8] flex items-center justify-center text-[#121417] shrink-0"
                          aria-hidden="true"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <MotoImage
                          src={group.imageUrl}
                          alt={`${group.brand} ${group.model}`}
                          compact
                          className="w-14 h-10 rounded-md border border-black/8 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-display font-semibold text-[#121417] truncate">
                            {group.brand} {group.model}
                          </div>
                          <div className="text-xs text-[#5A6169] font-mono tabular-nums">
                            {group.year} · {group.cc} cc · {group.category}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {group.distinctColors.slice(0, 5).map((col) => (
                          <span
                            key={col}
                            title={col}
                            className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: getColorSwatchHex(col) }}
                          />
                        ))}
                        <span className="text-xs text-[#5A6169]">
                          {group.distinctColors.length}{' '}
                          {group.distinctColors.length === 1 ? 'color' : 'colores'}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-3 text-xs text-[#5A6169]">
                      <span className="font-mono">
                        {group.units.length}{' '}
                        {group.units.length === 1 ? 'chasis' : 'chasis independientes'}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-xs text-[#5A6169] font-mono">
                      {group.units.length === 1 ? group.sku : 'Por unidad'}
                    </td>

                    <td className="py-3 px-3 text-xs text-[#5A6169]">
                      <div className="truncate max-w-[200px]">
                        {group.warehouseCounts.map((w) => `${w.name} (${w.count})`).join(' · ')}
                      </div>
                    </td>

                    {canEdit && (
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#121417] whitespace-nowrap">
                        {formatCurrency(group.salePrice)}
                      </td>
                    )}

                    <td className="py-3 px-3 text-center">
                      <span className="font-mono tabular-nums text-sm font-bold text-[#121417]">
                        {group.totalStock}
                      </span>{' '}
                      <span className="text-xs text-[#5A6169]">
                        {group.totalStock === 1 ? 'ud.' : 'uds.'}
                      </span>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      {group.totalStock === 0 ? (
                        <span className="font-medium text-[#B91C1C]">Agotado</span>
                      ) : (
                        <span className="font-medium text-[#15803D]">
                          {availableCount > 0
                            ? `${availableCount} disponible${availableCount === 1 ? '' : 's'}`
                            : `${group.totalStock} en taller/reserva`}
                        </span>
                      )}
                    </td>
                  </tr>

                  {/* Subdivided Physical Units */}
                  {!isCollapsed &&
                    group.units.map((unit, idx) => {
                      const st = getStatusStyle(unit.status);
                      const isSelected = selectedId === unit.id;
                      const isAdjusting = adjustingId === unit.id;

                      return (
                        <tr
                          key={unit.id}
                          onClick={() => onSelect(unit)}
                          className={`transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#CC0000]/6' : 'bg-[#FAFAFB] hover:bg-[#F1F3F5]'
                          }`}
                        >
                          <td className="py-2.5 pl-6 pr-4">
                            <div className="flex items-center gap-2.5">
                              {canEdit ? (
                                <input
                                  type="checkbox"
                                  checked={validCheckedSet.has(unit.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => toggleChecked(unit.id)}
                                  aria-label={`Seleccionar unidad ${unit.vin} para eliminar`}
                                  className="w-4 h-4 accent-[#CC0000] rounded cursor-pointer shrink-0"
                                />
                              ) : (
                                <span className="w-4 shrink-0" aria-hidden="true" />
                              )}
                              <div className="flex items-center gap-2.5 border-l-2 border-black/15 pl-3">
                                <span className="font-mono tabular-nums text-[11px] font-semibold text-[#5A6169] w-14 shrink-0">
                                  Unidad #{idx + 1}
                                </span>
                                <span className="text-xs text-[#121417] font-medium truncate">
                                  {unit.brand} {unit.model}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-2 text-xs text-[#121417]">
                              <span
                                className="w-3 h-3 rounded-full border border-black/25 shrink-0"
                                style={{ backgroundColor: getColorSwatchHex(unit.color) }}
                                aria-hidden="true"
                              />
                              <span className="font-medium">{unit.color}</span>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#121417]">
                              <Hash className="w-3 h-3 text-[#CC0000] shrink-0" aria-hidden="true" />
                              <span>{unit.vin}</span>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono text-xs text-[#121417]">{unit.sku}</span>
                          </td>

                          <td className="py-2.5 px-3 text-xs font-medium text-[#5A6169] whitespace-nowrap">
                            {unit.location}
                          </td>

                          {canEdit && (
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#5A6169] whitespace-nowrap">
                              {formatCurrency(unit.salePrice)}
                            </td>
                          )}

                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span className="font-mono tabular-nums text-xs font-semibold text-[#121417]">
                              {unit.stock} {unit.stock === 1 ? 'ud.' : 'uds.'}
                            </span>
                          </td>

                          <td
                            className="py-2.5 px-4 whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium ${st.textClass} ${st.bgClass}`}
                              >
                                <StatusIcon status={unit.status} />
                                <span>{st.label}</span>
                              </span>

                              {canEdit && (
                                <div className="flex items-center gap-1">
                                  {unit.stock > 1 && (
                                    <button
                                      type="button"
                                      disabled={isAdjusting}
                                      onClick={() => onSubdivide(unit)}
                                      title={`Subdividir en ${unit.stock} unidades independientes`}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#CC0000]/30 bg-white hover:bg-[#CC0000]/5 text-[11px] font-medium text-[#CC0000] cursor-pointer"
                                    >
                                      <Split className="w-3 h-3" aria-hidden="true" />
                                      <span>Subdividir ({unit.stock})</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onEdit(unit)}
                                    aria-label={`Editar unidad ${unit.vin}`}
                                    title="Editar color, chasis o bodega"
                                    className="p-1.5 rounded-md border border-black/10 bg-white hover:bg-[#F6F7F8] text-[#5A6169] hover:text-[#121417] cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRequestDelete([unit])}
                                    aria-label={`Eliminar unidad ${unit.vin} del inventario`}
                                    title="Eliminar del inventario general con comentario"
                                    className="p-1.5 rounded-md border border-black/10 bg-white hover:bg-red-50 hover:border-red-200 text-[#5A6169] hover:text-red-700 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
