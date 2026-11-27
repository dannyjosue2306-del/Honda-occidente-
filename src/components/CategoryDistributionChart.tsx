import React, { useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { Motorcycle } from '../types';

interface CategoryDistributionChartProps {
  motorcycles: Motorcycle[];
}

const CATEGORY_COLORS: Record<string, string> = {
  Deportiva: '#CC0000',
  Adventure: '#0F766E',
  Montañera: '#15803D',
  Mensajera: '#121417',
  Clásica: '#B45309',
  Scooter: '#64748B',
  'Equipos de Fuerza': '#2563EB',
  'Motores Marinos': '#0284C7',
};

const FALLBACK_COLORS = ['#CC0000', '#121417', '#0F766E', '#B45309', '#2563EB', '#64748B'];

interface ChartSlice {
  name: string;
  units: number;
  models: number;
  pct: number;
  color: string;
}

export const CategoryDistributionChart: React.FC<CategoryDistributionChartProps> = ({
  motorcycles,
}) => {
  const { slices, totalUnits } = useMemo(() => {
    const map = new Map<string, { units: number; models: number }>();
    let total = 0;

    for (const moto of motorcycles) {
      const current = map.get(moto.category) ?? { units: 0, models: 0 };
      current.units += Math.max(0, moto.stock);
      current.models += 1;
      map.set(moto.category, current);
      total += Math.max(0, moto.stock);
    }

    const list: ChartSlice[] = Array.from(map.entries())
      .filter(([, val]) => val.units > 0)
      .sort((a, b) => b[1].units - a[1].units)
      .map(([name, val], idx) => ({
        name,
        units: val.units,
        models: val.models,
        pct: total > 0 ? Math.round((val.units / total) * 100) : 0,
        color: CATEGORY_COLORS[name] ?? FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
      }));

    return { slices: list, totalUnits: total };
  }, [motorcycles]);

  return (
    <div className="bg-white/95 border border-black/10 rounded-xl p-4 flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div>
          <h2 className="font-display text-sm font-semibold text-[#121417]">
            Distribución por Categoría
          </h2>
          <p className="text-xs text-[#5A6169]">Unidades físicas disponibles por segmento</p>
        </div>
        <span className="font-mono tabular-nums text-xs font-semibold text-[#121417]">
          {totalUnits} uds.
        </span>
      </div>

      {slices.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-6 text-xs text-[#5A6169] text-center">
          Sin existencias disponibles para graficar por categoría.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center flex-1">
          <div className="sm:col-span-5 h-[160px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="units"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={66}
                  paddingAngle={2}
                  stroke="none"
                >
                  {slices.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, _name, item) => {
                    const payload = item?.payload as ChartSlice | undefined;
                    return [
                      `${value} uds. (${payload?.pct ?? 0}%)`,
                      payload?.name ?? 'Categoría',
                    ];
                  }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid rgba(18, 20, 23, 0.12)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    padding: '6px 10px',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="sm:col-span-7 space-y-1.5">
            {slices.map((slice) => (
              <li
                key={slice.name}
                className="flex items-center justify-between gap-2 text-xs py-0.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-[#121417] truncate">{slice.name}</span>
                </div>
                <div className="font-mono tabular-nums text-[#5A6169] shrink-0">
                  <span className="font-semibold text-[#121417]">{slice.units}</span>{' '}
                  <span className="text-[11px]">({slice.pct}%)</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
