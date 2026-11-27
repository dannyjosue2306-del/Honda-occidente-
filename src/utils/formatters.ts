import type { MotorcycleCategory, MotorcycleStatus, WarehouseName } from '../types';

export const WAREHOUSES: WarehouseName[] = ['Chinandega 1', 'Chinandega 2', 'Somotillo'];

export const LEGACY_WAREHOUSE_MAP: Record<string, WarehouseName> = {
  'Chilanga 1': 'Chinandega 1',
  'Chilanga 2': 'Chinandega 2',
  'Sala A · Exhibición Principal': 'Chinandega 1',
  'Sala A · Isla Naked': 'Chinandega 1',
  'Bodega Norte · Bahía 02': 'Chinandega 2',
  'Sala B · Línea Clásica': 'Chinandega 2',
  'Taller · Revisión PDI': 'Somotillo',
  'Bodega Sur · Bahía 04': 'Somotillo',
};

export const HONDA_COLOR_OPTIONS: string[] = [
  'Rojo Grand Prix',
  'Grafito Mate',
  'Blanco Perla Glare',
  'Negro Mate',
  'Azul Glint',
  'Amarillo Matte',
  'Plata Metálico',
  'Verde Iridium Mate',
];

export function getColorSwatchHex(color: string): string {
  const c = color.toLowerCase();
  if (c.includes('rojo') || c.includes('red') || c.includes('racing')) return '#CC0000';
  if (c.includes('negro') || c.includes('black') || c.includes('carbono')) return '#1C1E21';
  if (c.includes('blanco') || c.includes('white') || c.includes('perla')) return '#F3F4F6';
  if (c.includes('grafito') || c.includes('gris') || c.includes('acero') || c.includes('gunmetal')) return '#4B5563';
  if (c.includes('plata') || c.includes('silver')) return '#9CA3AF';
  if (c.includes('azul') || c.includes('blue')) return '#1D4ED8';
  if (c.includes('amarillo') || c.includes('yellow')) return '#EAB308';
  if (c.includes('verde') || c.includes('green')) return '#15803D';
  if (c.includes('naranja') || c.includes('orange')) return '#EA580C';
  return '#6B7280';
}

export const PRESET_IMAGES: Record<string, { label: string; url: string }> = {
  sport: {
    label: 'Deportiva Roja',
    url: '/src/assets/images/moto_sport_superbike_1795362915650.jpg',
  },
  naked: {
    label: 'Mensajera Grafito',
    url: '/src/assets/images/moto_naked_street_1795362915353.jpg',
  },
  adventure: {
    label: 'Adventure Blanca',
    url: '/src/assets/images/moto_adventure_enduro_1795362915752.jpg',
  },
  classic: {
    label: 'Clásica Negra',
    url: '/src/assets/images/moto_cruiser_classic_1795362916000.jpg',
  },
};

export const CATEGORIES: MotorcycleCategory[] = [
  'Deportiva',
  'Adventure',
  'Montañera',
  'Mensajera',
  'Clásica',
  'Scooter',
  'Equipos de Fuerza',
  'Motores Marinos',
];

export function normalizeCategory(raw: unknown): MotorcycleCategory {
  const val = String(raw || '').trim();
  const lower = val.toLowerCase();
  if (val === 'Deportiva' || lower === 'deportiva') return 'Deportiva';
  if (val === 'Adventure' || lower === 'adventure') return 'Adventure';
  if (val === 'Montañera' || lower === 'montanera' || lower === 'montañera') {
    return 'Montañera';
  }
  if (val === 'Mensajera' || lower === 'mensajera') return 'Mensajera';
  if (val === 'Clásica' || lower === 'clásica' || lower === 'clasica') return 'Clásica';
  if (val === 'Scooter' || lower === 'scooter') return 'Scooter';
  if (
    val === 'Equipos de Fuerza' ||
    lower === 'equipos de fuerza' ||
    lower === 'equipo de fuerza'
  ) {
    return 'Equipos de Fuerza';
  }
  if (
    val === 'Motores Marinos' ||
    lower === 'motores marinos' ||
    lower === 'motor marino'
  ) {
    return 'Motores Marinos';
  }
  if (val === 'Cruiser') return 'Clásica';
  if (val === 'Naked') return 'Mensajera';
  return 'Mensajera';
}

export function buildCatalogModelId(brand: string, model: string, year: number): string {
  const slug = `${brand}_${model}_${year}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 96);
  return `cat_${slug || 'honda_moto'}`;
}

export const STATUSES: MotorcycleStatus[] = [
  'En Stock',
  'Stock Bajo',
  'Reservada',
  'En Taller',
];

export const PRESET_SALES_AGENTS: string[] = [
  'Danny Rodríguez',
  'Álvaro Rodríguez',
  'Luis Raúl Sánchez',
  'Luis Manuel Gutiérrez',
  'Carlos Fernando Mayorga',
  'Cristofer Gutierrez',
  'Otros',
];

export function normalizeSalesAgentKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function resolveCanonicalAgentName(name: string): string {
  const clean = name.trim();
  if (!clean) return 'Otros';
  const key = normalizeSalesAgentKey(clean);
  const presetMatch = PRESET_SALES_AGENTS.find(
    (preset) => normalizeSalesAgentKey(preset) === key
  );
  return presetMatch ?? clean;
}

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) > 1e-6;
  const roundedTwoDecimals = Math.round(safe * 100) / 100;
  const hasSubCentDecimals = Math.abs(safe - roundedTwoDecimals) > 1e-6;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasSubCentDecimals ? 4 : hasDecimals ? 2 : 0,
  }).format(safe);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getStatusStyle(status: string): {
  textClass: string;
  bgClass: string;
  label: string;
} {
  switch (status) {
    case 'En Stock':
      return {
        textClass: 'text-[#15803D]',
        bgClass: 'bg-[#15803D]/8 border-[#15803D]/20',
        label: 'En Stock',
      };
    case 'Stock Bajo':
      return {
        textClass: 'text-[#B45309]',
        bgClass: 'bg-[#B45309]/8 border-[#B45309]/20',
        label: 'Stock Bajo',
      };
    case 'Reservada':
      return {
        textClass: 'text-[#B45309]',
        bgClass: 'bg-[#B45309]/8 border-[#B45309]/20',
        label: 'Reservada',
      };
    case 'En Taller':
      return {
        textClass: 'text-[#1D4ED8]',
        bgClass: 'bg-[#1D4ED8]/8 border-[#1D4ED8]/20',
        label: 'En Taller',
      };
    case 'Agotado':
    default:
      return {
        textClass: 'text-[#B91C1C]',
        bgClass: 'bg-[#B91C1C]/8 border-[#B91C1C]/20',
        label: 'Agotado',
      };
  }
}
