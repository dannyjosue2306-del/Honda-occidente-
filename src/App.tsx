import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { AlertCircle, Download, Eye, Search, ShieldCheck, Warehouse, X } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { CatalogGrid } from './components/CatalogGrid';
import { CategoryDistributionChart } from './components/CategoryDistributionChart';
import { DeleteMotorcycleModal } from './components/DeleteMotorcycleModal';
import { DetailDrawer } from './components/DetailDrawer';
import { Header, type ActiveView } from './components/Header';
import { HondaBackgroundMark, HondaWingSvg } from './components/HondaBackgroundMark';
import { InventoryTable } from './components/InventoryTable';
import { MotorcycleFormModal } from './components/MotorcycleFormModal';
import { MovementsWorkspace } from './components/MovementsWorkspace';
import { SalesWorkspace } from './components/SalesWorkspace';
import { TeamAccessModal } from './components/TeamAccessModal';
import {
  MAX_TEAM_MEMBERS,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  auth,
  db,
  emailToDocId,
  handleFirestoreError,
  signInWithGoogle,
  signOut,
} from './firebase';
import type {
  CatalogModel,
  InventoryMovement,
  Motorcycle,
  MotorcycleCategory,
  MotorcycleFormData,
  MotorcycleStatus,
  MotorcycleUnitInput,
  MovementType,
  SaleRecord,
  TeamMember,
  TeamRole,
  WarehouseName,
} from './types';
import {
  CATEGORIES,
  LEGACY_WAREHOUSE_MAP,
  PRESET_IMAGES,
  STATUSES,
  WAREHOUSES,
  buildCatalogModelId,
  formatCurrency,
  formatDateTime,
  normalizeCategory,
} from './utils/formatters';
import { downloadWarehouseInventoryPdf } from './utils/pdfDocuments';
import {
  LEGACY_GROUPED_SEED_IDS,
  buildSubdividedUnits,
} from './utils/seedData';

function toIsoString(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function computeDerivedStatus(stock: number, minStock: number, currentStatus: string): MotorcycleStatus {
  if (stock <= 0) return 'Agotado';
  if (currentStatus === 'En Taller' || currentStatus === 'Reservada') {
    return currentStatus as MotorcycleStatus;
  }
  if (minStock > 0 && stock <= minStock) return 'Stock Bajo';
  return 'En Stock';
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<TeamRole | null>(null);
  const [roleChecked, setRoleChecked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [motorcycles, setMotorcycles] = useState<Motorcycle[]>([]);
  const [catalogModels, setCatalogModels] = useState<CatalogModel[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('inventory');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('Todas');

  const [selectedMotoId, setSelectedMotoId] = useState<string | null>(null);
  const [catalogPreviewMoto, setCatalogPreviewMoto] = useState<Motorcycle | null>(null);
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMoto, setEditingMoto] = useState<Motorcycle | null>(null);
  const [prefillCatalogModel, setPrefillCatalogModel] = useState<CatalogModel | null>(null);
  const [deletingMotos, setDeletingMotos] = useState<Motorcycle[] | null>(null);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);

  const cleanStartAttemptedRef = useRef(false);
  const cleanStartVerifiedRef = useRef(false);
  const warehouseMigrationRef = useRef(false);
  const categoryMigrationRef = useRef(false);
  const catalogSyncRef = useRef(false);
  const subdivisionMigrationRef = useRef(false);
  const zeroCleanupIdsRef = useRef<Set<string>>(new Set());

  // 1. Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      if (!nextUser) {
        setRole(null);
        setRoleChecked(true);
        setMotorcycles([]);
        setCatalogModels([]);
        setMovements([]);
        setSales([]);
        setTeamMembers([]);
        setCatalogPreviewMoto(null);
        setPrefillCatalogModel(null);
        cleanStartAttemptedRef.current = false;
        cleanStartVerifiedRef.current = false;
        warehouseMigrationRef.current = false;
        categoryMigrationRef.current = false;
        catalogSyncRef.current = false;
        subdivisionMigrationRef.current = false;
        zeroCleanupIdsRef.current.clear();
      } else {
        setRoleChecked(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Role Verification Listener (Bootstrapped Admin + /teamMembers/{emailKey})
  useEffect(() => {
    if (!authReady || !user) return;
    const email = (user.email || '').trim().toLowerCase();
    if (!email) {
      setRole(null);
      setRoleChecked(true);
      return;
    }

    const docId = emailToDocId(email);
    const isPrimary = email === PRIMARY_ADMIN_EMAIL;

    if (isPrimary) {
      setRole('admin');
      setRoleChecked(true);
      const memberRef = doc(db, 'teamMembers', docId);
      void getDoc(memberRef)
        .then((snap) => {
          if (!snap.exists()) {
            return setDoc(memberRef, {
              email,
              displayName: (user.displayName || 'Administrador Principal').slice(0, 80),
              role: 'admin',
              addedBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        })
        .catch((err) => {
          console.error('Error asegurando perfil admin principal:', err);
        });
      return;
    }

    const memberPath = `teamMembers/${docId}`;
    const unsubscribe = onSnapshot(
      doc(db, 'teamMembers', docId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { role?: TeamRole };
          setRole(data.role === 'admin' ? 'admin' : data.role === 'viewer' ? 'viewer' : null);
        } else {
          setRole(null);
        }
        setRoleChecked(true);
      },
      (err) => {
        setRole(null);
        setRoleChecked(true);
        handleFirestoreError(err, OperationType.GET, memberPath);
      }
    );

    return () => unsubscribe();
  }, [authReady, user]);

  const wipeOperationalData = async () => {
    const targetCollections = ['motorcycles', 'catalogModels', 'sales', 'movements'] as const;
    const CHUNK_SIZE = 200;
    for (const colName of targetCollections) {
      const snap = await getDocs(collection(db, colName));
      if (snap.empty) continue;
      for (let i = 0; i < snap.docs.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        for (const docSnap of snap.docs.slice(i, i + CHUNK_SIZE)) {
          batch.delete(docSnap.ref);
        }
        await batch.commit();
      }
    }
  };

  // 3. Real-time Inventory & Movements Listeners (Only when authorized)
  useEffect(() => {
    if (!authReady || !user || !roleChecked || !role) {
      return;
    }

    setIsLoading(true);

    // One-time clean start initialization: ensures existing demo/test data is cleared once so the app starts from 0
    if (role === 'admin' && !cleanStartAttemptedRef.current) {
      cleanStartAttemptedRef.current = true;
      void (async () => {
        try {
          const markerRef = doc(db, 'appConfig', 'clean_start_v1');
          const markerSnap = await getDoc(markerRef);
          if (!markerSnap.exists()) {
            await wipeOperationalData();
            await setDoc(markerRef, {
              initialized: true,
              updatedBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          cleanStartVerifiedRef.current = true;
        } catch (err) {
          console.error('Error verificando inicio limpio del sistema:', err);
        }
      })();
    }

    const catalogPath = 'catalogModels';
    const catalogQuery = query(collection(db, catalogPath), orderBy('model', 'asc'));
    const unsubCatalog = onSnapshot(
      catalogQuery,
      (snapshot) => {
        const list: CatalogModel[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            brand: String(data.brand || ''),
            model: String(data.model || ''),
            year: Number(data.year) || 2026,
            cc: Number(data.cc) || 0,
            category: normalizeCategory(data.category),
            sku: String(data.sku || ''),
            salePrice: Number(data.salePrice) || 0,
            imageUrl: String(data.imageUrl || ''),
            notes: String(data.notes || ''),
            updatedAt: toIsoString(data.updatedAt),
          };
        });
        setCatalogModels(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, catalogPath);
      }
    );

    const motosPath = 'motorcycles';
    const motosQuery = query(collection(db, motosPath), orderBy('updatedAt', 'desc'));
    const unsubMotos = onSnapshot(
      motosQuery,
      (snapshot) => {
        const rawCategories = new Map<string, string>();
        const allList: Motorcycle[] = snapshot.docs.map((d) => {
          const data = d.data();
          const rawCat = String(data.category || '');
          rawCategories.set(d.id, rawCat);
          return {
            id: d.id,
            brand: String(data.brand || ''),
            model: String(data.model || ''),
            year: Number(data.year) || 2026,
            cc: Number(data.cc) || 0,
            category: normalizeCategory(rawCat),
            vin: String(data.vin || ''),
            sku: String(data.sku || ''),
            color: String(data.color || ''),
            location: String(data.location || ''),
            stock: Number(data.stock) || 0,
            minStock: Number(data.minStock) || 0,
            costPrice: Number(data.costPrice) || 0,
            salePrice: Number(data.salePrice) || 0,
            status: (data.status as MotorcycleStatus) || 'En Stock',
            imageUrl: String(data.imageUrl || ''),
            notes: String(data.notes || ''),
            updatedBy: String(data.updatedBy || ''),
            createdAt: toIsoString(data.createdAt),
            updatedAt: toIsoString(data.updatedAt),
          };
        });
        const activeList = allList.filter((m) => m.stock > 0);
        setMotorcycles(activeList);
        setIsLoading(false);

        // Only run maintenance migrations after clean-start verification & when inventory is non-empty
        if (!snapshot.empty && role === 'admin' && cleanStartVerifiedRef.current) {
          if (!subdivisionMigrationRef.current) {
            const legacyGrouped = allList.filter((m) => LEGACY_GROUPED_SEED_IDS.includes(m.id));
            if (legacyGrouped.length > 0) {
              subdivisionMigrationRef.current = true;
              void (async () => {
                try {
                  const batch = writeBatch(db);
                  for (const oldDoc of legacyGrouped) {
                    batch.delete(doc(db, 'motorcycles', oldDoc.id));
                    if (oldDoc.stock <= 0) continue;
                    const units = buildSubdividedUnits(oldDoc);
                    for (const unit of units) {
                      const { id: unitId, ...rest } = unit;
                      batch.set(doc(db, 'motorcycles', unitId), {
                        ...rest,
                        category: normalizeCategory(rest.category),
                        brand: rest.brand.slice(0, 60),
                        model: rest.model.slice(0, 80),
                        year: Math.floor(rest.year),
                        cc: Math.floor(rest.cc),
                        stock: Math.floor(rest.stock),
                        minStock: Math.floor(rest.minStock),
                        costPrice: Number(rest.costPrice) || 0,
                        salePrice: Number(rest.salePrice) || 0,
                        updatedBy: user.uid,
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });
                    }
                  }
                  await batch.commit();
                } catch (err) {
                  console.error('Error subdividiendo inventario:', err);
                }
              })();
              return;
            }
            subdivisionMigrationRef.current = true;
          }

          if (!warehouseMigrationRef.current) {
            warehouseMigrationRef.current = true;
            const legacyDocs = activeList.filter((m) => Boolean(LEGACY_WAREHOUSE_MAP[m.location]));
            if (legacyDocs.length > 0) {
              void (async () => {
                try {
                  const batch = writeBatch(db);
                  for (const m of legacyDocs) {
                    const mapped = LEGACY_WAREHOUSE_MAP[m.location];
                    if (mapped) {
                      batch.update(doc(db, 'motorcycles', m.id), {
                        location: mapped,
                        category: normalizeCategory(m.category),
                        updatedBy: user.uid,
                        updatedAt: serverTimestamp(),
                      });
                    }
                  }
                  await batch.commit();
                } catch (err) {
                  console.error('Error migrando bodegas heredadas:', err);
                }
              })();
            }
          }

          if (!categoryMigrationRef.current) {
            categoryMigrationRef.current = true;
            const legacyCategoryDocs = activeList.filter((m) => {
              const rawCat = rawCategories.get(m.id) ?? '';
              return rawCat !== normalizeCategory(rawCat);
            });
            if (legacyCategoryDocs.length > 0) {
              void (async () => {
                try {
                  const batch = writeBatch(db);
                  for (const m of legacyCategoryDocs) {
                    batch.update(doc(db, 'motorcycles', m.id), {
                      category: normalizeCategory(rawCategories.get(m.id)),
                      updatedBy: user.uid,
                      updatedAt: serverTimestamp(),
                    });
                  }
                  await batch.commit();
                } catch (err) {
                  console.error('Error migrando categorías heredadas:', err);
                }
              })();
            }
          }

          if (!catalogSyncRef.current && activeList.length > 0) {
            catalogSyncRef.current = true;
            void (async () => {
              try {
                const existingSnap = await getDocs(collection(db, 'catalogModels'));
                const existingIds = new Set(existingSnap.docs.map((d) => d.id));
                const modelCandidates = new Map<string, CatalogModel>();

                for (const m of activeList) {
                  const catId = buildCatalogModelId(m.brand, m.model, Math.floor(m.year));
                  if (!modelCandidates.has(catId)) {
                    modelCandidates.set(catId, {
                      id: catId,
                      brand: m.brand.slice(0, 60),
                      model: m.model.slice(0, 80),
                      year: Math.max(1950, Math.min(2035, Math.floor(m.year))),
                      cc: Math.max(0, Math.min(10000, Math.floor(m.cc))),
                      category: normalizeCategory(m.category),
                      sku: (m.sku || 'HON-UNIT').slice(0, 40),
                      salePrice: Math.max(0, Number(m.salePrice) || 0),
                      imageUrl: (m.imageUrl || '').slice(0, 250000),
                      notes: (m.notes || '').slice(0, 500),
                      updatedAt: m.updatedAt,
                    });
                  }
                }

                const toCreate = Array.from(modelCandidates.values()).filter(
                  (c) => !existingIds.has(c.id)
                );
                if (toCreate.length > 0) {
                  const batch = writeBatch(db);
                  for (const item of toCreate) {
                    const { id: catId, updatedAt: _omit, ...rest } = item;
                    batch.set(doc(db, 'catalogModels', catId), {
                      ...rest,
                      updatedBy: user.uid,
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    });
                  }
                  await batch.commit();
                }
              } catch (err) {
                console.error('Error sincronizando catálogo fijo:', err);
              }
            })();
          }

          const zeroDocs = allList.filter(
            (m) =>
              m.stock <= 0 &&
              !LEGACY_GROUPED_SEED_IDS.includes(m.id) &&
              !zeroCleanupIdsRef.current.has(m.id)
          );
          if (zeroDocs.length > 0) {
            zeroDocs.forEach((m) => zeroCleanupIdsRef.current.add(m.id));
            void (async () => {
              try {
                const CHUNK_SIZE = 200;
                for (let i = 0; i < zeroDocs.length; i += CHUNK_SIZE) {
                  const batch = writeBatch(db);
                  for (const zeroMoto of zeroDocs.slice(i, i + CHUNK_SIZE)) {
                    batch.delete(doc(db, 'motorcycles', zeroMoto.id));
                  }
                  await batch.commit();
                }
              } catch (err) {
                console.error('Error limpiando motocicletas sin stock (0):', err);
              }
            })();
          }
        }
      },
      (err) => {
        setIsLoading(false);
        handleFirestoreError(err, OperationType.LIST, motosPath);
      }
    );

    let unsubMovs = () => {};
    let unsubSales = () => {};
    let unsubTeam = () => {};

    if (role === 'admin') {
      const movsPath = 'movements';
      const movsQuery = query(collection(db, movsPath), orderBy('createdAt', 'desc'), limit(100));
      unsubMovs = onSnapshot(
        movsQuery,
        (snapshot) => {
          const list: InventoryMovement[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              motorcycleId: String(data.motorcycleId || ''),
              motorcycleLabel: String(data.motorcycleLabel || ''),
              sku: String(data.sku || ''),
              type: (data.type as MovementType) || 'Ajuste',
              delta: Number(data.delta) || 0,
              previousStock: Number(data.previousStock) || 0,
              newStock: Number(data.newStock) || 0,
              note: String(data.note || ''),
              createdBy: String(data.createdBy || ''),
              createdByEmail: String(data.createdByEmail || ''),
              timestamp: toIsoString(data.createdAt),
            };
          });
          setMovements(list);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, movsPath);
        }
      );

      const salesPath = 'sales';
      const salesQuery = query(collection(db, salesPath), orderBy('createdAt', 'desc'), limit(500));
      unsubSales = onSnapshot(
        salesQuery,
        (snapshot) => {
          const list: SaleRecord[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              motorcycleId: String(data.motorcycleId || ''),
              motorcycleLabel: String(data.motorcycleLabel || ''),
              sku: String(data.sku || ''),
              vin: String(data.vin || ''),
              color: String(data.color || ''),
              warehouse: String(data.warehouse || ''),
              salesAgent: String(data.salesAgent || ''),
              quantity: Number(data.quantity) || 1,
              unitPrice: Number(data.unitPrice) || 0,
              totalAmount: Number(data.totalAmount) || 0,
              saleMonth: String(data.saleMonth || ''),
              note: String(data.note || ''),
              createdBy: String(data.createdBy || ''),
              createdByEmail: String(data.createdByEmail || ''),
              timestamp: toIsoString(data.createdAt),
            };
          });
          setSales(list);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, salesPath);
        }
      );

      const teamPath = 'teamMembers';
      unsubTeam = onSnapshot(
        collection(db, teamPath),
        (snapshot) => {
          const members: TeamMember[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              email: String(data.email || ''),
              displayName: String(data.displayName || ''),
              role: data.role === 'admin' ? 'admin' : 'viewer',
              addedBy: String(data.addedBy || ''),
              createdAt: toIsoString(data.createdAt),
              updatedAt: toIsoString(data.updatedAt),
            };
          });
          members.sort((a, b) => {
            if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
            return a.email.localeCompare(b.email);
          });
          setTeamMembers(members);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, teamPath);
        }
      );
    } else {
      setMovements([]);
      setSales([]);
      setTeamMembers([]);
    }

    return () => {
      unsubCatalog();
      unsubMotos();
      unsubMovs();
      unsubSales();
      unsubTeam();
    };
  }, [authReady, user, roleChecked, role]);

  const canEdit = role === 'admin';
  const effectiveView: ActiveView =
    !canEdit && (activeView === 'movements' || activeView === 'sales') ? 'inventory' : activeView;

  const selectedMoto = useMemo(
    () => motorcycles.find((m) => m.id === selectedMotoId) ?? null,
    [motorcycles, selectedMotoId]
  );

  const activeDrawerMoto = selectedMoto ?? catalogPreviewMoto;

  const siblingUnits = useMemo(() => {
    if (!selectedMoto) return [];
    const targetBrand = selectedMoto.brand.trim().toLowerCase();
    const targetModel = selectedMoto.model.trim().toLowerCase();
    return motorcycles
      .filter(
        (m) =>
          m.brand.trim().toLowerCase() === targetBrand &&
          m.model.trim().toLowerCase() === targetModel &&
          m.year === selectedMoto.year
      )
      .sort((a, b) => a.vin.localeCompare(b.vin));
  }, [motorcycles, selectedMoto]);

  const filteredMotorcycles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return motorcycles.filter((m) => {
      if (categoryFilter !== 'Todas' && m.category !== categoryFilter) return false;
      if (statusFilter !== 'Todos' && m.status !== statusFilter) return false;
      if (warehouseFilter !== 'Todas' && m.location !== warehouseFilter) return false;
      if (!q) return true;
      return (
        m.brand.toLowerCase().includes(q) ||
        m.model.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.vin.toLowerCase().includes(q) ||
        m.color.toLowerCase().includes(q) ||
        m.location.toLowerCase().includes(q) ||
        String(m.year).includes(q)
      );
    });
  }, [motorcycles, searchQuery, categoryFilter, statusFilter, warehouseFilter]);

  const warehouseStats = useMemo(() => {
    return WAREHOUSES.map((name) => {
      const items = motorcycles.filter((m) => m.location === name);
      const units = items.reduce((sum, m) => sum + m.stock, 0);
      const uniqueModels = new Set(
        items.filter((m) => m.stock > 0).map((m) => `${m.brand.toLowerCase()}|${m.model.toLowerCase()}|${m.year}`)
      ).size;
      return {
        name,
        units,
        modelsCount: uniqueModels,
        modelsWithStock: uniqueModels,
      };
    });
  }, [motorcycles]);

  const kpis = useMemo(() => {
    const totalUnits = motorcycles.reduce((sum, m) => sum + m.stock, 0);

    const modelGroups = new Map<string, { stock: number }>();
    for (const m of motorcycles) {
      const key = `${m.brand.trim().toLowerCase()}|${m.model.trim().toLowerCase()}|${m.year}`;
      const existing = modelGroups.get(key) ?? { stock: 0 };
      existing.stock += m.stock;
      modelGroups.set(key, existing);
    }

    const catalogKeys = new Set(
      catalogModels.map(
        (c) => `${c.brand.trim().toLowerCase()}|${c.model.trim().toLowerCase()}|${c.year}`
      )
    );
    for (const key of modelGroups.keys()) {
      catalogKeys.add(key);
    }

    const modelsCount = catalogKeys.size;
    let availableModelsCount = 0;
    let lowOrEmptyCount = 0;
    for (const grp of modelGroups.values()) {
      if (grp.stock > 0) availableModelsCount++;
      if (grp.stock <= 1) lowOrEmptyCount++;
    }

    const workshopOrReservedUnits = motorcycles
      .filter((m) => m.status === 'En Taller' || m.status === 'Reservada')
      .reduce((sum, m) => sum + m.stock, 0);

    return {
      totalUnits,
      modelsCount,
      availableModelsCount,
      lowOrEmptyCount,
      workshopOrReservedUnits,
    };
  }, [motorcycles, catalogModels]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
  };

  const commitStockAdjustment = async (
    moto: Motorcycle,
    delta: number,
    type: MovementType,
    note: string
  ) => {
    if (!user || !canEdit) return;
    const safeDelta = Math.trunc(delta);
    const newStock = Math.max(0, moto.stock + safeDelta);
    const actualDelta = newStock - moto.stock;

    let nextStatus = computeDerivedStatus(newStock, moto.minStock, moto.status);
    if (type === 'Taller' && newStock > 0) nextStatus = 'En Taller';
    if (type === 'Reserva' && newStock > 0) nextStatus = 'Reservada';
    if (type === 'Ingreso' && newStock > moto.minStock) nextStatus = 'En Stock';

    const batch = writeBatch(db);
    const motoRef = doc(db, 'motorcycles', moto.id);
    const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const movRef = doc(db, 'movements', movId);

    if (newStock <= 0) {
      batch.delete(motoRef);
    } else {
      batch.update(motoRef, {
        category: normalizeCategory(moto.category),
        stock: Math.floor(newStock),
        status: nextStatus,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(movRef, {
      motorcycleId: moto.id,
      motorcycleLabel: `${moto.brand} ${moto.model} (${moto.year})`.slice(0, 150),
      sku: moto.sku.slice(0, 40),
      type,
      delta: Math.trunc(actualDelta),
      previousStock: Math.floor(moto.stock),
      newStock: Math.floor(newStock),
      note: note.trim().slice(0, 300),
      createdBy: user.uid,
      createdByEmail: (user.email || '').slice(0, 120),
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `motorcycles/${moto.id}`);
    }

    if (newStock <= 0 && selectedMotoId === moto.id) {
      setSelectedMotoId(null);
    }
  };

  const handleSubdivideMoto = async (moto: Motorcycle) => {
    if (!user || !canEdit || moto.stock <= 1) return;
    setAdjustingId(moto.id);
    setIsSaving(true);
    setActionError(null);
    try {
      const units = buildSubdividedUnits(moto);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'motorcycles', moto.id));
      let firstUnitId: string | null = null;
      for (const unit of units) {
        const { id: unitId, ...rest } = unit;
        if (!firstUnitId) firstUnitId = unitId;
        batch.set(doc(db, 'motorcycles', unitId), {
          ...rest,
          brand: rest.brand.slice(0, 60),
          model: rest.model.slice(0, 80),
          year: Math.floor(rest.year),
          cc: Math.floor(rest.cc),
          stock: Math.floor(rest.stock),
          minStock: Math.floor(rest.minStock),
          costPrice: Number(rest.costPrice) || 0,
          salePrice: Number(rest.salePrice) || 0,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'movements', `mov_${Date.now()}`), {
        motorcycleId: firstUnitId ?? moto.id,
        motorcycleLabel: `${moto.brand} ${moto.model} (${moto.year})`.slice(0, 150),
        sku: moto.sku.slice(0, 40),
        type: 'Ajuste',
        delta: 0,
        previousStock: moto.stock,
        newStock: moto.stock,
        note: `Subdivisión en ${units.length} unidades independientes por chasis y color`,
        createdBy: user.uid,
        createdByEmail: (user.email || '').slice(0, 120),
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `motorcycles/${moto.id}`);
      }
      if (selectedMotoId === moto.id && firstUnitId) {
        setSelectedMotoId(firstUnitId);
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'No se pudo subdividir la unidad.');
    } finally {
      setAdjustingId(null);
      setIsSaving(false);
    }
  };

  const handleDrawerAdjust = async (
    moto: Motorcycle,
    payload: { delta: number; type: MovementType; note: string }
  ) => {
    setIsSaving(true);
    setActionError(null);
    try {
      await commitStockAdjustment(moto, payload.delta, payload.type, payload.note);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Error al registrar movimiento.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSellMotorcycle = async (
    moto: Motorcycle,
    payload: {
      salesAgent: string;
      quantity: number;
      unitPrice: number;
      saleMonth: string;
      note: string;
    }
  ): Promise<SaleRecord> => {
    if (!user || !canEdit) {
      throw new Error('No tienes permisos para registrar ventas.');
    }
    const qty = Math.floor(payload.quantity);
    if (qty <= 0 || qty > moto.stock) {
      throw new Error('La cantidad a vender supera el stock disponible.');
    }
    const cleanAgent = payload.salesAgent.trim().slice(0, 80);
    if (!cleanAgent) {
      throw new Error('El nombre del agente vendedor es obligatorio.');
    }
    const cleanUnitPrice = Math.max(0, Number(payload.unitPrice) || 0);
    const totalAmount = Math.max(0, cleanUnitPrice * qty);
    const cleanMonth = /^\d{4}-\d{2}$/.test(payload.saleMonth)
      ? payload.saleMonth
      : new Date().toISOString().slice(0, 7);
    const cleanNote = payload.note.trim().slice(0, 300);

    setIsSaving(true);
    setActionError(null);
    try {
      const newStock = Math.max(0, moto.stock - qty);
      const nextStatus = computeDerivedStatus(newStock, moto.minStock, moto.status);

      const batch = writeBatch(db);
      const ts = Date.now();
      const rand = Math.random().toString(36).slice(2, 6);
      const saleId = `sale_${ts}_${rand}`;
      const movId = `mov_${ts}_${rand}`;

      const motorcycleLabel = `${moto.brand} ${moto.model} (${moto.year})`.slice(0, 150);
      const sku = (moto.sku || 'HON-UNIT').slice(0, 40);
      const vin = (moto.vin || '').slice(0, 40);
      const color = (moto.color || '').slice(0, 50);
      const warehouse = (moto.location || 'Chinandega 1').slice(0, 80);
      const createdByEmail = (user.email || '').slice(0, 120);

      const motoRef = doc(db, 'motorcycles', moto.id);
      if (newStock <= 0) {
        batch.delete(motoRef);
      } else {
        batch.update(motoRef, {
          category: normalizeCategory(moto.category),
          stock: newStock,
          status: nextStatus,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'sales', saleId), {
        motorcycleId: moto.id.slice(0, 128),
        motorcycleLabel,
        sku,
        vin,
        color,
        warehouse,
        salesAgent: cleanAgent,
        quantity: qty,
        unitPrice: cleanUnitPrice,
        totalAmount,
        saleMonth: cleanMonth,
        note: cleanNote,
        createdBy: user.uid,
        createdByEmail,
        createdAt: serverTimestamp(),
      });

      const movNote = `Vendedor: ${cleanAgent} · Bodega ${moto.location}${moto.vin ? ` · Chasis ${moto.vin}` : ''} · ${formatCurrency(totalAmount)}${cleanNote ? ` · ${cleanNote}` : ''}`;
      batch.set(doc(db, 'movements', movId), {
        motorcycleId: moto.id.slice(0, 128),
        motorcycleLabel,
        sku,
        type: 'Venta',
        delta: -qty,
        previousStock: Math.floor(moto.stock),
        newStock: Math.floor(newStock),
        note: movNote.slice(0, 300),
        createdBy: user.uid,
        createdByEmail,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `sales/${saleId}`);
      }

      if (newStock <= 0 && selectedMotoId === moto.id) {
        setSelectedMotoId(null);
      }

      return {
        id: saleId,
        motorcycleId: moto.id.slice(0, 128),
        motorcycleLabel,
        sku,
        vin,
        color,
        warehouse,
        salesAgent: cleanAgent,
        quantity: qty,
        unitPrice: cleanUnitPrice,
        totalAmount,
        saleMonth: cleanMonth,
        note: cleanNote,
        createdBy: user.uid,
        createdByEmail,
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo registrar la venta.';
      setActionError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelSale = async (sale: SaleRecord) => {
    if (!user || !canEdit) return;
    setIsSaving(true);
    setActionError(null);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'sales', sale.id));

      let motoRecord = motorcycles.find((m) => m.id === sale.motorcycleId) ?? null;
      if (!motoRecord) {
        const snap = await getDoc(doc(db, 'motorcycles', sale.motorcycleId));
        if (snap.exists()) {
          const data = snap.data();
          motoRecord = {
            id: snap.id,
            brand: String(data.brand || ''),
            model: String(data.model || ''),
            year: Number(data.year) || 2026,
            cc: Number(data.cc) || 0,
            category: normalizeCategory(data.category),
            vin: String(data.vin || ''),
            sku: String(data.sku || ''),
            color: String(data.color || ''),
            location: String(data.location || ''),
            stock: Number(data.stock) || 0,
            minStock: Number(data.minStock) || 0,
            costPrice: Number(data.costPrice) || 0,
            salePrice: Number(data.salePrice) || 0,
            status: (data.status as MotorcycleStatus) || 'Agotado',
            imageUrl: String(data.imageUrl || ''),
            notes: String(data.notes || ''),
            updatedBy: String(data.updatedBy || ''),
            updatedAt: toIsoString(data.updatedAt),
          };
        }
      }

      const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const movNote = `Cancelación de venta (${sale.salesAgent}) · Bodega ${sale.warehouse}${sale.vin ? ` · Chasis ${sale.vin}` : ''} · ${formatCurrency(sale.totalAmount)}`;

      if (motoRecord) {
        const restoredStock = Math.max(1, Math.floor(motoRecord.stock) + Math.floor(sale.quantity));
        const baseStatus = motoRecord.status === 'Agotado' ? 'En Stock' : motoRecord.status;
        const nextStatus = computeDerivedStatus(restoredStock, motoRecord.minStock, baseStatus);

        batch.update(doc(db, 'motorcycles', motoRecord.id), {
          category: normalizeCategory(motoRecord.category),
          stock: restoredStock,
          status: nextStatus,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'movements', movId), {
          motorcycleId: motoRecord.id.slice(0, 128),
          motorcycleLabel: sale.motorcycleLabel.slice(0, 150),
          sku: (sale.sku || 'HON-UNIT').slice(0, 40),
          type: 'Ingreso',
          delta: Math.floor(sale.quantity),
          previousStock: Math.floor(motoRecord.stock),
          newStock: restoredStock,
          note: movNote.slice(0, 300),
          createdBy: user.uid,
          createdByEmail: (user.email || '').slice(0, 120),
          createdAt: serverTimestamp(),
        });
      } else {
        const labelMatch = sale.motorcycleLabel.trim().match(/^(.+?)\s*\((\d{4})\)$/);
        const rawName = (labelMatch ? labelMatch[1] : sale.motorcycleLabel).trim();
        const parsedYear = labelMatch ? Number(labelMatch[2]) : 2026;
        const safeYear = Math.max(1950, Math.min(2035, Math.floor(parsedYear) || 2026));
        const spaceIdx = rawName.indexOf(' ');
        const parsedBrand =
          (spaceIdx > 0 ? rawName.slice(0, spaceIdx) : 'Honda').trim().slice(0, 60) || 'Honda';
        const parsedModel =
          (spaceIdx > 0 ? rawName.slice(spaceIdx + 1) : rawName).trim().slice(0, 80) || parsedBrand;

        const templateCatalog = catalogModels.find(
          (c) =>
            (sale.sku && c.sku.toLowerCase() === sale.sku.toLowerCase()) ||
            c.model.toLowerCase() === parsedModel.toLowerCase()
        );

        const templateMoto = motorcycles.find(
          (m) =>
            (sale.sku && m.sku.toLowerCase() === sale.sku.toLowerCase()) ||
            m.model.toLowerCase() === parsedModel.toLowerCase()
        );

        const restoredStock = Math.max(1, Math.min(10000, Math.floor(sale.quantity) || 1));
        const safeCategory: MotorcycleCategory = normalizeCategory(
          templateMoto?.category ?? templateCatalog?.category ?? 'Mensajera'
        );
        const safeCc = Math.max(0, Math.min(10000, Math.floor(templateMoto?.cc || templateCatalog?.cc || 0)));
        const safeCostPrice = Math.max(0, Number(templateMoto?.costPrice) || 0);
        const safeSalePrice = Math.max(
          0,
          Number(sale.unitPrice) || Number(templateMoto?.salePrice) || Number(templateCatalog?.salePrice) || 0
        );
        const safeImageUrl = (
          templateMoto?.imageUrl ||
          templateCatalog?.imageUrl ||
          PRESET_IMAGES.naked.url
        ).slice(0, 250000);
        const safeNotes = (
          templateMoto?.notes ||
          templateCatalog?.notes ||
          'Unidad restaurada automáticamente al cancelar venta.'
        ).slice(0, 500);

        batch.set(doc(db, 'motorcycles', sale.motorcycleId), {
          brand: (templateMoto?.brand || parsedBrand).slice(0, 60),
          model: (templateMoto?.model || parsedModel).slice(0, 80),
          year: templateMoto ? Math.max(1950, Math.min(2035, Math.floor(templateMoto.year))) : safeYear,
          cc: safeCc,
          category: safeCategory,
          vin: (sale.vin || '').slice(0, 40),
          sku: (sale.sku || templateMoto?.sku || 'HON-UNIT').slice(0, 40),
          color: (sale.color || 'Negro').slice(0, 50),
          location: (sale.warehouse || 'Chinandega 1').slice(0, 80),
          stock: restoredStock,
          minStock: 0,
          costPrice: safeCostPrice,
          salePrice: safeSalePrice,
          status: 'En Stock',
          imageUrl: safeImageUrl,
          notes: safeNotes,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'movements', movId), {
          motorcycleId: sale.motorcycleId.slice(0, 128),
          motorcycleLabel: sale.motorcycleLabel.slice(0, 150),
          sku: (sale.sku || 'HON-UNIT').slice(0, 40),
          type: 'Ingreso',
          delta: restoredStock,
          previousStock: 0,
          newStock: restoredStock,
          note: movNote.slice(0, 300),
          createdBy: user.uid,
          createdByEmail: (user.email || '').slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `sales/${sale.id}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo cancelar la venta.';
      setActionError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleTransferWarehouse = async (
    sourceMoto: Motorcycle,
    payload: { toWarehouse: WarehouseName; quantity: number; chassisNumber?: string; note: string }
  ): Promise<InventoryMovement> => {
    if (!user || !canEdit) {
      throw new Error('No tienes permisos para trasladar inventario.');
    }
    const cleanChassis = (payload.chassisNumber ?? '').trim().toUpperCase().slice(0, 40);
    const isChassisTransfer = cleanChassis.length > 0;
    const qty = isChassisTransfer ? 1 : Math.floor(payload.quantity);

    if (qty <= 0 || qty > sourceMoto.stock) {
      throw new Error('La cantidad a trasladar supera el stock disponible.');
    }
    if (payload.toWarehouse === sourceMoto.location) {
      throw new Error('La bodega de destino debe ser distinta a la bodega de origen.');
    }

    setIsSaving(true);
    setActionError(null);

    try {
      const existingDest = isChassisTransfer
        ? motorcycles.find(
            (m) =>
              m.id !== sourceMoto.id &&
              m.location === payload.toWarehouse &&
              m.vin.trim().toLowerCase() === cleanChassis.toLowerCase()
          )
        : motorcycles.find(
            (m) =>
              m.id !== sourceMoto.id &&
              m.location === payload.toWarehouse &&
              ((m.sku && sourceMoto.sku && m.sku.toLowerCase() === sourceMoto.sku.toLowerCase()) ||
                (m.brand.toLowerCase() === sourceMoto.brand.toLowerCase() &&
                  m.model.toLowerCase() === sourceMoto.model.toLowerCase() &&
                  m.year === sourceMoto.year &&
                  m.color.toLowerCase() === sourceMoto.color.toLowerCase()))
          );

      const batch = writeBatch(db);
      const sourceRef = doc(db, 'motorcycles', sourceMoto.id);
      const isFullMoveWithoutExistingDest = qty === sourceMoto.stock && !existingDest;

      let newSourceStock = sourceMoto.stock;
      if (isFullMoveWithoutExistingDest) {
        batch.update(sourceRef, {
          category: normalizeCategory(sourceMoto.category),
          location: payload.toWarehouse,
          ...(isChassisTransfer ? { vin: cleanChassis } : {}),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        newSourceStock = Math.max(0, sourceMoto.stock - qty);
        if (newSourceStock <= 0) {
          batch.delete(sourceRef);
        } else {
          const nextSourceStatus = computeDerivedStatus(
            newSourceStock,
            sourceMoto.minStock,
            sourceMoto.status
          );
          batch.update(sourceRef, {
            category: normalizeCategory(sourceMoto.category),
            stock: newSourceStock,
            status: nextSourceStatus,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }

        if (existingDest) {
          const newDestStock = existingDest.stock + qty;
          const nextDestStatus = computeDerivedStatus(
            newDestStock,
            existingDest.minStock,
            existingDest.status === 'Agotado' ? 'En Stock' : existingDest.status
          );
          batch.update(doc(db, 'motorcycles', existingDest.id), {
            category: normalizeCategory(existingDest.category),
            stock: newDestStock,
            status: nextDestStatus,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          const newDestId = `moto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const newDestStatus = computeDerivedStatus(qty, isChassisTransfer ? 0 : sourceMoto.minStock, 'En Stock');
          batch.set(doc(db, 'motorcycles', newDestId), {
            brand: sourceMoto.brand.slice(0, 60),
            model: sourceMoto.model.slice(0, 80),
            year: Math.floor(sourceMoto.year),
            cc: Math.floor(sourceMoto.cc),
            category: normalizeCategory(sourceMoto.category),
            vin: (isChassisTransfer ? cleanChassis : sourceMoto.vin).slice(0, 40),
            sku: sourceMoto.sku.slice(0, 40),
            color: sourceMoto.color.slice(0, 50),
            location: payload.toWarehouse,
            stock: qty,
            minStock: isChassisTransfer ? 0 : Math.floor(sourceMoto.minStock),
            costPrice: Number(sourceMoto.costPrice) || 0,
            salePrice: Number(sourceMoto.salePrice) || 0,
            status: newDestStatus,
            imageUrl: sourceMoto.imageUrl.slice(0, 250000),
            notes: sourceMoto.notes.slice(0, 500),
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const cleanNote = payload.note.trim();
      const routePart = `${sourceMoto.location} → ${payload.toWarehouse}`;
      const transferNote = (
        isChassisTransfer
          ? `Chasis ${cleanChassis} · ${routePart}${cleanNote ? ` · ${cleanNote}` : ''}`
          : `${routePart}${cleanNote ? ` · ${cleanNote}` : ''}`
      ).slice(0, 300);

      const motorcycleLabel = `${sourceMoto.brand} ${sourceMoto.model} (${sourceMoto.year})`.slice(0, 150);
      const sku = sourceMoto.sku.slice(0, 40);
      const createdByEmail = (user.email || '').slice(0, 120);

      batch.set(doc(db, 'movements', movId), {
        motorcycleId: sourceMoto.id,
        motorcycleLabel,
        sku,
        type: 'Traslado',
        delta: qty,
        previousStock: Math.floor(sourceMoto.stock),
        newStock: Math.floor(newSourceStock),
        note: transferNote,
        createdBy: user.uid,
        createdByEmail,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `motorcycles/${sourceMoto.id}`);
      }

      if (!isFullMoveWithoutExistingDest && newSourceStock <= 0 && selectedMotoId === sourceMoto.id) {
        setSelectedMotoId(null);
      }

      return {
        id: movId,
        motorcycleId: sourceMoto.id,
        motorcycleLabel,
        sku,
        type: 'Traslado',
        delta: qty,
        previousStock: Math.floor(sourceMoto.stock),
        newStock: Math.floor(newSourceStock),
        note: transferNote,
        createdBy: user.uid,
        createdByEmail,
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al trasladar entre bodegas.';
      setActionError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleBatchTransferWarehouse = async (
    items: Array<{ moto: Motorcycle; quantity: number }>,
    toWarehouse: WarehouseName,
    note: string
  ): Promise<InventoryMovement[]> => {
    if (!user || !canEdit) {
      throw new Error('No tienes permisos para trasladar inventario.');
    }
    if (items.length === 0) {
      throw new Error('Selecciona al menos una motocicleta para trasladar.');
    }

    setIsSaving(true);
    setActionError(null);

    try {
      const createdMovements: InventoryMovement[] = [];
      const cleanNote = note.trim();
      const createdByEmail = (user.email || '').slice(0, 120);
      const baseTs = Date.now();
      const CHUNK_SIZE = 150;

      const deletedSourceIds = new Set<string>();

      for (let offset = 0; offset < items.length; offset += CHUNK_SIZE) {
        const chunk = items.slice(offset, offset + CHUNK_SIZE);
        const batch = writeBatch(db);

        chunk.forEach((entry, localIdx) => {
          const sourceMoto = entry.moto;
          const qty = Math.min(sourceMoto.stock, Math.max(1, Math.floor(entry.quantity)));
          if (qty <= 0 || sourceMoto.location === toWarehouse) return;

          const globalIdx = offset + localIdx;
          const sourceRef = doc(db, 'motorcycles', sourceMoto.id);
          let newSourceStock = sourceMoto.stock;

          if (qty === sourceMoto.stock) {
            batch.update(sourceRef, {
              category: normalizeCategory(sourceMoto.category),
              location: toWarehouse,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          } else {
            newSourceStock = Math.max(0, sourceMoto.stock - qty);
            if (newSourceStock <= 0) {
              batch.delete(sourceRef);
              deletedSourceIds.add(sourceMoto.id);
            } else {
              const nextSourceStatus = computeDerivedStatus(
                newSourceStock,
                sourceMoto.minStock,
                sourceMoto.status
              );
              batch.update(sourceRef, {
                category: normalizeCategory(sourceMoto.category),
                stock: newSourceStock,
                status: nextSourceStatus,
                updatedBy: user.uid,
                updatedAt: serverTimestamp(),
              });
            }

            const newDestId = `moto_${baseTs}_${globalIdx}_${Math.random().toString(36).slice(2, 6)}`;
            const newDestStatus = computeDerivedStatus(qty, 0, 'En Stock');
            batch.set(doc(db, 'motorcycles', newDestId), {
              brand: sourceMoto.brand.slice(0, 60),
              model: sourceMoto.model.slice(0, 80),
              year: Math.floor(sourceMoto.year),
              cc: Math.floor(sourceMoto.cc),
              category: normalizeCategory(sourceMoto.category),
              vin: sourceMoto.vin.slice(0, 40),
              sku: sourceMoto.sku.slice(0, 40),
              color: sourceMoto.color.slice(0, 50),
              location: toWarehouse,
              stock: qty,
              minStock: 0,
              costPrice: Number(sourceMoto.costPrice) || 0,
              salePrice: Number(sourceMoto.salePrice) || 0,
              status: newDestStatus,
              imageUrl: sourceMoto.imageUrl.slice(0, 250000),
              notes: sourceMoto.notes.slice(0, 500),
              updatedBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const movId = `mov_${baseTs}_${globalIdx}_${Math.random().toString(36).slice(2, 6)}`;
          const routePart = `${sourceMoto.location} → ${toWarehouse}`;
          const vinPart = sourceMoto.vin ? `Chasis ${sourceMoto.vin} · ` : '';
          const transferNote = `${vinPart}${routePart}${cleanNote ? ` · ${cleanNote}` : ''}`.slice(0, 300);
          const motorcycleLabel = `${sourceMoto.brand} ${sourceMoto.model} (${sourceMoto.year})`.slice(0, 150);
          const sku = (sourceMoto.sku || 'HON-UNIT').slice(0, 40);

          batch.set(doc(db, 'movements', movId), {
            motorcycleId: sourceMoto.id,
            motorcycleLabel,
            sku,
            type: 'Traslado',
            delta: qty,
            previousStock: Math.floor(sourceMoto.stock),
            newStock: Math.floor(newSourceStock),
            note: transferNote,
            createdBy: user.uid,
            createdByEmail,
            createdAt: serverTimestamp(),
          });

          createdMovements.push({
            id: movId,
            motorcycleId: sourceMoto.id,
            motorcycleLabel,
            sku,
            type: 'Traslado',
            delta: qty,
            previousStock: Math.floor(sourceMoto.stock),
            newStock: Math.floor(newSourceStock),
            note: transferNote,
            createdBy: user.uid,
            createdByEmail,
            timestamp: new Date().toISOString(),
          });
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'motorcycles');
        }
      }

      if (selectedMotoId && deletedSourceIds.has(selectedMotoId)) {
        setSelectedMotoId(null);
      }

      return createdMovements;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al ejecutar el traslado múltiple.';
      setActionError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveModal = async (
    formData: MotorcycleFormData,
    units?: MotorcycleUnitInput[]
  ) => {
    if (!user || !canEdit) return;
    setIsSaving(true);
    setActionError(null);

    try {
      const stock = Math.max(0, Math.floor(Number(formData.stock) || 0));
      const minStock = Math.max(0, Math.floor(Number(formData.minStock) || 0));
      const year = Math.max(1950, Math.min(2035, Math.floor(Number(formData.year) || 2026)));
      const cc = Math.max(0, Math.min(10000, Math.floor(Number(formData.cc) || 0)));
      const costPrice = Math.max(0, Number(formData.costPrice) || 0);
      const salePrice = Math.max(0, Number(formData.salePrice) || 0);
      const category = normalizeCategory(formData.category);
      const brand = formData.brand.trim().slice(0, 60);
      const model = formData.model.trim().slice(0, 80);
      const sku =
        formData.sku.trim().slice(0, 40) ||
        `MOT-${brand.slice(0, 3).toUpperCase()}-${String(year).slice(-2)}-${String(Date.now()).slice(-4)}`;

      const status = computeDerivedStatus(stock, minStock, formData.status);

      const catId = buildCatalogModelId(brand, model, year);
      const catRef = doc(db, 'catalogModels', catId);
      const existingCatSnap = await getDoc(catRef);

      const batch = writeBatch(db);

      const catPayload = {
        brand,
        model,
        year,
        cc,
        category,
        sku,
        salePrice,
        imageUrl: formData.imageUrl.slice(0, 250000),
        notes: formData.notes.trim().slice(0, 500),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      };
      if (existingCatSnap.exists()) {
        batch.update(catRef, catPayload);
      } else {
        batch.set(catRef, {
          ...catPayload,
          createdAt: serverTimestamp(),
        });
      }

      if (editingMoto) {
        const motoRef = doc(db, 'motorcycles', editingMoto.id);
        if (stock <= 0) {
          batch.delete(motoRef);
          if (editingMoto.stock > 0) {
            const movRef = doc(db, 'movements', `mov_${Date.now()}`);
            batch.set(movRef, {
              motorcycleId: editingMoto.id,
              motorcycleLabel: `${brand} ${model} (${year})`.slice(0, 150),
              sku,
              type: 'Eliminación',
              delta: -Math.floor(editingMoto.stock),
              previousStock: Math.floor(editingMoto.stock),
              newStock: 0,
              note: 'Eliminación automática al quedar en stock 0 desde ficha técnica',
              createdBy: user.uid,
              createdByEmail: (user.email || '').slice(0, 120),
              createdAt: serverTimestamp(),
            });
          }
        } else {
          batch.update(motoRef, {
            brand,
            model,
            year,
            cc,
            category,
            vin: (formData.vin.trim() || 'PENDIENTE-VIN').slice(0, 40),
            sku,
            color: (formData.color.trim() || 'Negro').slice(0, 50),
            location: (formData.location.trim() || 'Chinandega 1').slice(0, 80),
            stock,
            minStock,
            costPrice,
            salePrice,
            status,
            imageUrl: formData.imageUrl.slice(0, 250000),
            notes: formData.notes.trim().slice(0, 500),
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });

          if (stock !== editingMoto.stock) {
            const movRef = doc(db, 'movements', `mov_${Date.now()}`);
            batch.set(movRef, {
              motorcycleId: editingMoto.id,
              motorcycleLabel: `${brand} ${model} (${year})`.slice(0, 150),
              sku,
              type: 'Ajuste',
              delta: stock - editingMoto.stock,
              previousStock: editingMoto.stock,
              newStock: stock,
              note: 'Actualización manual desde ficha técnica',
              createdBy: user.uid,
              createdByEmail: (user.email || '').slice(0, 120),
              createdAt: serverTimestamp(),
            });
          }
        }
      } else if (units && units.length > 1) {
        const baseTs = Date.now();
        let firstUnitId = '';
        units.forEach((unit, idx) => {
          const newId = `moto_${baseTs}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
          if (idx === 0) firstUnitId = newId;
          const unitStatus = computeDerivedStatus(1, 0, unit.status);
          const unitSku = (unit.sku?.trim() || `${sku}-${idx + 1}`).slice(0, 40);
          batch.set(doc(db, 'motorcycles', newId), {
            brand,
            model,
            year,
            cc,
            category,
            vin: unit.vin.trim().slice(0, 40),
            sku: unitSku,
            color: unit.color.trim().slice(0, 50),
            location: unit.location.slice(0, 80),
            stock: 1,
            minStock: 0,
            costPrice,
            salePrice,
            status: unitStatus,
            imageUrl: formData.imageUrl.slice(0, 250000),
            notes: formData.notes.trim().slice(0, 500),
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        const movRef = doc(db, 'movements', `mov_${baseTs}`);
        batch.set(movRef, {
          motorcycleId: firstUnitId,
          motorcycleLabel: `${brand} ${model} (${year})`.slice(0, 150),
          sku,
          type: 'Creación',
          delta: units.length,
          previousStock: 0,
          newStock: units.length,
          note: `Alta subdividida de ${units.length} unidades con chasis, # motor y color independientes`,
          createdBy: user.uid,
          createdByEmail: (user.email || '').slice(0, 120),
          createdAt: serverTimestamp(),
        });
      } else {
        if (stock <= 0) {
          throw new Error('El stock inicial debe ser de al menos 1 unidad.');
        }
        const newId = `moto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const motoRef = doc(db, 'motorcycles', newId);
        batch.set(motoRef, {
          brand,
          model,
          year,
          cc,
          category,
          vin: (formData.vin.trim() || 'PENDIENTE-VIN').slice(0, 40),
          sku,
          color: (formData.color.trim() || 'Negro').slice(0, 50),
          location: (formData.location.trim() || 'Chinandega 1').slice(0, 80),
          stock,
          minStock,
          costPrice,
          salePrice,
          status,
          imageUrl: formData.imageUrl.slice(0, 250000),
          notes: formData.notes.trim().slice(0, 500),
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const movRef = doc(db, 'movements', `mov_${Date.now()}`);
        batch.set(movRef, {
          motorcycleId: newId,
          motorcycleLabel: `${brand} ${model} (${year})`.slice(0, 150),
          sku,
          type: 'Creación',
          delta: stock,
          previousStock: 0,
          newStock: stock,
          note: `Alta de motocicleta en ${formData.location.trim() || 'Chinandega 1'}`,
          createdBy: user.uid,
          createdByEmail: (user.email || '').slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'motorcycles');
      }

      if (editingMoto && stock <= 0 && selectedMotoId === editingMoto.id) {
        setSelectedMotoId(null);
      }

      setIsModalOpen(false);
      setEditingMoto(null);
      setPrefillCatalogModel(null);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Error al guardar motocicleta.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteMotos = async (motos: Motorcycle[], comment: string) => {
    if (!user || !canEdit || motos.length === 0) return;
    const cleanComment = comment.trim().slice(0, 220);
    if (!cleanComment) {
      throw new Error('Escribe un comentario indicando el motivo de salida.');
    }

    setIsSaving(true);
    setActionError(null);
    try {
      const baseTs = Date.now();
      const createdByEmail = (user.email || '').slice(0, 120);
      const CHUNK_SIZE = 200;

      for (let offset = 0; offset < motos.length; offset += CHUNK_SIZE) {
        const chunk = motos.slice(offset, offset + CHUNK_SIZE);
        const batch = writeBatch(db);

        chunk.forEach((moto, localIdx) => {
          const globalIdx = offset + localIdx;
          batch.delete(doc(db, 'motorcycles', moto.id));
          const movId = `mov_${baseTs}_${globalIdx}_${Math.random().toString(36).slice(2, 6)}`;
          const noteText = `Baja (${moto.location}${moto.vin ? ` · Chasis ${moto.vin}` : ''}): ${cleanComment}`.slice(
            0,
            300
          );
          batch.set(doc(db, 'movements', movId), {
            motorcycleId: moto.id,
            motorcycleLabel: `${moto.brand} ${moto.model} (${moto.year})`.slice(0, 150),
            sku: (moto.sku || 'HON-UNIT').slice(0, 40),
            type: 'Eliminación',
            delta: -Math.floor(moto.stock),
            previousStock: Math.floor(moto.stock),
            newStock: 0,
            note: noteText,
            createdBy: user.uid,
            createdByEmail,
            createdAt: serverTimestamp(),
          });
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `motorcycles/${chunk[0].id}`);
        }
      }

      const deletedSet = new Set(motos.map((m) => m.id));
      if (selectedMotoId && deletedSet.has(selectedMotoId)) {
        setSelectedMotoId(null);
      }
      // Keep DeleteMotorcycleModal open so user can download the deletion PDF voucher with comment
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al eliminar del inventario.';
      setActionError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddMember = async (email: string, displayName: string, nextRole: TeamRole) => {
    if (!user || !canEdit) return;
    setIsSaving(true);
    const cleanEmail = email.trim().toLowerCase().slice(0, 120);
    const docId = emailToDocId(cleanEmail);
    try {
      await setDoc(doc(db, 'teamMembers', docId), {
        email: cleanEmail,
        displayName: displayName.trim().slice(0, 80),
        role: nextRole,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `teamMembers/${docId}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangeMemberRole = async (member: TeamMember, nextRole: TeamRole) => {
    if (!user || !canEdit) return;
    setIsSaving(true);
    try {
      await updateDoc(doc(db, 'teamMembers', member.id), {
        displayName: member.displayName,
        role: nextRole,
        addedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teamMembers/${member.id}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveMember = async (member: TeamMember) => {
    if (!user || !canEdit) return;
    setIsSaving(true);
    try {
      await deleteDoc(doc(db, 'teamMembers', member.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teamMembers/${member.id}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetAllData = async () => {
    if (!user || !canEdit) return;
    setIsSaving(true);
    setActionError(null);
    try {
      await wipeOperationalData();
      setSelectedMotoId(null);
      setCatalogPreviewMoto(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo reiniciar la base de datos.';
      setActionError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const triggerFileDownload = (content: string, mimeType: string, filename: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportBackupCsv = () => {
    const now = new Date();
    const dateSlug = now.toISOString().slice(0, 10);
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const encodeRows = (rows: Array<Array<string | number>>) =>
      rows.map((row) => row.map(escapeCell).join(',')).join('\n');

    const sortedInventory = [...motorcycles].sort((a, b) => {
      const wh = a.location.localeCompare(b.location);
      if (wh !== 0) return wh;
      const mod = a.model.localeCompare(b.model);
      if (mod !== 0) return mod;
      return a.vin.localeCompare(b.vin);
    });

    const sortedSales = [...sales].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const totalStockUnits = sortedInventory.reduce((sum, m) => sum + m.stock, 0);
    const totalInventoryValue = sortedInventory.reduce((sum, m) => sum + m.salePrice * m.stock, 0);
    const totalSoldUnits = sortedSales.reduce((sum, s) => sum + s.quantity, 0);
    const totalSoldValue = sortedSales.reduce((sum, s) => sum + s.totalAmount, 0);

    const lines: Array<Array<string | number>> = [
      ['RESPALDO COMPLETO - CONTROL HONDA OCCIDENTE'],
      ['Fecha de respaldo', formatDateTime(now.toISOString())],
      ['Generado por', user?.email || 'Usuario autorizado'],
      ['Unidades en inventario', totalStockUnits],
      ['Registros en inventario', sortedInventory.length],
      ['Modelos en catálogo fijo', catalogModels.length],
    ];

    if (canEdit) {
      lines.push(['Valor total inventario (USD)', totalInventoryValue]);
      lines.push(['Total ventas registradas', sortedSales.length]);
      lines.push(['Total unidades vendidas', totalSoldUnits]);
      lines.push(['Monto total vendido histórico (USD)', totalSoldValue]);
    }

    lines.push([]);
    lines.push(['=== INVENTARIO COMPLETO DE MOTOCICLETAS ===']);
    lines.push(
      canEdit
        ? [
            '#',
            '# Motor',
            'Marca',
            'Modelo',
            'Año',
            'Cilindraje (cc)',
            'Categoría',
            '# Chasis (VIN)',
            'Color',
            'Bodega',
            'Stock',
            'Stock Mínimo',
            'Precio Venta (USD)',
            'Valor Total (USD)',
            'Estado',
            'Notas',
            'Última Actualización',
          ]
        : [
            '#',
            '# Motor',
            'Marca',
            'Modelo',
            'Año',
            'Cilindraje (cc)',
            'Categoría',
            '# Chasis (VIN)',
            'Color',
            'Bodega',
            'Stock',
            'Estado',
            'Última Actualización',
          ]
    );

    if (sortedInventory.length === 0) {
      lines.push(['Sin motocicletas registradas en inventario actual']);
    } else {
      sortedInventory.forEach((m, idx) => {
        lines.push(
          canEdit
            ? [
                idx + 1,
                m.sku,
                m.brand,
                m.model,
                m.year,
                m.cc,
                m.category,
                m.vin,
                m.color,
                m.location,
                m.stock,
                m.minStock,
                m.salePrice,
                m.salePrice * m.stock,
                m.status,
                m.notes,
                formatDateTime(m.updatedAt),
              ]
            : [
                idx + 1,
                m.sku,
                m.brand,
                m.model,
                m.year,
                m.cc,
                m.category,
                m.vin,
                m.color,
                m.location,
                m.stock,
                m.status,
                formatDateTime(m.updatedAt),
              ]
        );
      });
      lines.push(
        canEdit
          ? [
              'TOTAL INVENTARIO',
              '',
              '',
              `${sortedInventory.length} registros`,
              '',
              '',
              '',
              '',
              '',
              '',
              totalStockUnits,
              '',
              '',
              totalInventoryValue,
              '',
              '',
              '',
            ]
          : ['TOTAL INVENTARIO', '', '', `${sortedInventory.length} registros`, '', '', '', '', '', '', totalStockUnits, '', '']
      );
    }

    if (canEdit) {
      lines.push([]);
      lines.push(['=== HISTORIAL COMPLETO DE VENTAS (CON FECHAS) ===']);
      lines.push([
        '#',
        'ID Venta',
        'Fecha y Hora de Venta',
        'Fecha (AAAA-MM-DD)',
        'Mes de Venta',
        'Vendedor',
        'Motocicleta',
        '# Motor',
        '# Chasis (VIN)',
        'Color',
        'Bodega',
        'Cantidad',
        'Precio Unitario (USD)',
        'Total Venta (USD)',
        'Cliente / Nota',
        'Registrado Por',
      ]);

      if (sortedSales.length === 0) {
        lines.push(['Sin ventas registradas']);
      } else {
        sortedSales.forEach((s, idx) => {
          lines.push([
            idx + 1,
            s.id,
            formatDateTime(s.timestamp),
            s.timestamp.slice(0, 10),
            s.saleMonth,
            s.salesAgent,
            s.motorcycleLabel,
            s.sku,
            s.vin,
            s.color,
            s.warehouse,
            s.quantity,
            s.unitPrice,
            s.totalAmount,
            s.note,
            s.createdByEmail || '',
          ]);
        });
        lines.push([
          'TOTAL VENTAS',
          '',
          '',
          '',
          '',
          `${sortedSales.length} operaciones`,
          '',
          '',
          '',
          '',
          '',
          totalSoldUnits,
          '',
          totalSoldValue,
          '',
          '',
        ]);
      }
    }

    lines.push([]);
    lines.push(['=== CATÁLOGO FIJO DE MODELOS ===']);
    lines.push(
      canEdit
        ? ['#', '# Motor Base', 'Marca', 'Modelo', 'Año', 'Cilindraje (cc)', 'Categoría', 'Precio Venta (USD)', 'Notas']
        : ['#', '# Motor Base', 'Marca', 'Modelo', 'Año', 'Cilindraje (cc)', 'Categoría', 'Notas']
    );

    if (catalogModels.length === 0) {
      lines.push(['Sin modelos en el catálogo']);
    } else {
      catalogModels.forEach((cm, idx) => {
        lines.push(
          canEdit
            ? [idx + 1, cm.sku, cm.brand, cm.model, cm.year, cm.cc, cm.category, cm.salePrice, cm.notes]
            : [idx + 1, cm.sku, cm.brand, cm.model, cm.year, cm.cc, cm.category, cm.notes]
        );
      });
    }

    const csvContent = '\uFEFF' + encodeRows(lines);
    triggerFileDownload(
      csvContent,
      'text/csv;charset=utf-8;',
      `respaldo-honda-occidente-${dateSlug}.csv`
    );
  };

  const handleExportBackupJson = () => {
    const now = new Date();
    const dateSlug = now.toISOString().slice(0, 10);
    const payload = {
      app: 'Control Honda Occidente',
      exportedAt: now.toISOString(),
      exportedAtLocal: formatDateTime(now.toISOString()),
      exportedBy: user?.email || '',
      summary: {
        inventoryRecords: motorcycles.length,
        inventoryUnits: motorcycles.reduce((sum, m) => sum + m.stock, 0),
        catalogModels: catalogModels.length,
        ...(canEdit
          ? {
              salesCount: sales.length,
              salesUnits: sales.reduce((sum, s) => sum + s.quantity, 0),
              salesTotalUsd: sales.reduce((sum, s) => sum + s.totalAmount, 0),
            }
          : {}),
      },
      inventory: motorcycles.map((m) =>
        canEdit
          ? m
          : {
              id: m.id,
              brand: m.brand,
              model: m.model,
              year: m.year,
              cc: m.cc,
              category: m.category,
              vin: m.vin,
              sku: m.sku,
              color: m.color,
              location: m.location,
              stock: m.stock,
              status: m.status,
              updatedAt: m.updatedAt,
            }
      ),
      sales: canEdit
        ? sales.map((s) => ({
            ...s,
            saleDateLocal: formatDateTime(s.timestamp),
            saleDate: s.timestamp.slice(0, 10),
          }))
        : [],
      catalogModels: catalogModels.map((cm) =>
        canEdit
          ? cm
          : {
              id: cm.id,
              brand: cm.brand,
              model: cm.model,
              year: cm.year,
              cc: cm.cc,
              category: cm.category,
              sku: cm.sku,
              notes: cm.notes,
            }
      ),
    };

    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;',
      `respaldo-honda-occidente-${dateSlug}.json`
    );
  };

  // Gate 1: Auth loading
  if (!authReady || (user && !roleChecked)) {
    return (
      <AuthGate
        mode="loading"
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  // Gate 2: Login required
  if (!user) {
    return (
      <AuthGate
        mode="login"
        authError={authError}
        isSigningIn={isSigningIn}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  // Gate 3: Signed in, but email is not in the 5-person authorized roster
  if (!role) {
    return (
      <AuthGate
        mode="unauthorized"
        userEmail={user.email}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  return (
    <div id="top" className="relative min-h-screen flex flex-col bg-[#F6F7F8] text-[#121417] print:bg-white print:min-h-0">
      <div className="print:hidden">
        <HondaBackgroundMark />
      </div>

      <div className="relative z-10 flex flex-col min-h-screen print:min-h-0">
        <Header
          activeView={effectiveView}
          canEdit={canEdit}
          teamCount={teamMembers.length}
          onSelectView={setActiveView}
          onExportBackupCsv={handleExportBackupCsv}
          onExportBackupJson={handleExportBackupJson}
          onOpenTeam={() => setIsTeamModalOpen(true)}
          onOpenCreate={() => {
            setEditingMoto(null);
            setPrefillCatalogModel(null);
            setIsModalOpen(true);
          }}
          onSignOut={() => void handleSignOut()}
        />

        {/* Mobile Navigation Tabs */}
        <div className="md:hidden bg-white border-b border-black/8 px-4 py-2 flex items-center gap-2 print:hidden">
          <div
            role="tablist"
            aria-label="Vistas móviles"
            className="flex items-center gap-1 p-1 bg-[#F6F7F8] rounded-lg border border-black/8 flex-1"
          >
            {(canEdit
              ? ([
                  { id: 'inventory', label: 'Inventario' },
                  { id: 'catalog', label: 'Catálogo' },
                  { id: 'movements', label: 'Movimientos' },
                  { id: 'sales', label: 'Ventas' },
                ] as const)
              : ([
                  { id: 'inventory', label: 'Inventario' },
                  { id: 'catalog', label: 'Catálogo' },
                ] as const)
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={effectiveView === tab.id}
                onClick={() => setActiveView(tab.id)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveView === tab.id ? 'bg-white text-[#121417] shadow-xs' : 'text-[#5A6169]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => setIsTeamModalOpen(true)}
              className="px-2.5 py-1.5 text-xs font-medium bg-[#F6F7F8] border border-black/10 rounded-lg text-[#121417] whitespace-nowrap cursor-pointer"
            >
              Equipo ({teamMembers.length}/{MAX_TEAM_MEMBERS})
            </button>
          )}
        </div>

        <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6 print:max-w-none print:px-0 print:py-0 print:space-y-0">
          {/* Dealership Banner + KPI Strip + Category Pie Chart */}
          <section aria-label="Resumen de inventario" className="space-y-4 print:hidden">
            <div className="relative overflow-hidden rounded-xl bg-[#121417] text-white border border-black/15 px-5 py-5 sm:px-6 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="relative z-10 flex items-center gap-4 min-w-0">
                <div className="w-16 h-12 rounded-lg bg-[#CC0000] flex items-center justify-center shrink-0">
                  <HondaWingSvg className="w-11 h-8 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold tracking-[0.22em] text-[#FF4D4D] uppercase">
                    Control Honda Occidente
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5">
                    {effectiveView === 'inventory' && 'Inventario de Motocicletas'}
                    {effectiveView === 'catalog' && 'Catálogo Visual de Unidades'}
                    {effectiveView === 'movements' && 'Bitácora de Movimientos'}
                    {effectiveView === 'sales' && 'Ventas y Rendimiento por Vendedor'}
                  </h1>
                  <div className="text-xs text-white/75 mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-mono truncate">{user.email}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-medium text-white">
                      {canEdit ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                          <span>Administrador (edición habilitada)</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-white/75" aria-hidden="true" />
                          <span>Invitado (solo inventario y ubicación)</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div
                aria-hidden="true"
                className="hidden md:flex items-center gap-3.5 opacity-25 select-none pointer-events-none shrink-0 pr-2"
              >
                <HondaWingSvg className="w-28 h-20 text-white" />
                <div className="text-right leading-none">
                  <div className="font-display text-2xl font-extrabold tracking-[0.18em]">
                    CONTROL HONDA
                  </div>
                  <div className="font-display text-[11px] font-semibold tracking-[0.34em] mt-1">
                    OCCIDENTE
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white/95 border border-black/10 rounded-xl p-4 flex flex-col justify-between">
                  <div className="text-xs font-medium text-[#5A6169]">Unidades en Inventario</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-[#121417] mt-1">
                    {kpis.totalUnits}
                  </div>
                  <div className="text-xs text-[#5A6169] mt-1 font-mono tabular-nums">
                    {kpis.modelsCount} modelos registrados
                  </div>
                </div>

                <div className="bg-white/95 border border-black/10 rounded-xl p-4 flex flex-col justify-between">
                  <div className="text-xs font-medium text-[#5A6169]">Modelos Disponibles</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-[#121417] mt-1">
                    {kpis.availableModelsCount}
                  </div>
                  <div className="text-xs text-[#5A6169] mt-1">
                    Distribuidos en {WAREHOUSES.length} bodegas
                  </div>
                </div>

                <div className="bg-white/95 border border-black/10 rounded-xl p-4 flex flex-col justify-between">
                  <div className="text-xs font-medium text-[#5A6169]">Alertas de Stock</div>
                  <div
                    className={`font-mono tabular-nums text-2xl font-bold mt-1 ${
                      kpis.lowOrEmptyCount > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                    }`}
                  >
                    {kpis.lowOrEmptyCount}
                  </div>
                  <div className="text-xs text-[#5A6169] mt-1">
                    {kpis.lowOrEmptyCount > 0
                      ? 'Modelos con stock bajo (≤ 1 ud.)'
                      : 'Todos los modelos abastecidos'}
                  </div>
                </div>

                <div className="bg-white/95 border border-black/10 rounded-xl p-4 flex flex-col justify-between">
                  <div className="text-xs font-medium text-[#5A6169]">En Taller o Reservadas</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-[#1D4ED8] mt-1">
                    {kpis.workshopOrReservedUnits}
                  </div>
                  <div className="text-xs text-[#5A6169] mt-1">
                    Unidades en revisión PDI o apartadas
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <CategoryDistributionChart motorcycles={motorcycles} />
              </div>
            </div>
          </section>

          {/* Action Error Banner */}
          {actionError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 text-sm text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="Cerrar error"
                className="text-red-700 hover:text-red-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Warehouses Strip (Chinandega 1, Chinandega 2, Somotillo) */}
          {effectiveView !== 'movements' && effectiveView !== 'sales' && (
            <section aria-label="Resumen por bodega" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {warehouseStats.map((wh) => {
                const isActive = warehouseFilter === wh.name;
                return (
                  <div
                    key={wh.name}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      setWarehouseFilter((prev) => (prev === wh.name ? 'Todas' : wh.name))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setWarehouseFilter((prev) => (prev === wh.name ? 'Todas' : wh.name));
                      }
                    }}
                    className={`text-left bg-white/95 rounded-xl p-4 border transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#CC0000] ring-1 ring-[#CC0000]/20'
                        : 'border-black/10 hover:border-black/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#121417]">
                        <Warehouse className="w-4 h-4 text-[#CC0000]" aria-hidden="true" />
                        <span>Bodega {wh.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-[#5A6169]">
                          {isActive ? 'Filtrando' : 'Ver stock'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadWarehouseInventoryPdf(wh.name, motorcycles, canEdit);
                          }}
                          title={`Descargar inventario de Bodega ${wh.name} en PDF`}
                          aria-label={`Descargar inventario PDF de Bodega ${wh.name}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-black/12 bg-[#F6F7F8] hover:bg-black/8 text-[11px] font-semibold text-[#121417] cursor-pointer"
                        >
                          <Download className="w-3 h-3 text-[#CC0000]" aria-hidden="true" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <div className="font-mono tabular-nums text-xl font-bold text-[#121417]">
                        {wh.units} <span className="text-xs font-sans font-normal text-[#5A6169]">unidades</span>
                      </div>
                      <div className="text-xs text-[#5A6169] font-mono tabular-nums">
                        {wh.modelsWithStock} modelos
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Search & Filter Toolbar */}
          {effectiveView !== 'movements' && effectiveView !== 'sales' && (
            <section
              aria-label="Filtros de inventario"
              className="bg-white/95 border border-black/10 rounded-xl p-3.5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3"
            >
              <div className="relative flex-1 max-w-md">
                <Search
                  className="w-4 h-4 text-[#5A6169] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por marca, modelo, color, # chasis, # motor o bodega..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#F6F7F8] border border-black/10 rounded-lg focus:outline-none focus:bg-white focus:border-[#CC0000]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrar por bodega"
                  value={warehouseFilter}
                  onChange={(e) => setWarehouseFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-medium bg-[#F6F7F8] border border-black/10 rounded-lg text-[#121417] focus:outline-none focus:border-[#CC0000]"
                >
                  <option value="Todas">Todas las bodegas</option>
                  {WAREHOUSES.map((wh) => (
                    <option key={wh} value={wh}>
                      {wh}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por categoría"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-medium bg-[#F6F7F8] border border-black/10 rounded-lg text-[#121417] focus:outline-none focus:border-[#CC0000]"
                >
                  <option value="Todas">Todas las categorías</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por estado"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-medium bg-[#F6F7F8] border border-black/10 rounded-lg text-[#121417] focus:outline-none focus:border-[#CC0000]"
                >
                  <option value="Todos">Todos los estados</option>
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    downloadWarehouseInventoryPdf(warehouseFilter, motorcycles, canEdit)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-black/15 hover:bg-[#F6F7F8] rounded-lg text-[#121417] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#CC0000] shrink-0" aria-hidden="true" />
                  <span>
                    {warehouseFilter === 'Todas'
                      ? 'Descargar PDF General'
                      : `PDF ${warehouseFilter}`}
                  </span>
                </button>

                {(searchQuery ||
                  warehouseFilter !== 'Todas' ||
                  categoryFilter !== 'Todas' ||
                  statusFilter !== 'Todos') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setWarehouseFilter('Todas');
                      setCategoryFilter('Todas');
                      setStatusFilter('Todos');
                    }}
                    className="px-3 py-2 text-xs font-medium text-[#5A6169] hover:text-[#121417] cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Loading Skeleton or Active View */}
          {isLoading ? (
            <div className="bg-white border border-black/10 rounded-xl p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 bg-black/5 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {effectiveView === 'inventory' && (
                <InventoryTable
                  motorcycles={filteredMotorcycles}
                  canEdit={canEdit}
                  selectedId={selectedMotoId}
                  adjustingId={adjustingId}
                  onSelect={(moto) => {
                    setCatalogPreviewMoto(null);
                    setSelectedMotoId(moto.id);
                  }}
                  onEdit={(moto) => {
                    setPrefillCatalogModel(null);
                    setEditingMoto(moto);
                    setIsModalOpen(true);
                  }}
                  onRequestDelete={(motos) => setDeletingMotos(motos)}
                  onSubdivide={(moto) => void handleSubdivideMoto(moto)}
                  onOpenCreate={() => {
                    setEditingMoto(null);
                    setPrefillCatalogModel(null);
                    setIsModalOpen(true);
                  }}
                />
              )}

              {effectiveView === 'catalog' && (
                <CatalogGrid
                  catalogModels={catalogModels}
                  motorcycles={motorcycles}
                  searchQuery={searchQuery}
                  categoryFilter={categoryFilter}
                  warehouseFilter={warehouseFilter}
                  canEdit={canEdit}
                  onSelect={(moto) => {
                    if (moto.id) {
                      setCatalogPreviewMoto(null);
                      setSelectedMotoId(moto.id);
                    } else {
                      setSelectedMotoId(null);
                      setCatalogPreviewMoto(moto);
                    }
                  }}
                  onOpenCreate={() => {
                    setEditingMoto(null);
                    setPrefillCatalogModel(null);
                    setIsModalOpen(true);
                  }}
                />
              )}

              {canEdit && effectiveView === 'movements' && (
                <MovementsWorkspace
                  motorcycles={motorcycles}
                  movements={movements}
                  canEdit={canEdit}
                  isSaving={isSaving}
                  onTransferWarehouse={handleTransferWarehouse}
                  onBatchTransferWarehouse={handleBatchTransferWarehouse}
                />
              )}

              {canEdit && effectiveView === 'sales' && (
                <SalesWorkspace
                  motorcycles={motorcycles}
                  sales={sales}
                  teamMembers={teamMembers}
                  canEdit={canEdit}
                  isSaving={isSaving}
                  onSellMotorcycle={handleSellMotorcycle}
                  onCancelSale={handleCancelSale}
                />
              )}
            </>
          )}
        </main>

        <DetailDrawer
          motorcycle={activeDrawerMoto}
          siblingUnits={siblingUnits}
          canEdit={canEdit}
          isSaving={isSaving}
          onClose={() => {
            setSelectedMotoId(null);
            setCatalogPreviewMoto(null);
          }}
          onSelectUnit={(unit) => {
            setCatalogPreviewMoto(null);
            setSelectedMotoId(unit.id);
          }}
          onEdit={(moto) => {
            setPrefillCatalogModel(null);
            setEditingMoto(moto);
            setIsModalOpen(true);
          }}
          onDelete={(moto) => setDeletingMotos([moto])}
          onAddCatalogUnit={(moto) => {
            setCatalogPreviewMoto(null);
            setSelectedMotoId(null);
            setEditingMoto(null);
            setPrefillCatalogModel({
              id: buildCatalogModelId(moto.brand, moto.model, moto.year),
              brand: moto.brand,
              model: moto.model,
              year: moto.year,
              cc: moto.cc,
              category: normalizeCategory(moto.category),
              sku: moto.sku,
              salePrice: moto.salePrice,
              imageUrl: moto.imageUrl,
              notes: moto.notes,
              updatedAt: moto.updatedAt,
            });
            setIsModalOpen(true);
          }}
          onSubdivide={handleSubdivideMoto}
          onAdjustStock={handleDrawerAdjust}
          onTransferWarehouse={handleTransferWarehouse}
        />

        {canEdit && (
          <>
            <MotorcycleFormModal
              isOpen={isModalOpen}
              editingMoto={editingMoto}
              prefillModel={prefillCatalogModel}
              isSaving={isSaving}
              onClose={() => {
                setIsModalOpen(false);
                setEditingMoto(null);
                setPrefillCatalogModel(null);
              }}
              onSubmit={handleSaveModal}
            />

            <DeleteMotorcycleModal
              motorcycles={deletingMotos}
              deletedByEmail={user.email ?? undefined}
              isSaving={isSaving}
              onClose={() => setDeletingMotos(null)}
              onConfirmDelete={handleDeleteMotos}
            />

            <TeamAccessModal
              isOpen={isTeamModalOpen}
              members={teamMembers}
              isSaving={isSaving}
              onClose={() => setIsTeamModalOpen(false)}
              onAddMember={handleAddMember}
              onChangeRole={handleChangeMemberRole}
              onRemoveMember={handleRemoveMember}
              onResetAllData={handleResetAllData}
            />
          </>
        )}
      </div>
    </div>
  );
}
