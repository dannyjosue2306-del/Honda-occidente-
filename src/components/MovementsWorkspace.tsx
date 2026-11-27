import React, { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  CheckSquare,
  Download,
  Hash,
  History,
  Layers,
  Printer,
  Search,
  Warehouse,
} from 'lucide-react';
import type { InventoryMovement, Motorcycle, WarehouseName } from '../types';
import { WAREHOUSES, formatDateTime, getColorSwatchHex } from '../utils/formatters';
import {
  downloadBatchTransferVoucherPdf,
  downloadTransferVoucherPdf,
  downloadWarehouseInventoryPdf,
} from '../utils/pdfDocuments';
import { MovementsTable } from './MovementsTable';

interface MovementsWorkspaceProps {
  motorcycles: Motorcycle[];
  movements: InventoryMovement[];
  canEdit: boolean;
  isSaving: boolean;
  onTransferWarehouse: (
    moto: Motorcycle,
    payload: { toWarehouse: WarehouseName; quantity: number; chassisNumber?: string; note: string }
  ) => Promise<InventoryMovement | void>;
  onBatchTransferWarehouse: (
    items: Array<{ moto: Motorcycle; quantity: number }>,
    toWarehouse: WarehouseName,
    note: string
  ) => Promise<InventoryMovement[]>;
}

type MovementsSubTab = 'transfer' | 'history';
type TransferMode = 'chassis' | 'batch' | 'quantity';

export const MovementsWorkspace: React.FC<MovementsWorkspaceProps> = ({
  motorcycles,
  movements,
  canEdit,
  isSaving,
  onTransferWarehouse,
  onBatchTransferWarehouse,
}) => {
  const [subTab, setSubTab] = useState<MovementsSubTab>(canEdit ? 'transfer' : 'history');
  const [transferMode, setTransferMode] = useState<TransferMode>('chassis');
  const [typeFilter, setTypeFilter] = useState<string>('Todos');
  const [printScope, setPrintScope] = useState<'transfers' | 'filtered'>('transfers');

  const [chassisSearch, setChassisSearch] = useState<string>('');
  const [fromWarehouse, setFromWarehouse] = useState<WarehouseName>('Chinandega 1');
  const [selectedMotoId, setSelectedMotoId] = useState<string>('');
  const [toWarehouse, setToWarehouse] = useState<WarehouseName>('Chinandega 2');
  const [chassisNumber, setChassisNumber] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('1');
  const [note, setNote] = useState<string>('');
  const [batchSearch, setBatchSearch] = useState<string>('');
  const [batchSelection, setBatchSelection] = useState<Record<string, number>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastTransferMov, setLastTransferMov] = useState<InventoryMovement | null>(null);
  const [lastBatchMovs, setLastBatchMovs] = useState<InventoryMovement[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const warehouseSummaries = useMemo(() => {
    return WAREHOUSES.map((wh) => {
      const items = motorcycles.filter((m) => m.location === wh);
      const units = items.reduce((sum, m) => sum + m.stock, 0);
      return {
        name: wh,
        modelsCount: items.length,
        availableModels: items.filter((m) => m.stock > 0).length,
        units,
      };
    });
  }, [motorcycles]);

  const originMotorcycles = useMemo(
    () => motorcycles.filter((m) => m.location === fromWarehouse && m.stock > 0),
    [motorcycles, fromWarehouse]
  );

  const chassisMatches = useMemo(() => {
    const q = chassisSearch.trim().toLowerCase();
    if (!q) return [];
    return motorcycles
      .filter(
        (m) =>
          m.stock > 0 &&
          (m.vin.toLowerCase().includes(q) ||
            m.model.toLowerCase().includes(q) ||
            m.sku.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [motorcycles, chassisSearch]);

  // Ensure selectedMotoId always tracks a valid unit in the selected origin warehouse
  useEffect(() => {
    if (originMotorcycles.length === 0) {
      setSelectedMotoId('');
      return;
    }
    const stillValid = originMotorcycles.some((m) => m.id === selectedMotoId);
    if (!stillValid) {
      const first = originMotorcycles[0];
      setSelectedMotoId(first.id);
      setQuantity('1');
      setChassisNumber(first.stock === 1 ? first.vin : '');
    }
  }, [originMotorcycles, selectedMotoId]);

  // Keep destination different from origin
  useEffect(() => {
    if (toWarehouse === fromWarehouse) {
      const next = WAREHOUSES.find((w) => w !== fromWarehouse) ?? 'Chinandega 2';
      setToWarehouse(next);
    }
  }, [fromWarehouse, toWarehouse]);

  const selectedMoto = useMemo(
    () => originMotorcycles.find((m) => m.id === selectedMotoId) ?? null,
    [originMotorcycles, selectedMotoId]
  );

  // Sync default chassis number when selected unit changes
  useEffect(() => {
    if (!selectedMoto) {
      setChassisNumber('');
      return;
    }
    setChassisNumber(selectedMoto.stock === 1 ? selectedMoto.vin : '');
  }, [selectedMoto]);

  const filteredMovements = useMemo(() => {
    if (typeFilter === 'Todos') return movements;
    return movements.filter((m) => m.type === typeFilter);
  }, [movements, typeFilter]);

  const transferMovements = useMemo(
    () => movements.filter((m) => m.type === 'Traslado'),
    [movements]
  );

  const printableMovements = useMemo(
    () => (printScope === 'transfers' ? transferMovements : filteredMovements),
    [printScope, transferMovements, filteredMovements]
  );

  const handlePrint = (scope: 'transfers' | 'filtered') => {
    flushSync(() => {
      setPrintScope(scope);
    });
    window.print();
  };

  const destinationOptions = WAREHOUSES.filter((w) => w !== fromWarehouse);

  // Reset batch selection when origin warehouse changes
  useEffect(() => {
    setBatchSelection({});
  }, [fromWarehouse]);

  const filteredOriginBatchUnits = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return originMotorcycles
      .filter((m) => {
        if (!q) return true;
        return (
          m.brand.toLowerCase().includes(q) ||
          m.model.toLowerCase().includes(q) ||
          m.vin.toLowerCase().includes(q) ||
          m.color.toLowerCase().includes(q) ||
          m.sku.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const modelCmp = a.model.localeCompare(b.model);
        if (modelCmp !== 0) return modelCmp;
        return a.vin.localeCompare(b.vin);
      });
  }, [originMotorcycles, batchSearch]);

  const selectedBatchItems = useMemo(() => {
    const items: Array<{ moto: Motorcycle; quantity: number }> = [];
    for (const m of originMotorcycles) {
      const qty = batchSelection[m.id];
      if (qty && qty > 0) {
        items.push({ moto: m, quantity: Math.min(m.stock, Math.max(1, Math.floor(qty))) });
      }
    }
    return items;
  }, [originMotorcycles, batchSelection]);

  const totalBatchUnitsSelected = useMemo(
    () => selectedBatchItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedBatchItems]
  );

  const toggleBatchUnit = (moto: Motorcycle) => {
    setBatchSelection((prev) => {
      const next = { ...prev };
      if (next[moto.id]) {
        delete next[moto.id];
      } else {
        next[moto.id] = 1;
      }
      return next;
    });
  };

  const setBatchUnitQty = (moto: Motorcycle, qtyValue: number) => {
    const safe = Math.max(1, Math.min(moto.stock, Math.floor(qtyValue) || 1));
    setBatchSelection((prev) => ({ ...prev, [moto.id]: safe }));
  };

  const selectAllVisibleBatch = () => {
    setBatchSelection((prev) => {
      const next = { ...prev };
      for (const m of filteredOriginBatchUnits) {
        if (!next[m.id]) next[m.id] = 1;
      }
      return next;
    });
  };

  const handleSelectChassisMatch = (moto: Motorcycle) => {
    setSuccessMsg(null);
    setLastTransferMov(null);
    setLastBatchMovs([]);
    setFormError(null);
    if (WAREHOUSES.includes(moto.location as WarehouseName)) {
      setFromWarehouse(moto.location as WarehouseName);
    }
    setSelectedMotoId(moto.id);
    setChassisNumber(moto.vin);
    setChassisSearch('');
  };

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setLastTransferMov(null);
    setLastBatchMovs([]);
    setFormError(null);

    if (!canEdit) return;
    if (toWarehouse === fromWarehouse) {
      setFormError('Selecciona una bodega de destino distinta a la de origen.');
      return;
    }

    if (transferMode === 'batch') {
      if (selectedBatchItems.length === 0) {
        setFormError('Marca al menos una motocicleta de la lista para trasladar.');
        return;
      }

      try {
        const createdMovs = await onBatchTransferWarehouse(
          selectedBatchItems,
          toWarehouse,
          note.trim()
        );
        setLastBatchMovs(createdMovs);
        setSuccessMsg(
          `Traslado múltiple completado: ${totalBatchUnitsSelected} ${
            totalBatchUnitsSelected === 1 ? 'unidad' : 'unidades'
          } (${selectedBatchItems.length} ${
            selectedBatchItems.length === 1 ? 'registro' : 'registros'
          }) movidas de ${fromWarehouse} a ${toWarehouse}.`
        );
        setBatchSelection({});
        setNote('');
      } catch (err: unknown) {
        setFormError(
          err instanceof Error ? err.message : 'No se pudo completar el traslado múltiple.'
        );
      }
      return;
    }

    if (!selectedMoto) return;

    if (transferMode === 'chassis') {
      const cleanChassis = chassisNumber.trim().toUpperCase();
      if (!cleanChassis || cleanChassis.length < 4) {
        setFormError('Ingresa el número de chasis / VIN específico de la motocicleta a trasladar.');
        return;
      }
      if (selectedMoto.stock <= 0) {
        setFormError(`No hay stock disponible de este modelo en ${fromWarehouse}.`);
        return;
      }

      try {
        const createdMov = await onTransferWarehouse(selectedMoto, {
          toWarehouse,
          quantity: 1,
          chassisNumber: cleanChassis,
          note: note.trim(),
        });
        if (createdMov) {
          setLastTransferMov(createdMov);
        }
        setSuccessMsg(
          `Traslado por chasis completado: ${selectedMoto.brand} ${selectedMoto.model} (Chasis ${cleanChassis}) movida de ${fromWarehouse} a ${toWarehouse}.`
        );
        setNote('');
        setChassisNumber('');
      } catch (err: unknown) {
        setFormError(
          err instanceof Error ? err.message : 'No se pudo completar el traslado por chasis.'
        );
      }
      return;
    }

    const parsedQty = Math.floor(Number(quantity) || 0);
    if (parsedQty <= 0) {
      setFormError('Ingresa una cantidad mayor a 0.');
      return;
    }
    if (parsedQty > selectedMoto.stock) {
      setFormError(`Solo hay ${selectedMoto.stock} unidades disponibles en ${fromWarehouse}.`);
      return;
    }

    try {
      const createdMov = await onTransferWarehouse(selectedMoto, {
        toWarehouse,
        quantity: parsedQty,
        note: note.trim(),
      });
      if (createdMov) {
        setLastTransferMov(createdMov);
      }
      setSuccessMsg(
        `Traslado completado: ${parsedQty} ${parsedQty === 1 ? 'unidad' : 'unidades'} de ${selectedMoto.brand} ${selectedMoto.model} movidas de ${fromWarehouse} a ${toWarehouse}.`
      );
      setQuantity('1');
      setNote('');
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo completar el traslado entre bodegas.'
      );
    }
  };

  return (
    <>
      <div className="space-y-5 print:hidden">
        {/* Sub-tabs inside Movements area */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-black/10 rounded-xl p-2">
          <div role="tablist" aria-label="Opciones de movimientos" className="flex items-center gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'transfer'}
              onClick={() => setSubTab('transfer')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'transfer'
                  ? 'bg-[#CC0000] text-white'
                  : 'text-[#5A6169] hover:text-[#121417] hover:bg-[#F6F7F8]'
              }`}
            >
              <ArrowRightLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Mover entre Bodegas</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'history'}
              onClick={() => setSubTab('history')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'history'
                  ? 'bg-[#121417] text-white'
                  : 'text-[#5A6169] hover:text-[#121417] hover:bg-[#F6F7F8]'
              }`}
            >
              <History className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Bitácora ({movements.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 px-2">
            {subTab === 'history' && (
              <>
                <label htmlFor="mov-filter-type" className="text-xs text-[#5A6169] whitespace-nowrap">
                  Filtrar tipo:
                </label>
                <select
                  id="mov-filter-type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium bg-[#F6F7F8] border border-black/10 rounded-lg text-[#121417] focus:outline-none focus:border-[#CC0000]"
                >
                  <option value="Todos">Todos los movimientos</option>
                  <option value="Traslado">Traslado entre bodegas</option>
                  <option value="Ingreso">Ingreso</option>
                  <option value="Venta">Venta</option>
                  <option value="Reserva">Reserva</option>
                  <option value="Taller">Taller</option>
                  <option value="Ajuste">Ajuste</option>
                  <option value="Creación">Creación</option>
                  <option value="Eliminación">Eliminación</option>
                </select>
              </>
            )}

            <button
              type="button"
              onClick={() => handlePrint(subTab === 'transfer' ? 'transfers' : 'filtered')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-lg border border-black/15 bg-white hover:bg-[#F6F7F8] text-xs font-semibold text-[#121417] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#CC0000] shrink-0" aria-hidden="true" />
              <span>
                {subTab === 'transfer' ? 'Imprimir Traslados' : 'Imprimir Movimientos'}
              </span>
            </button>
          </div>
        </div>

      {subTab === 'transfer' ? (
        <div className="space-y-5">
          {/* Warehouse Live Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {warehouseSummaries.map((wh) => {
              const isOrigin = fromWarehouse === wh.name;
              return (
                <div
                  key={wh.name}
                  onClick={() => {
                    if (canEdit) setFromWarehouse(wh.name);
                  }}
                  role={canEdit ? 'button' : undefined}
                  tabIndex={canEdit ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (canEdit && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setFromWarehouse(wh.name);
                    }
                  }}
                  className={`text-left bg-white rounded-xl p-4 border transition-colors ${
                    canEdit ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    isOrigin && canEdit
                      ? 'border-[#CC0000] ring-1 ring-[#CC0000]/20'
                      : 'border-black/10 hover:border-black/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#121417]">
                      <Warehouse className="w-4 h-4 text-[#CC0000]" aria-hidden="true" />
                      <span>{wh.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isOrigin && canEdit && (
                        <span className="text-[11px] font-semibold text-[#CC0000]">Origen</span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          downloadWarehouseInventoryPdf(wh.name, motorcycles, canEdit);
                        }}
                        title={`Descargar inventario de ${wh.name} en PDF`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-black/12 bg-[#F6F7F8] hover:bg-black/8 text-[11px] font-semibold text-[#121417] cursor-pointer"
                      >
                        <Download className="w-3 h-3 text-[#CC0000]" aria-hidden="true" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#121417]">
                    {wh.units} <span className="text-xs font-sans font-normal text-[#5A6169]">uds.</span>
                  </div>
                  <div className="text-xs text-[#5A6169] mt-0.5 font-mono tabular-nums">
                    {wh.availableModels} registros con existencia
                  </div>
                </div>
              );
            })}
          </div>

          {/* Transfer Form */}
          {canEdit ? (
            <form
              onSubmit={(e) => void handleSubmitTransfer(e)}
              className="bg-white border border-black/10 rounded-xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-black/8">
                <div>
                  <h2 className="font-display text-base font-bold text-[#121417]">
                    Trasladar Motocicletas entre Bodegas
                  </h2>
                  <p className="text-xs text-[#5A6169] mt-0.5">
                    Mueve una unidad por chasis, traslada varias unidades al mismo tiempo o mueve por lote.
                  </p>
                </div>

                {/* Mode Tabs: Por Chasis (#) vs Traslado Múltiple vs Por Cantidad */}
                <div
                  role="tablist"
                  aria-label="Modo de traslado entre bodegas"
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F6F7F8] border border-black/10 rounded-lg self-start"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={transferMode === 'chassis'}
                    onClick={() => {
                      setTransferMode('chassis');
                      setFormError(null);
                      setSuccessMsg(null);
                      setLastTransferMov(null);
                      setLastBatchMovs([]);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      transferMode === 'chassis'
                        ? 'bg-[#CC0000] text-white'
                        : 'text-[#5A6169] hover:text-[#121417]'
                    }`}
                  >
                    <Hash className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Por Chasis</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={transferMode === 'batch'}
                    onClick={() => {
                      setTransferMode('batch');
                      setFormError(null);
                      setSuccessMsg(null);
                      setLastTransferMov(null);
                      setLastBatchMovs([]);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      transferMode === 'batch'
                        ? 'bg-[#CC0000] text-white'
                        : 'text-[#5A6169] hover:text-[#121417]'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Traslado Múltiple</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={transferMode === 'quantity'}
                    onClick={() => {
                      setTransferMode('quantity');
                      setFormError(null);
                      setSuccessMsg(null);
                      setLastTransferMov(null);
                      setLastBatchMovs([]);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      transferMode === 'quantity'
                        ? 'bg-[#121417] text-white'
                        : 'text-[#5A6169] hover:text-[#121417]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Por Cantidad</span>
                  </button>
                </div>
              </div>

              {successMsg && (
                <div
                  role="status"
                  className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-emerald-900"
                >
                  <div className="flex items-start sm:items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>{successMsg}</span>
                  </div>
                  {(lastTransferMov || lastBatchMovs.length > 0) && (
                    <button
                      type="button"
                      onClick={() =>
                        lastBatchMovs.length > 0
                          ? downloadBatchTransferVoucherPdf(lastBatchMovs)
                          : lastTransferMov && downloadTransferVoucherPdf(lastTransferMov)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {lastBatchMovs.length > 1
                          ? `Descargar ${lastBatchMovs.length} Traslados en 1 Hoja (.PDF)`
                          : 'Descargar Comprobante de Traslado (.PDF)'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                >
                  {formError}
                </div>
              )}

              {transferMode === 'batch' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label
                        htmlFor="batch-origin"
                        className="block text-xs font-medium text-[#121417] mb-1.5"
                      >
                        1. Bodega de Origen
                      </label>
                      <select
                        id="batch-origin"
                        value={fromWarehouse}
                        onChange={(e) => {
                          setSuccessMsg(null);
                          setLastBatchMovs([]);
                          setFormError(null);
                          setFromWarehouse(e.target.value as WarehouseName);
                        }}
                        className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                      >
                        {WAREHOUSES.map((wh) => (
                          <option key={wh} value={wh}>
                            {wh}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="batch-destination"
                        className="block text-xs font-medium text-[#121417] mb-1.5"
                      >
                        2. Bodega de Destino
                      </label>
                      <select
                        id="batch-destination"
                        value={toWarehouse}
                        onChange={(e) => {
                          setSuccessMsg(null);
                          setLastBatchMovs([]);
                          setFormError(null);
                          setToWarehouse(e.target.value as WarehouseName);
                        }}
                        className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                      >
                        {destinationOptions.map((wh) => (
                          <option key={wh} value={wh}>
                            {wh}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="batch-note"
                        className="block text-xs font-medium text-[#121417] mb-1.5"
                      >
                        3. Nota del traslado (opcional)
                      </label>
                      <input
                        id="batch-note"
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Ej. Envío lote sucursal"
                        className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                      />
                    </div>
                  </div>

                  {/* Filter + Quick Select Controls */}
                  <div className="bg-[#F6F7F8] border border-black/8 rounded-lg p-3 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="relative flex-1">
                        <Search
                          className="w-4 h-4 text-[#5A6169] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={batchSearch}
                          onChange={(e) => setBatchSearch(e.target.value)}
                          placeholder={`Filtrar motos en ${fromWarehouse} (modelo, # chasis, color)...`}
                          className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-black/12 rounded-md focus:outline-none focus:border-[#CC0000]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={selectAllVisibleBatch}
                          disabled={filteredOriginBatchUnits.length === 0}
                          className="px-2.5 py-1.5 rounded-md border border-black/12 bg-white hover:bg-black/5 text-xs font-medium text-[#121417] cursor-pointer disabled:opacity-40"
                        >
                          Seleccionar visibles ({filteredOriginBatchUnits.length})
                        </button>
                        {totalBatchUnitsSelected > 0 && (
                          <button
                            type="button"
                            onClick={() => setBatchSelection({})}
                            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5A6169] hover:text-[#121417] cursor-pointer"
                          >
                            Limpiar ({totalBatchUnitsSelected})
                          </button>
                        )}
                      </div>
                    </div>

                    {filteredOriginBatchUnits.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[#5A6169] bg-white rounded-md border border-dashed border-black/12">
                        No hay motocicletas disponibles en {fromWarehouse} que coincidan con el filtro.
                      </div>
                    ) : (
                      <div className="max-h-72 overflow-y-auto custom-scroll bg-white border border-black/10 rounded-md divide-y divide-black/6">
                        {filteredOriginBatchUnits.map((unit) => {
                          const selectedQty = batchSelection[unit.id] ?? 0;
                          const isChecked = selectedQty > 0;
                          return (
                            <label
                              key={unit.id}
                              className={`px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs cursor-pointer transition-colors ${
                                isChecked ? 'bg-[#CC0000]/5' : 'hover:bg-[#F6F7F8]/70'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleBatchUnit(unit)}
                                  className="w-4 h-4 accent-[#CC0000] rounded cursor-pointer shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="font-display font-semibold text-[#121417] truncate">
                                    {unit.brand} {unit.model} ({unit.year})
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5A6169]">
                                    <span className="inline-flex items-center gap-1 text-[#121417]">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full border border-black/20"
                                        style={{ backgroundColor: getColorSwatchHex(unit.color) }}
                                        aria-hidden="true"
                                      />
                                      {unit.color}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono text-[#121417]"># {unit.vin}</span>
                                  </div>
                                </div>
                              </div>

                              <div
                                className="flex items-center gap-2 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {isChecked && unit.stock > 1 ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="text-[11px] text-[#5A6169]">Mover:</span>
                                    <input
                                      type="number"
                                      min={1}
                                      max={unit.stock}
                                      value={selectedQty}
                                      onChange={(e) =>
                                        setBatchUnitQty(unit, Number(e.target.value))
                                      }
                                      aria-label={`Cantidad a trasladar de ${unit.vin}`}
                                      className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-black/15 rounded focus:outline-none focus:border-[#CC0000]"
                                    />
                                    <span className="font-mono text-[11px] text-[#5A6169]">
                                      / {unit.stock}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="font-mono tabular-nums text-[11px] font-semibold text-[#121417]">
                                    {unit.stock} {unit.stock === 1 ? 'ud.' : 'uds.'}
                                  </span>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-black/6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6169]">
                      <span className="font-semibold text-[#121417]">{fromWarehouse}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#CC0000]" aria-hidden="true" />
                      <span className="font-semibold text-[#121417]">{toWarehouse}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#CC0000]">
                        {totalBatchUnitsSelected}{' '}
                        {totalBatchUnitsSelected === 1
                          ? 'unidad seleccionada'
                          : 'unidades seleccionadas'}
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={isSaving || totalBatchUnitsSelected === 0}
                      className="py-2.5 px-5 min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <CheckSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {isSaving
                          ? 'Trasladando lote...'
                          : `Ejecutar Traslado Múltiple (${totalBatchUnitsSelected} ${
                              totalBatchUnitsSelected === 1 ? 'ud.' : 'uds.'
                            })`}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Quick Chassis Lookup in Por Chasis mode */}
                  {transferMode === 'chassis' && (
                    <div className="bg-[#F6F7F8] border border-black/8 rounded-lg p-3.5 space-y-2">
                      <label
                        htmlFor="chassis-quick-search"
                        className="block text-xs font-medium text-[#121417]"
                      >
                        Buscar motocicleta por # de Chasis / VIN (en cualquier bodega)
                      </label>
                      <div className="relative">
                        <Search
                          className="w-4 h-4 text-[#5A6169] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="chassis-quick-search"
                          type="text"
                          value={chassisSearch}
                          onChange={(e) => setChassisSearch(e.target.value)}
                          placeholder="Escribe el número de chasis o modelo (ej. JH2SC82... o Fireblade)"
                          className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-white border border-black/12 rounded-lg focus:outline-none focus:border-[#CC0000]"
                        />
                      </div>
                      {chassisMatches.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                          {chassisMatches.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => handleSelectChassisMatch(m)}
                              className="text-left px-3 py-2 rounded-md bg-white border border-black/10 hover:border-[#CC0000] transition-colors cursor-pointer"
                            >
                              <div className="font-mono text-xs font-semibold text-[#121417] truncate">
                                # {m.vin}
                              </div>
                              <div className="text-[11px] text-[#5A6169] truncate">
                                {m.brand} {m.model} · {m.location} ({m.stock}{' '}
                                {m.stock === 1 ? 'ud.' : 'uds.'})
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label
                        htmlFor="transfer-origin"
                        className="block text-xs font-medium text-[#121417] mb-1.5"
                      >
                        1. Bodega de Origen
                      </label>
                      <select
                        id="transfer-origin"
                        value={fromWarehouse}
                        onChange={(e) => {
                          setSuccessMsg(null);
                          setLastTransferMov(null);
                          setFormError(null);
                          setFromWarehouse(e.target.value as WarehouseName);
                        }}
                        className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                      >
                        {WAREHOUSES.map((wh) => (
                          <option key={wh} value={wh}>
                            {wh}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <label
                        htmlFor="transfer-moto"
                        className="block text-xs font-medium text-[#121417] mb-1.5"
                      >
                        2. Motocicleta en {fromWarehouse}
                      </label>
                      <select
                        id="transfer-moto"
                        value={selectedMotoId}
                        disabled={originMotorcycles.length === 0}
                        onChange={(e) => {
                          setSuccessMsg(null);
                          setLastTransferMov(null);
                          setFormError(null);
                          setSelectedMotoId(e.target.value);
                          setQuantity('1');
                        }}
                        className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg disabled:bg-[#F6F7F8] disabled:text-[#5A6169] focus:outline-none focus:border-[#CC0000]"
                      >
                        {originMotorcycles.length === 0 ? (
                          <option value="">Sin unidades disponibles en {fromWarehouse}</option>
                        ) : (
                          originMotorcycles.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.brand} {m.model} ({m.year}) · Motor: {m.sku} · Chasis: {m.vin} — {m.stock}{' '}
                              {m.stock === 1 ? 'ud.' : 'uds.'}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="transfer-destination"
                        className="block text-xs font-medium text-[#121417] mb-1.5"
                      >
                        3. Bodega de Destino
                      </label>
                      <select
                        id="transfer-destination"
                        value={toWarehouse}
                        onChange={(e) => {
                          setSuccessMsg(null);
                          setLastTransferMov(null);
                          setFormError(null);
                          setToWarehouse(e.target.value as WarehouseName);
                        }}
                        className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                      >
                        {destinationOptions.map((wh) => (
                          <option key={wh} value={wh}>
                            {wh}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                    {transferMode === 'chassis' ? (
                      <div className="md:col-span-2">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label
                            htmlFor="transfer-chassis-number"
                            className="block text-xs font-medium text-[#121417]"
                          >
                            4. # de Chasis / VIN específico (1 unidad)
                          </label>
                          {selectedMoto && selectedMoto.stock > 1 && (
                            <button
                              type="button"
                              onClick={() => setChassisNumber(selectedMoto.vin)}
                              className="text-[11px] font-medium text-[#CC0000] hover:underline cursor-pointer"
                            >
                              Usar chasis base ({selectedMoto.vin})
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <Hash
                            className="w-4 h-4 text-[#CC0000] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="transfer-chassis-number"
                            type="text"
                            required
                            disabled={!selectedMoto}
                            value={chassisNumber}
                            onChange={(e) => setChassisNumber(e.target.value.toUpperCase())}
                            placeholder="Ej. JH2SC82A1TK001409"
                            className="w-full pl-9 pr-3 py-2 text-sm font-mono uppercase bg-white border border-black/15 rounded-lg disabled:bg-[#F6F7F8] focus:outline-none focus:border-[#CC0000]"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="transfer-qty"
                          className="block text-xs font-medium text-[#121417] mb-1.5"
                        >
                          Cantidad a trasladar
                        </label>
                        <input
                          id="transfer-qty"
                          type="number"
                          min="1"
                          max={selectedMoto ? selectedMoto.stock : 1}
                          step="1"
                          disabled={!selectedMoto}
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-black/15 rounded-lg disabled:bg-[#F6F7F8] focus:outline-none focus:border-[#CC0000]"
                        />
                      </div>
                    )}

                    <div className={transferMode === 'chassis' ? 'md:col-span-1' : 'md:col-span-2'}>
                      <label
                        htmlFor="transfer-note"
                        className="block text-xs font-medium text-[#121417] mb-1.5"
                      >
                        Nota (opcional)
                      </label>
                      <input
                        id="transfer-note"
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Ej. Envío a sucursal"
                        className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSaving || !selectedMoto || selectedMoto.stock <= 0}
                      className="w-full py-2.5 px-4 min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                    >
                      {transferMode === 'chassis' ? (
                        <Hash className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <ArrowRightLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isSaving
                          ? 'Trasladando...'
                          : transferMode === 'chassis'
                            ? 'Mover Unidad por Chasis'
                            : 'Ejecutar Traslado'}
                      </span>
                    </button>
                  </div>

                  {selectedMoto && (
                    <div className="pt-2 border-t border-black/6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6169]">
                      <div className="inline-flex items-center gap-2">
                        <span className="font-semibold text-[#121417]">{fromWarehouse}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#CC0000]" aria-hidden="true" />
                        <span className="font-semibold text-[#121417]">{toWarehouse}</span>
                      </div>
                      <div className="font-mono">
                        {transferMode === 'chassis'
                          ? `Unidad específica: 1 ud. · Chasis ${chassisNumber.trim() || '(por definir)'}`
                          : `Lote: ${quantity || 0} de ${selectedMoto.stock} uds. disponibles`}
                      </div>
                    </div>
                  )}
                </>
              )}
            </form>
          ) : (
            <div className="bg-white border border-black/10 rounded-xl p-6 text-center text-sm text-[#5A6169]">
              Tu cuenta tiene permiso de <strong className="text-[#121417]">Observador</strong>. Solo los administradores pueden trasladar motocicletas entre Chinandega 1, Chinandega 2 y Somotillo.
            </div>
          )}

          {/* Quick recent transfers preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[#121417]">
                Últimos traslados entre bodegas
              </h3>
              <button
                type="button"
                onClick={() => handlePrint('transfers')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/12 bg-white hover:bg-[#F6F7F8] text-xs font-semibold text-[#121417] cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 text-[#CC0000]" aria-hidden="true" />
                <span>Imprimir Hoja de Traslados</span>
              </button>
            </div>
            <MovementsTable
              movements={transferMovements.slice(0, 10)}
            />
          </div>
        </div>
      ) : (
        <MovementsTable movements={filteredMovements} />
      )}
      </div>

      {/* Printable Sheet for Movements / Transfers (Visible only on print) */}
      <div className="hidden print:block bg-white text-[#121417] space-y-3">
        <div className="border-b-2 border-[#CC0000] pb-2 flex items-end justify-between gap-4">
          <div>
            <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#CC0000]">
              Control Honda Occidente
            </div>
            <h1 className="font-display text-lg font-bold text-[#121417] mt-0.5">
              {printScope === 'transfers'
                ? 'Hoja de Traslados entre Bodegas'
                : `Bitácora de Movimientos (${typeFilter === 'Todos' ? 'Todos' : typeFilter})`}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#5A6169] font-mono">
            <div>Impreso: {formatDateTime(new Date().toISOString())}</div>
            <div>Registros: {printableMovements.length}</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {warehouseSummaries.map((wh) => (
            <div key={wh.name} className="border border-black/20 rounded-md px-2.5 py-1.5">
              <div className="text-[10px] font-semibold text-[#5A6169]">Bodega {wh.name}</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#121417]">
                {wh.units} uds. · {wh.availableModels} modelos
              </div>
            </div>
          ))}
        </div>

        {printableMovements.length === 0 ? (
          <p className="text-xs text-[#5A6169]">No hay registros para imprimir en esta selección.</p>
        ) : (
          <table className="w-full text-left border-collapse border border-black/20 text-[10px] leading-tight">
            <thead>
              <tr className="bg-[#F6F7F8] border-b border-black/20 font-semibold">
                <th className="py-1 px-1.5">Fecha y Hora</th>
                <th className="py-1 px-1.5">Motocicleta (# Motor)</th>
                <th className="py-1 px-1.5">Tipo</th>
                <th className="py-1 px-1.5 text-right">Cant.</th>
                <th className="py-1 px-1.5 text-right">Stock Origen</th>
                <th className="py-1 px-1.5">Detalle / Bodegas / Chasis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/15">
              {printableMovements.map((mov) => {
                const isTransfer = mov.type === 'Traslado';
                const isChassisTransfer = isTransfer && mov.note.startsWith('Chasis ');
                return (
                  <tr key={mov.id} className="break-inside-avoid">
                    <td className="py-1 px-1.5 font-mono whitespace-nowrap">
                      {formatDateTime(mov.timestamp)}
                    </td>
                    <td className="py-1 px-1.5">
                      <span className="font-semibold">{mov.motorcycleLabel}</span>{' '}
                      <span className="font-mono text-[9px] text-[#5A6169]">({mov.sku})</span>
                    </td>
                    <td className="py-1 px-1.5 font-medium whitespace-nowrap">
                      {isChassisTransfer ? 'Traslado · Chasis' : mov.type}
                    </td>
                    <td className="py-1 px-1.5 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                      {isTransfer
                        ? `${Math.abs(mov.delta)} ${Math.abs(mov.delta) === 1 ? 'ud.' : 'uds.'}`
                        : mov.delta > 0
                          ? `+${mov.delta}`
                          : mov.delta}
                    </td>
                    <td className="py-1 px-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {mov.previousStock} → {mov.newStock}
                    </td>
                    <td className="py-1 px-1.5">{mov.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <div className="pt-5 grid grid-cols-2 gap-10 text-[11px] text-[#5A6169]">
          <div className="border-t border-black/40 pt-1.5 text-center">
            Firma de Responsable de Bodega / Despacho
          </div>
          <div className="border-t border-black/40 pt-1.5 text-center">
            Firma de Administración / Recibido Conforme
          </div>
        </div>
      </div>
    </>
  );
};
