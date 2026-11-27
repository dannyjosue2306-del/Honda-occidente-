import React, { useMemo } from 'react';
import { Plus } from 'lucide-react';
import type { CatalogModel, Motorcycle } from '../types';
import { formatCurrency, getColorSwatchHex } from '../utils/formatters';
import { MotoImage } from './MotoImage';

interface CatalogGridProps {
  catalogModels: CatalogModel[];
  motorcycles: Motorcycle[];
  searchQuery: string;
  categoryFilter: string;
  warehouseFilter: string;
  canEdit: boolean;
  onSelect: (moto: Motorcycle) => void;
  onOpenCreate: () => void;
}

interface CatalogCardData {
  key: string;
  lead: Motorcycle;
  units: Motorcycle[];
  totalStock: number;
  colors: string[];
  warehouses: string[];
}

export const CatalogGrid: React.FC<CatalogGridProps> = ({
  catalogModels,
  motorcycles,
  searchQuery,
  categoryFilter,
  warehouseFilter,
  canEdit,
  onSelect,
  onOpenCreate,
}) => {
  const groupedModels = useMemo<CatalogCardData[]>(() => {
    const map = new Map<string, CatalogCardData>();

    // 1. Seed cards from persistent catalogModels so models stay fixed even at 0 stock
    for (const cm of catalogModels) {
      const key = `${cm.brand.trim().toLowerCase()}|${cm.model.trim().toLowerCase()}|${cm.year}`;
      if (!map.has(key)) {
        const syntheticLead: Motorcycle = {
          id: '',
          brand: cm.brand,
          model: cm.model,
          year: cm.year,
          cc: cm.cc,
          category: cm.category,
          vin: 'Sin unidades en bodega',
          sku: cm.sku,
          color: '',
          location: 'Sin existencia actual',
          stock: 0,
          minStock: 0,
          costPrice: 0,
          salePrice: cm.salePrice,
          status: 'Agotado',
          imageUrl: cm.imageUrl,
          notes: cm.notes,
          updatedAt: cm.updatedAt,
        };
        map.set(key, {
          key,
          lead: syntheticLead,
          units: [],
          totalStock: 0,
          colors: [],
          warehouses: [],
        });
      }
    }

    // 2. Attach active physical units from inventory (filtered by warehouseFilter if active)
    for (const m of motorcycles) {
      if (warehouseFilter !== 'Todas' && m.location !== warehouseFilter) continue;
      const key = `${m.brand.trim().toLowerCase()}|${m.model.trim().toLowerCase()}|${m.year}`;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          lead: m,
          units: [],
          totalStock: 0,
          colors: [],
          warehouses: [],
        };
        map.set(key, entry);
      } else if (entry.units.length === 0) {
        entry.lead = m;
      }
      entry.units.push(m);
      entry.totalStock += m.stock;
      if (m.color && !entry.colors.includes(m.color)) entry.colors.push(m.color);
      if (m.location && !entry.warehouses.includes(m.location)) entry.warehouses.push(m.location);
    }

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter((card) => {
        if (categoryFilter !== 'Todas' && card.lead.category !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        const matchesLead =
          card.lead.brand.toLowerCase().includes(q) ||
          card.lead.model.toLowerCase().includes(q) ||
          card.lead.sku.toLowerCase().includes(q) ||
          card.lead.category.toLowerCase().includes(q) ||
          String(card.lead.year).includes(q);
        if (matchesLead) return true;
        return card.units.some(
          (u) =>
            u.vin.toLowerCase().includes(q) ||
            u.sku.toLowerCase().includes(q) ||
            u.color.toLowerCase().includes(q) ||
            u.location.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.totalStock > 0 && b.totalStock === 0) return -1;
        if (a.totalStock === 0 && b.totalStock > 0) return 1;
        return `${a.lead.brand} ${a.lead.model}`.localeCompare(`${b.lead.brand} ${b.lead.model}`);
      });
  }, [catalogModels, motorcycles, searchQuery, categoryFilter, warehouseFilter]);

  if (groupedModels.length === 0) {
    return (
      <div className="bg-white border border-black/10 rounded-xl p-12 text-center">
        <p className="font-display text-base font-semibold text-[#121417]">
          No hay modelos que coincidan con tu búsqueda en el catálogo
        </p>
        <p className="text-sm text-[#5A6169] mt-1.5">
          Prueba limpiando los filtros{canEdit ? ' o registra un nuevo modelo en inventario.' : '.'}
        </p>
        {canEdit && (
          <button
            type="button"
            onClick={onOpenCreate}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nueva Motocicleta</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {groupedModels.map(({ key, lead, units, totalStock, colors, warehouses }) => {
        return (
          <article
            key={key}
            onClick={() => onSelect(lead)}
            className="group bg-white border border-black/10 rounded-xl overflow-hidden transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer flex flex-col"
          >
            <div className="relative aspect-4/3 w-full bg-[#ECEEF0] overflow-hidden border-b border-black/6">
              <MotoImage
                src={lead.imageUrl}
                alt={`${lead.brand} ${lead.model}`}
                className="w-full h-full object-cover"
              />
              {totalStock === 0 && (
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/75 text-white text-[11px] font-semibold">
                  Sin stock en bodega
                </div>
              )}
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#5A6169]">
                  <span>{lead.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{lead.year}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{lead.cc} cc</span>
                </div>

                <h3 className="font-display text-base font-semibold text-[#121417] mt-1 truncate">
                  {lead.brand} {lead.model}
                </h3>

                <div className="text-xs text-[#5A6169] mt-0.5 truncate">
                  {warehouses.length > 0
                    ? `${warehouses.join(' · ')} · `
                    : warehouseFilter !== 'Todas'
                      ? `Bodega ${warehouseFilter} · `
                      : ''}
                  <span className="font-mono"># Motor: {lead.sku}</span>
                </div>

                <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                  {colors.slice(0, 6).map((col) => (
                    <span
                      key={col}
                      title={col}
                      className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: getColorSwatchHex(col) }}
                    />
                  ))}
                  <span className="text-[11px] text-[#5A6169]">
                    {units.length > 0
                      ? `${units.length} ${units.length === 1 ? 'chasis' : 'chasis / colores'}`
                      : 'Modelo fijo en catálogo'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-black/6 flex items-center justify-between gap-3">
                <div>
                  {canEdit && (
                    <div className="font-mono tabular-nums text-base font-semibold text-[#121417]">
                      {formatCurrency(lead.salePrice)}
                    </div>
                  )}
                  <div
                    className={`text-xs font-medium ${canEdit ? 'mt-0.5 ' : ''}${
                      totalStock > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {totalStock > 0
                      ? `${totalStock} ${totalStock === 1 ? 'unidad disponible' : 'unidades disponibles'}`
                      : warehouseFilter !== 'Todas'
                        ? `0 unidades en ${warehouseFilter}`
                        : '0 unidades en inventario'}
                  </div>
                </div>

                <span className="text-xs font-medium text-[#CC0000] group-hover:underline">
                  {units.length > 0 ? 'Ver chasis →' : 'Ver ficha →'}
                </span>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};
