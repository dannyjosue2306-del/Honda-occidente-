import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));

interface MotorcycleRecord {
  id: string;
  brand: string;
  model: string;
  year: number;
  cc: number;
  category: string;
  vin: string;
  sku: string;
  color: string;
  location: string;
  stock: number;
  minStock: number;
  costPrice: number;
  salePrice: number;
  status: string;
  imageUrl: string;
  notes: string;
  updatedAt: string;
}

interface MovementRecord {
  id: string;
  motorcycleId: string;
  motorcycleLabel: string;
  sku: string;
  type: string;
  delta: number;
  previousStock: number;
  newStock: number;
  note: string;
  timestamp: string;
}

interface StoreData {
  motorcycles: MotorcycleRecord[];
  movements: MovementRecord[];
}

const DATA_DIR = path.resolve('data');
const DATA_FILE = path.join(DATA_DIR, 'motorcycles.json');

const SEED_MOTORCYCLES: MotorcycleRecord[] = [
  {
    id: 'moto-1',
    brand: 'Ducati',
    model: 'Panigale V4 S',
    year: 2026,
    cc: 1103,
    category: 'Deportiva',
    vin: 'ZDM14BPW8TB004821',
    sku: 'MOT-DUC-V4S-26',
    color: 'Rojo Corsa',
    location: 'Sala A · Exhibición 01',
    stock: 3,
    minStock: 2,
    costPrice: 23800,
    salePrice: 28900,
    status: 'En Stock',
    imageUrl: '/src/assets/images/moto_sport_superbike_1795362915650.jpg',
    notes: 'Incluye paquete electrónico Öhlins Smart EC 2.0 y frenos Brembo Stylema.',
    updatedAt: '2026-11-22T07:00:00.000Z',
  },
  {
    id: 'moto-2',
    brand: 'Yamaha',
    model: 'MT-09 SP',
    year: 2026,
    cc: 890,
    category: 'Naked',
    vin: 'JYARN69E0TA019304',
    sku: 'MOT-YAM-MT09-26',
    color: 'Grafito Mate / Azul',
    location: 'Sala A · Exhibición 04',
    stock: 5,
    minStock: 2,
    costPrice: 9800,
    salePrice: 12450,
    status: 'En Stock',
    imageUrl: '/src/assets/images/moto_naked_street_1795362915353.jpg',
    notes: 'Motor tricilíndrico CP3 con quickshifter bidireccional de serie.',
    updatedAt: '2026-11-22T06:45:00.000Z',
  },
  {
    id: 'moto-3',
    brand: 'BMW',
    model: 'R 1250 GS Adventure',
    year: 2025,
    cc: 1254,
    category: 'Adventure',
    vin: 'WB10M1107S6F88210',
    sku: 'MOT-BMW-1250GS-25',
    color: 'Blanco Alpino / Plata',
    location: 'Bodega Norte · Bahía 02',
    stock: 1,
    minStock: 2,
    costPrice: 18400,
    salePrice: 22900,
    status: 'Stock Bajo',
    imageUrl: '/src/assets/images/moto_adventure_enduro_1795362915752.jpg',
    notes: 'Equipada con defensas tubulares y soportes para maletas de aluminio.',
    updatedAt: '2026-11-22T06:20:00.000Z',
  },
  {
    id: 'moto-4',
    brand: 'Triumph',
    model: 'Bonneville T120 Black',
    year: 2025,
    cc: 1200,
    category: 'Clásica',
    vin: 'SMTD41HF9ST774102',
    sku: 'MOT-TRI-T120-25',
    color: 'Acero Cepillado / Negro',
    location: 'Sala B · Clásicas 02',
    stock: 2,
    minStock: 1,
    costPrice: 11200,
    salePrice: 14100,
    status: 'En Stock',
    imageUrl: '/src/assets/images/moto_cruiser_classic_1795362916000.jpg',
    notes: 'Edición especial con escape cromado y asiento acolchado en piel negra.',
    updatedAt: '2026-11-21T18:10:00.000Z',
  },
  {
    id: 'moto-5',
    brand: 'Kawasaki',
    model: 'Z900 SE',
    year: 2026,
    cc: 948,
    category: 'Naked',
    vin: 'JKAZR900F1TA03219',
    sku: 'MOT-KAW-Z900-26',
    color: 'Gris Grafito / Negro',
    location: 'Taller · Revisión PDI',
    stock: 1,
    minStock: 2,
    costPrice: 9100,
    salePrice: 11350,
    status: 'En Taller',
    imageUrl: '/src/assets/images/moto_naked_street_1795362915353.jpg',
    notes: 'En inspección pre-entrega (PDI) y ajuste de suspensión trasera.',
    updatedAt: '2026-11-21T15:30:00.000Z',
  },
  {
    id: 'moto-6',
    brand: 'Aprilia',
    model: 'RSV4 Factory',
    year: 2025,
    cc: 1099,
    category: 'Deportiva',
    vin: 'ZD4KY0001SS001944',
    sku: 'MOT-APR-RSV4-25',
    color: 'Rojo / Carbono',
    location: 'Bodega Sur · Bahía 05',
    stock: 0,
    minStock: 1,
    costPrice: 21500,
    salePrice: 25990,
    status: 'Agotado',
    imageUrl: '/src/assets/images/moto_sport_superbike_1795362915650.jpg',
    notes: 'Última unidad vendida el 20/11. Pedido de reposición en tránsito.',
    updatedAt: '2026-11-20T19:00:00.000Z',
  },
];

const SEED_MOVEMENTS: MovementRecord[] = [
  {
    id: 'mov-1',
    motorcycleId: 'moto-1',
    motorcycleLabel: 'Ducati Panigale V4 S (2026)',
    sku: 'MOT-DUC-V4S-26',
    type: 'Ingreso',
    delta: 3,
    previousStock: 0,
    newStock: 3,
    note: 'Recepción de lote desde planta importadora',
    timestamp: '2026-11-22T07:00:00.000Z',
  },
  {
    id: 'mov-2',
    motorcycleId: 'moto-3',
    motorcycleLabel: 'BMW R 1250 GS Adventure (2025)',
    sku: 'MOT-BMW-1250GS-25',
    type: 'Venta',
    delta: -1,
    previousStock: 2,
    newStock: 1,
    note: 'Venta directa · Factura #4812',
    timestamp: '2026-11-22T06:20:00.000Z',
  },
  {
    id: 'mov-3',
    motorcycleId: 'moto-6',
    motorcycleLabel: 'Aprilia RSV4 Factory (2025)',
    sku: 'MOT-APR-RSV4-25',
    type: 'Venta',
    delta: -1,
    previousStock: 1,
    newStock: 0,
    note: 'Entrega completa al cliente · Stock agotado',
    timestamp: '2026-11-20T19:00:00.000Z',
  },
];

function computeDerivedStatus(stock: number, minStock: number, currentStatus: string): string {
  if (stock <= 0) return 'Agotado';
  if (currentStatus === 'En Taller' || currentStatus === 'Reservada') return currentStatus;
  if (stock <= minStock) return 'Stock Bajo';
  return 'En Stock';
}

function readStore(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const initial: StoreData = {
      motorcycles: SEED_MOTORCYCLES,
      movements: SEED_MOVEMENTS,
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  return JSON.parse(raw) as StoreData;
}

function writeStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

app.get('/api/inventory', (_req: Request, res: Response) => {
  try {
    const data = readStore();
    res.json(data);
  } catch (err: unknown) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al leer el inventario.',
    });
  }
});

app.post('/api/motorcycles', (req: Request, res: Response) => {
  try {
    const body = req.body as Partial<MotorcycleRecord>;
    if (!body.brand?.trim() || !body.model?.trim()) {
      res.status(400).json({ error: 'La marca y el modelo son obligatorios.' });
      return;
    }

    const store = readStore();
    const stock = Math.max(0, Math.floor(Number(body.stock) || 0));
    const minStock = Math.max(0, Math.floor(Number(body.minStock) || 1));
    const year = Math.max(1950, Math.floor(Number(body.year) || 2026));
    const cc = Math.max(50, Math.floor(Number(body.cc) || 600));
    const costPrice = Math.max(0, Number(body.costPrice) || 0);
    const salePrice = Math.max(0, Number(body.salePrice) || 0);
    const now = new Date().toISOString();

    const id = `moto-${Date.now()}`;
    const sku =
      body.sku?.trim() ||
      `MOT-${body.brand.trim().slice(0, 3).toUpperCase()}-${String(year).slice(-2)}-${String(
        Date.now()
      ).slice(-4)}`;

    const status = computeDerivedStatus(stock, minStock, body.status || 'En Stock');

    const record: MotorcycleRecord = {
      id,
      brand: body.brand.trim(),
      model: body.model.trim(),
      year,
      cc,
      category: body.category || 'Naked',
      vin: body.vin?.trim() || 'PENDIENTE-VIN',
      sku,
      color: body.color?.trim() || 'Negro',
      location: body.location?.trim() || 'Sala Principal',
      stock,
      minStock,
      costPrice,
      salePrice,
      status,
      imageUrl: body.imageUrl?.trim() || '',
      notes: body.notes?.trim() || '',
      updatedAt: now,
    };

    const movement: MovementRecord = {
      id: `mov-${Date.now()}`,
      motorcycleId: id,
      motorcycleLabel: `${record.brand} ${record.model} (${record.year})`,
      sku: record.sku,
      type: 'Creación',
      delta: stock,
      previousStock: 0,
      newStock: stock,
      note: 'Alta de nueva motocicleta en inventario',
      timestamp: now,
    };

    store.motorcycles.unshift(record);
    store.movements.unshift(movement);
    writeStore(store);

    res.status(201).json({ motorcycle: record, movement });
  } catch (err: unknown) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'No se pudo registrar la motocicleta.',
    });
  }
});

app.patch('/api/motorcycles/:id', (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    const body = req.body as Partial<MotorcycleRecord>;
    const store = readStore();
    const index = store.motorcycles.findIndex((m) => m.id === id);

    if (index === -1) {
      res.status(404).json({ error: 'Motocicleta no encontrada.' });
      return;
    }

    const existing = store.motorcycles[index];
    const nextStock =
      body.stock !== undefined ? Math.max(0, Math.floor(Number(body.stock))) : existing.stock;
    const nextMinStock =
      body.minStock !== undefined
        ? Math.max(0, Math.floor(Number(body.minStock)))
        : existing.minStock;
    const requestedStatus = body.status ?? existing.status;
    const nextStatus =
      body.status && (body.status === 'En Taller' || body.status === 'Reservada')
        ? nextStock > 0
          ? body.status
          : 'Agotado'
        : computeDerivedStatus(nextStock, nextMinStock, requestedStatus);

    const now = new Date().toISOString();
    const updated: MotorcycleRecord = {
      ...existing,
      brand: body.brand !== undefined ? body.brand.trim() : existing.brand,
      model: body.model !== undefined ? body.model.trim() : existing.model,
      year: body.year !== undefined ? Math.floor(Number(body.year)) : existing.year,
      cc: body.cc !== undefined ? Math.floor(Number(body.cc)) : existing.cc,
      category: body.category ?? existing.category,
      vin: body.vin !== undefined ? body.vin.trim() : existing.vin,
      sku: body.sku !== undefined ? body.sku.trim() : existing.sku,
      color: body.color !== undefined ? body.color.trim() : existing.color,
      location: body.location !== undefined ? body.location.trim() : existing.location,
      stock: nextStock,
      minStock: nextMinStock,
      costPrice: body.costPrice !== undefined ? Math.max(0, Number(body.costPrice)) : existing.costPrice,
      salePrice: body.salePrice !== undefined ? Math.max(0, Number(body.salePrice)) : existing.salePrice,
      status: nextStatus,
      imageUrl: body.imageUrl !== undefined ? body.imageUrl.trim() : existing.imageUrl,
      notes: body.notes !== undefined ? body.notes.trim() : existing.notes,
      updatedAt: now,
    };

    store.motorcycles[index] = updated;

    let movement: MovementRecord | null = null;
    if (nextStock !== existing.stock) {
      movement = {
        id: `mov-${Date.now()}`,
        motorcycleId: updated.id,
        motorcycleLabel: `${updated.brand} ${updated.model} (${updated.year})`,
        sku: updated.sku,
        type: 'Ajuste',
        delta: nextStock - existing.stock,
        previousStock: existing.stock,
        newStock: nextStock,
        note: 'Actualización manual desde ficha técnica',
        timestamp: now,
      };
      store.movements.unshift(movement);
    }

    writeStore(store);
    res.json({ motorcycle: updated, movement });
  } catch (err: unknown) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'No se pudo actualizar la motocicleta.',
    });
  }
});

app.post('/api/motorcycles/:id/adjust', (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    const { delta, type, note, status } = req.body as {
      delta?: number;
      type?: string;
      note?: string;
      status?: string;
    };

    const store = readStore();
    const index = store.motorcycles.findIndex((m) => m.id === id);

    if (index === -1) {
      res.status(404).json({ error: 'Motocicleta no encontrada.' });
      return;
    }

    const existing = store.motorcycles[index];
    const safeDelta = Math.trunc(Number(delta) || 0);
    const newStock = Math.max(0, existing.stock + safeDelta);
    const actualDelta = newStock - existing.stock;
    const now = new Date().toISOString();

    let nextStatus = computeDerivedStatus(
      newStock,
      existing.minStock,
      status || existing.status
    );
    if (type === 'Taller' && newStock > 0) nextStatus = 'En Taller';
    if (type === 'Reserva' && newStock > 0) nextStatus = 'Reservada';
    if (type === 'Ingreso' && newStock > existing.minStock) nextStatus = 'En Stock';

    const updated: MotorcycleRecord = {
      ...existing,
      stock: newStock,
      status: nextStatus,
      updatedAt: now,
    };

    const movement: MovementRecord = {
      id: `mov-${Date.now()}`,
      motorcycleId: existing.id,
      motorcycleLabel: `${existing.brand} ${existing.model} (${existing.year})`,
      sku: existing.sku,
      type: type || (actualDelta >= 0 ? 'Ingreso' : 'Venta'),
      delta: actualDelta,
      previousStock: existing.stock,
      newStock,
      note: note?.trim() || (actualDelta >= 0 ? 'Ingreso de unidad' : 'Salida de inventario'),
      timestamp: now,
    };

    store.motorcycles[index] = updated;
    store.movements.unshift(movement);
    writeStore(store);

    res.json({ motorcycle: updated, movement });
  } catch (err: unknown) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al ajustar el stock.',
    });
  }
});

app.delete('/api/motorcycles/:id', (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    const store = readStore();
    const index = store.motorcycles.findIndex((m) => m.id === id);

    if (index === -1) {
      res.status(404).json({ error: 'Motocicleta no encontrada.' });
      return;
    }

    const removed = store.motorcycles[index];
    store.motorcycles.splice(index, 1);

    const movement: MovementRecord = {
      id: `mov-${Date.now()}`,
      motorcycleId: removed.id,
      motorcycleLabel: `${removed.brand} ${removed.model} (${removed.year})`,
      sku: removed.sku,
      type: 'Eliminación',
      delta: -removed.stock,
      previousStock: removed.stock,
      newStock: 0,
      note: 'Registro eliminado del inventario',
      timestamp: new Date().toISOString(),
    };
    store.movements.unshift(movement);
    writeStore(store);

    res.json({ deletedId: id, movement });
  } catch (err: unknown) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'No se pudo eliminar la motocicleta.',
    });
  }
});

app.post('/api/inventory/reset', (_req: Request, res: Response) => {
  try {
    const initial: StoreData = {
      motorcycles: SEED_MOTORCYCLES,
      movements: SEED_MOVEMENTS,
    };
    writeStore(initial);
    res.json(initial);
  } catch (err: unknown) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'No se pudo restablecer el inventario.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MotoStock server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
