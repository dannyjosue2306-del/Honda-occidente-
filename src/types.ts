export type MotorcycleCategory =
  | 'Deportiva'
  | 'Adventure'
  | 'Montañera'
  | 'Mensajera'
  | 'Clásica'
  | 'Scooter'
  | 'Equipos de Fuerza'
  | 'Motores Marinos';

export type MotorcycleStatus =
  | 'En Stock'
  | 'Stock Bajo'
  | 'Agotado'
  | 'Reservada'
  | 'En Taller';

export type WarehouseName = 'Chinandega 1' | 'Chinandega 2' | 'Somotillo';

export type MovementType =
  | 'Ingreso'
  | 'Venta'
  | 'Reserva'
  | 'Taller'
  | 'Ajuste'
  | 'Creación'
  | 'Eliminación'
  | 'Traslado';

export type TeamRole = 'admin' | 'viewer';

export interface Motorcycle {
  id: string;
  brand: string;
  model: string;
  year: number;
  cc: number;
  category: MotorcycleCategory;
  vin: string;
  sku: string;
  color: string;
  location: string;
  stock: number;
  minStock: number;
  costPrice: number;
  salePrice: number;
  status: MotorcycleStatus;
  imageUrl: string;
  notes: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt: string;
}

export interface CatalogModel {
  id: string;
  brand: string;
  model: string;
  year: number;
  cc: number;
  category: MotorcycleCategory;
  sku: string;
  salePrice: number;
  imageUrl: string;
  notes: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  motorcycleId: string;
  motorcycleLabel: string;
  sku: string;
  type: MovementType;
  delta: number;
  previousStock: number;
  newStock: number;
  note: string;
  createdBy?: string;
  createdByEmail?: string;
  timestamp: string;
}

export interface TeamMember {
  id: string;
  email: string;
  displayName: string;
  role: TeamRole;
  addedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export type MotorcycleFormData = Omit<Motorcycle, 'id' | 'updatedAt' | 'createdAt' | 'updatedBy'>;

export interface MotorcycleUnitInput {
  vin: string;
  sku?: string;
  color: string;
  location: WarehouseName;
  status: MotorcycleStatus;
}

export interface SaleRecord {
  id: string;
  motorcycleId: string;
  motorcycleLabel: string;
  sku: string;
  vin: string;
  color: string;
  warehouse: string;
  salesAgent: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  saleMonth: string;
  note: string;
  createdBy?: string;
  createdByEmail?: string;
  timestamp: string;
}
