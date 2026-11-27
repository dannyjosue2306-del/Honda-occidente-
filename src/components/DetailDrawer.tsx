import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Hash, Pencil, Split, Trash2, X } from 'lucide-react';
import type { InventoryMovement, Motorcycle, MovementType, WarehouseName } from '../types';
import {
  WAREHOUSES,
  formatCurrency,
  formatDateTime,
  getColorSwatchHex,
  getStatusStyle,
} from '../utils/formatters';
import { downloadTransferVoucherPdf } from '../utils/pdfDocuments';
import { MotoImage } from './MotoImage';

interface DetailDrawerProps {
  motorcycle: Motorcycle | null;
  siblingUnits: Motorcycle[];
  canEdit: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSelectUnit: (moto: Motorcycle) => void;
  onEdit: (moto: Motorcycle) => void;
  onDelete: (moto: Motorcycle) => void;
  onAddCatalogUnit?: (moto: Motorcycle) => void;
  onSubdivide: (moto: Motorcycle) => Promise<void>;
  onAdjustStock: (
    moto: Motorcycle,
    payload: { delta: number; type: MovementType; note: string }
  ) => Promise<void>;
  onTransferWarehouse: (
    moto: Motorcycle,
    payload: { toWarehouse: WarehouseName; quantity: number; chassisNumber?: string; note: string }
  ) => Promise<InventoryMovement | void>;
}

const ADJUST_TYPES: Array<{ type: MovementType; label: string }> = [
  { type: 'Traslado', label: 'Traslado entre Bodegas' },
  { type: 'Ingreso', label: 'Ingreso / Compra (+)' },
  { type: 'Venta', label: 'Venta (-)' },
  { type: 'Reserva', label: 'Reserva (-)' },
  { type: 'Taller', label: 'Traslado a Taller (0)' },
];

export const DetailDrawer: React.FC<DetailDrawerProps> = ({
  motorcycle,
  siblingUnits,
  canEdit,
  isSaving,
  onClose,
  onSelectUnit,
  onEdit,
  onDelete,
  onAddCatalogUnit,
  onSubdivide,
  onAdjustStock,
  onTransferWarehouse,
}) => {
  const [movType, setMovType] = useState<MovementType>('Venta');
  const [qty, setQty] = useState('1');
  const [toWarehouse, setToWarehouse] = useState<WarehouseName>('Chinandega 2');
  const [chassisNumber, setChassisNumber] = useState('');
  const [note, setNote] = useState('');
  const [lastTransferMov, setLastTransferMov] = useState<InventoryMovement | null>(null);

  useEffect(() => {
    setLastTransferMov(null);
  }, [motorcycle?.id]);

  if (!motorcycle) return null;

  const isCatalogPreview = !motorcycle.id || motorcycle.stock <= 0;
  const st = getStatusStyle(motorcycle.status);
  const availableDestinations = WAREHOUSES.filter((w) => w !== motorcycle.location);
  const resolvedDest = availableDestinations.includes(toWarehouse)
    ? toWarehouse
    : availableDestinations[0];

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLastTransferMov(null);
    const parsedQty = Math.max(0, Math.floor(Number.parseFloat(qty) || 0));

    if (movType === 'Traslado') {
      const cleanChassis = chassisNumber.trim().toUpperCase();
      const effectiveQty = cleanChassis ? 1 : parsedQty;
      if (effectiveQty <= 0 || effectiveQty > motorcycle.stock) return;
      const createdMov = await onTransferWarehouse(motorcycle, {
        toWarehouse: resolvedDest,
        quantity: effectiveQty,
        ...(cleanChassis ? { chassisNumber: cleanChassis } : {}),
        note: note.trim(),
      });
      if (createdMov) {
        setLastTransferMov(createdMov);
      }
      setNote('');
      setChassisNumber('');
      setQty('1');
      return;
    }

    let delta = 0;
    if (movType === 'Ingreso') {
      delta = parsedQty;
    } else if (movType === 'Venta' || movType === 'Reserva') {
      delta = -parsedQty;
    } else if (movType === 'Taller') {
      delta = 0;
    }

    await onAdjustStock(motorcycle, {
      delta,
      type: movType,
      note: note.trim() || `${movType} desde ficha de unidad`,
    });
    setNote('');
    setQty('1');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/30 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        aria-label={`Detalles de ${motorcycle.brand} ${motorcycle.model}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white h-full border-l border-black/10 flex flex-col shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/10 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-xs text-[#5A6169] font-mono">
              # Motor: {motorcycle.sku} · {motorcycle.category}
            </div>
            <h2 className="font-display text-lg font-bold text-[#121417] truncate">
              {motorcycle.brand} {motorcycle.model}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel"
            className="w-9 h-9 rounded-lg border border-black/10 hover:bg-[#F6F7F8] flex items-center justify-center text-[#5A6169] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-5">
          <div className="aspect-4/3 w-full rounded-xl overflow-hidden border border-black/10 bg-[#ECEEF0]">
            <MotoImage
              src={motorcycle.imageUrl}
              alt={`${motorcycle.brand} ${motorcycle.model}`}
              className="w-full h-full object-cover"
            />
          </div>

          {/* Key Specs & Stock */}
          <div className="grid grid-cols-3 gap-3 pb-4 border-b border-black/8">
            {canEdit ? (
              <div>
                <div className="text-xs text-[#5A6169]">Precio Venta</div>
                <div className="font-mono tabular-nums text-base font-semibold text-[#121417] mt-0.5">
                  {formatCurrency(motorcycle.salePrice)}
                </div>
              </div>
            ) : (
              <div>
                <div className="text-xs text-[#5A6169]">Bodega</div>
                <div className="text-sm font-semibold text-[#121417] mt-1 truncate">
                  {motorcycle.location}
                </div>
              </div>
            )}
            <div>
              <div className="text-xs text-[#5A6169]">Stock Actual</div>
              <div className="font-mono tabular-nums text-base font-semibold text-[#121417] mt-0.5">
                {motorcycle.stock} uds.
              </div>
            </div>
            <div>
              <div className="text-xs text-[#5A6169]">Estado</div>
              <div className={`text-xs font-semibold mt-1.5 ${st.textClass}`}>{st.label}</div>
            </div>
          </div>

          {/* Sibling Units Switcher (Chasis & Color independientes) */}
          {siblingUnits.length > 1 && (
            <div>
              <h3 className="font-display text-xs font-semibold text-[#5A6169] mb-2">
                Unidades de este modelo ({siblingUnits.length} chasis)
              </h3>
              <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scroll pr-1">
                {siblingUnits.map((unit, i) => {
                  const active = unit.id === motorcycle.id;
                  return (
                    <button
                      key={unit.id}
                      type="button"
                      onClick={() => onSelectUnit(unit)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-[#CC0000] bg-[#CC0000]/5'
                          : 'border-black/10 bg-white hover:bg-[#F6F7F8]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full border border-black/25 shrink-0"
                          style={{ backgroundColor: getColorSwatchHex(unit.color) }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-[#121417] truncate flex items-center gap-1">
                            <Hash className="w-3 h-3 text-[#CC0000] shrink-0" aria-hidden="true" />
                            <span>{unit.vin}</span>
                          </div>
                          <div className="text-[11px] text-[#5A6169] truncate">
                            #{i + 1} · {unit.color} · {unit.location}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-[#121417] shrink-0">
                        {unit.stock} ud.
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Specs Table */}
          <div>
            <h3 className="font-display text-xs font-semibold text-[#5A6169] mb-2.5">
              Especificaciones de esta Unidad
            </h3>
            <dl className="divide-y divide-black/6 text-xs border border-black/8 rounded-lg px-3.5 bg-[#F6F7F8]/50">
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#5A6169]">Año / Cilindraje</dt>
                <dd className="font-mono tabular-nums font-medium text-[#121417]">
                  {motorcycle.year} · {motorcycle.cc} cc
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#5A6169]">Color</dt>
                <dd className="font-medium text-[#121417] inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/25"
                    style={{ backgroundColor: getColorSwatchHex(motorcycle.color) }}
                    aria-hidden="true"
                  />
                  <span>{motorcycle.color}</span>
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#5A6169]"># de Motor</dt>
                <dd className="font-mono font-semibold text-[#121417]">{motorcycle.sku}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#5A6169]">Número VIN / Chasis</dt>
                <dd className="font-mono font-semibold text-[#121417]">{motorcycle.vin}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#5A6169]">Bodega</dt>
                <dd className="font-medium text-[#121417]">{motorcycle.location}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#5A6169]">Última actualización</dt>
                <dd className="font-mono tabular-nums text-[#5A6169]">
                  {formatDateTime(motorcycle.updatedAt)}
                </dd>
              </div>
            </dl>
          </div>

          {canEdit && motorcycle.stock > 1 && (
            <div className="p-3.5 rounded-xl border border-[#CC0000]/25 bg-[#CC0000]/5 space-y-2">
              <p className="text-xs text-[#121417]">
                Este registro agrupa <strong className="font-mono">{motorcycle.stock}</strong> unidades con el mismo chasis. Puedes subdividirlo en {motorcycle.stock} registros individuales para asignarles color y chasis independientes.
              </p>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void onSubdivide(motorcycle)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Split className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Subdividir en {motorcycle.stock} unidades</span>
              </button>
            </div>
          )}

          {motorcycle.notes && (
            <div>
              <h3 className="font-display text-xs font-semibold text-[#5A6169] mb-1">Notas</h3>
              <p className="text-xs text-[#121417] leading-relaxed bg-[#F6F7F8] p-3 rounded-lg border border-black/8">
                {motorcycle.notes}
              </p>
            </div>
          )}

          {/* Registrar Movimiento o Reabastecer Modelo de Catálogo (Solo Administradores) */}
          {canEdit && isCatalogPreview ? (
            <div className="p-4 rounded-xl border border-black/10 bg-[#F6F7F8]/80 space-y-3">
              <p className="text-xs text-[#5A6169] leading-relaxed">
                Este modelo permanece fijo en tu catálogo, pero actualmente no tiene unidades físicas en bodegas (0 uds.).
              </p>
              {onAddCatalogUnit && (
                <button
                  type="button"
                  onClick={() => onAddCatalogUnit(motorcycle)}
                  className="w-full py-2.5 px-4 min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Agregar unidad al inventario
                </button>
              )}
            </div>
          ) : canEdit && (
            <form
              onSubmit={(e) => void handleAdjustSubmit(e)}
              className="p-4 rounded-xl border border-black/10 bg-[#F6F7F8]/60 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold text-[#121417]">
                Registrar Movimiento de Stock
              </h3>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="mov-type"
                    className="block text-[11px] font-medium text-[#5A6169] mb-1"
                  >
                    Tipo de movimiento
                  </label>
                  <select
                    id="mov-type"
                    value={movType}
                    onChange={(e) => setMovType(e.target.value as MovementType)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-black/12 rounded-lg focus:outline-none focus:border-[#CC0000]"
                  >
                    {ADJUST_TYPES.map((item) => (
                      <option key={item.type} value={item.type}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="mov-qty"
                    className="block text-[11px] font-medium text-[#5A6169] mb-1"
                  >
                    Unidades
                  </label>
                  <input
                    id="mov-qty"
                    type="number"
                    min={movType === 'Taller' ? '0' : '1'}
                    max={movType === 'Traslado' ? Math.max(1, motorcycle.stock) : undefined}
                    step="1"
                    disabled={movType === 'Taller' || (movType === 'Traslado' && motorcycle.stock <= 0)}
                    value={movType === 'Taller' ? '0' : qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-black/12 rounded-lg font-mono tabular-nums disabled:opacity-50 focus:outline-none focus:border-[#CC0000]"
                  />
                </div>
              </div>

              {movType === 'Traslado' && (
                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="mov-dest-warehouse"
                      className="block text-[11px] font-medium text-[#5A6169] mb-1"
                    >
                      Bodega de destino (actual: {motorcycle.location})
                    </label>
                    <select
                      id="mov-dest-warehouse"
                      value={resolvedDest}
                      onChange={(e) => setToWarehouse(e.target.value as WarehouseName)}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-black/12 rounded-lg focus:outline-none focus:border-[#CC0000]"
                    >
                      {availableDestinations.map((wh) => (
                        <option key={wh} value={wh}>
                          {wh}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="mov-chassis"
                        className="block text-[11px] font-medium text-[#5A6169]"
                      >
                        # de Chasis específico (opcional, mueve 1 ud.)
                      </label>
                      <button
                        type="button"
                        onClick={() => setChassisNumber(motorcycle.vin)}
                        className="text-[10px] font-medium text-[#CC0000] hover:underline cursor-pointer"
                      >
                        Usar {motorcycle.vin}
                      </button>
                    </div>
                    <input
                      id="mov-chassis"
                      type="text"
                      value={chassisNumber}
                      onChange={(e) => setChassisNumber(e.target.value.toUpperCase())}
                      placeholder="Ej. JH2SC82... (vacío = mover por cantidad)"
                      className="w-full px-2.5 py-2 text-xs font-mono uppercase bg-white border border-black/12 rounded-lg focus:outline-none focus:border-[#CC0000]"
                    />
                  </div>

                  {motorcycle.stock <= 0 && (
                    <p className="text-[11px] text-[#B91C1C]">
                      Esta motocicleta no tiene stock disponible para trasladar.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="mov-note"
                  className="block text-[11px] font-medium text-[#5A6169] mb-1"
                >
                  Referencia o nota
                </label>
                <input
                  id="mov-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    movType === 'Traslado'
                      ? 'Ej. Reabastecimiento sucursal Somotillo'
                      : 'Ej. Factura #4820 o Cliente Carlos M.'
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-black/12 rounded-lg focus:outline-none focus:border-[#CC0000]"
                />
              </div>

              <button
                type="submit"
                disabled={isSaving || (movType === 'Traslado' && motorcycle.stock <= 0)}
                className="w-full py-2.5 min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving
                  ? 'Aplicando...'
                  : movType === 'Traslado'
                    ? `Trasladar a ${resolvedDest}`
                    : 'Aplicar Movimiento'}
              </button>

              {lastTransferMov && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2 text-xs text-emerald-900"
                >
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Traslado registrado correctamente.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadTransferVoucherPdf(lastTransferMov)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Descargar Comprobante (.PDF)</span>
                  </button>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer Actions (Solo Administradores con unidad activa) */}
        {canEdit && !isCatalogPreview && (
          <div className="px-5 py-3.5 border-t border-black/10 bg-white flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onDelete(motorcycle)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Eliminar del inventario</span>
            </button>

            <button
              type="button"
              onClick={() => onEdit(motorcycle)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-black/12 hover:border-black/25 bg-white text-xs font-medium text-[#121417] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Editar Ficha</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
