import type { Motorcycle, MotorcycleFormData, WarehouseName } from '../types';
import { HONDA_COLOR_OPTIONS, WAREHOUSES, normalizeCategory } from './formatters';

export const LEGACY_GROUPED_SEED_IDS = [
  'moto_honda_cbr1000',
  'moto_honda_cb750',
  'moto_honda_africa',
  'moto_honda_rebel',
  'moto_honda_cb650r',
  'moto_honda_cbr600',
];

function incrementVin(baseVin: string, offset: number): string {
  if (offset === 0) return baseVin;
  const clean = baseVin.trim().toUpperCase();
  const match = clean.match(/^(.*?)(\d+)$/);
  if (match) {
    const prefix = match[1];
    const numStr = match[2];
    const nextNum = String(Number(numStr) + offset).padStart(numStr.length, '0');
    return `${prefix}${nextNum}`.slice(0, 40);
  }
  return `${clean}-${offset + 1}`.slice(0, 40);
}

export function buildSubdividedUnits(
  source: Motorcycle
): Array<MotorcycleFormData & { id: string }> {
  const count = Math.max(1, source.stock);
  const baseLocation: WarehouseName = WAREHOUSES.includes(source.location as WarehouseName)
    ? (source.location as WarehouseName)
    : 'Chinandega 1';

  const result: Array<MotorcycleFormData & { id: string }> = [];
  for (let i = 0; i < count; i++) {
    const distinctColor =
      i === 0
        ? source.color
        : HONDA_COLOR_OPTIONS.find(
            (c) => c.toLowerCase() !== source.color.toLowerCase() && !result.some((r) => r.color === c)
          ) ?? HONDA_COLOR_OPTIONS[i % HONDA_COLOR_OPTIONS.length];

    result.push({
      id: `${source.id}_u${i + 1}_${Date.now().toString(36)}`,
      brand: source.brand,
      model: source.model,
      year: source.year,
      cc: source.cc,
      category: normalizeCategory(source.category),
      vin: incrementVin(source.vin || `CH-${source.sku}`, i),
      sku: source.sku,
      color: distinctColor,
      location: baseLocation,
      stock: 1,
      minStock: 0,
      costPrice: source.costPrice,
      salePrice: source.salePrice,
      status:
        source.status === 'En Taller' || source.status === 'Reservada'
          ? source.status
          : 'En Stock',
      imageUrl: source.imageUrl,
      notes: source.notes,
    });
  }
  return result;
}
