import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  Hash,
  RefreshCw,
} from 'lucide-react';
import type { InventoryMovement } from '../types';
import { formatDateTime } from '../utils/formatters';
import {
  downloadBatchTransferVoucherPdf,
  downloadTransferVoucherPdf,
} from '../utils/pdfDocuments';

interface MovementsTableProps {
  movements: InventoryMovement[];
}

function getBatchTimestampKey(movId: string): string | null {
  const match = /^mov_(\d+)_\d+_/.exec(movId);
  return match ? match[1] : null;
}

export const MovementsTable: React.FC<MovementsTableProps> = ({ movements }) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const transferMovements = useMemo(
    () => movements.filter((m) => m.type === 'Traslado'),
    [movements]
  );

  // Detect the most recent multi-unit batch transfer group by shared timestamp prefix
  const latestBatchGroup = useMemo(() => {
    const groups = new Map<string, InventoryMovement[]>();
    for (const mov of transferMovements) {
      const batchKey = getBatchTimestampKey(mov.id);
      if (!batchKey) continue;
      const list = groups.get(batchKey) ?? [];
      list.push(mov);
      groups.set(batchKey, list);
    }
    for (const mov of transferMovements) {
      const batchKey = getBatchTimestampKey(mov.id);
      if (!batchKey) continue;
      const group = groups.get(batchKey);
      if (group && group.length >= 2) {
        return group;
      }
    }
    return [];
  }, [transferMovements]);

  const selectedTransfers = useMemo(
    () => transferMovements.filter((m) => selectedIds.has(m.id)),
    [transferMovements, selectedIds]
  );

  const allTransfersSelected =
    transferMovements.length > 0 &&
    transferMovements.every((m) => selectedIds.has(m.id));

  const toggleSelectAllTransfers = () => {
    if (allTransfersSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(transferMovements.map((m) => m.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (movements.length === 0) {
    return (
      <div className="bg-white border border-black/10 rounded-xl p-12 text-center">
        <p className="font-display text-base font-semibold text-[#121417]">
          Aún no hay movimientos registrados
        </p>
        <p className="text-sm text-[#5A6169] mt-1">
          Cada ingreso, venta, reserva, traslado entre bodegas o ajuste de stock aparecerá en esta bitácora.
        </p>
      </div>
    );
  }

  const hasMultipleTransfers = transferMovements.length >= 2;

  return (
    <div className="bg-white border border-black/10 rounded-xl overflow-hidden">
      {hasMultipleTransfers && (
        <div className="px-4 py-2.5 bg-[#F6F7F8] border-b border-black/10 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 font-medium text-[#121417] cursor-pointer">
              <input
                type="checkbox"
                checked={allTransfersSelected}
                onChange={toggleSelectAllTransfers}
                className="w-4 h-4 accent-[#CC0000] rounded cursor-pointer"
              />
              <span>Seleccionar traslados ({transferMovements.length})</span>
            </label>
            {selectedTransfers.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-xs font-medium text-[#5A6169] hover:text-[#121417] cursor-pointer"
              >
                Limpiar ({selectedTransfers.length})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedTransfers.length >= 1 ? (
              <button
                type="button"
                onClick={() => downloadBatchTransferVoucherPdf(selectedTransfers)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#CC0000] hover:bg-[#A30000] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Descargar {selectedTransfers.length}{' '}
                  {selectedTransfers.length === 1 ? 'traslado' : 'en 1 Hoja (.PDF)'}
                </span>
              </button>
            ) : (
              <>
                {latestBatchGroup.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => downloadBatchTransferVoucherPdf(latestBatchGroup)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#CC0000] hover:bg-[#A30000] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Último lote ({latestBatchGroup.length}) en 1 Hoja (.PDF)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadBatchTransferVoucherPdf(transferMovements)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-black/15 bg-white hover:bg-black/5 text-[#121417] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#CC0000] shrink-0" aria-hidden="true" />
                  <span>Todos ({transferMovements.length}) en 1 Hoja (.PDF)</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="overflow-x-auto custom-scroll">
        <table className="w-full text-left border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-black/10 bg-[#F6F7F8] text-xs font-semibold text-[#5A6169]">
              {hasMultipleTransfers && <th className="py-3 pl-4 pr-1 w-8" aria-label="Seleccionar" />}
              <th className="py-3 px-4">Fecha y Hora</th>
              <th className="py-3 px-3">Motocicleta</th>
              <th className="py-3 px-3">Tipo</th>
              <th className="py-3 px-3 text-right">Cantidad</th>
              <th className="py-3 px-3 text-right">Stock Origen</th>
              <th className="py-3 px-4">Detalle / Bodegas / Chasis</th>
              <th className="py-3 px-4 text-right">Comprobante</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/6 text-sm">
            {movements.map((mov) => {
              const isTransfer = mov.type === 'Traslado';
              const isChassisTransfer = isTransfer && mov.note.startsWith('Chasis ');
              const isPositive = !isTransfer && mov.delta > 0;
              const isNegative = !isTransfer && mov.delta < 0;
              const isSelected = isTransfer && selectedIds.has(mov.id);

              return (
                <tr
                  key={mov.id}
                  className={`transition-colors ${
                    isSelected ? 'bg-[#CC0000]/5' : 'hover:bg-[#F6F7F8]/70'
                  }`}
                >
                  {hasMultipleTransfers && (
                    <td className="py-2.5 pl-4 pr-1">
                      {isTransfer && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(mov.id)}
                          aria-label={`Seleccionar traslado de ${mov.motorcycleLabel}`}
                          className="w-4 h-4 accent-[#CC0000] rounded cursor-pointer"
                        />
                      )}
                    </td>
                  )}

                  <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-[#5A6169] whitespace-nowrap">
                    {formatDateTime(mov.timestamp)}
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="font-medium text-[#121417]">{mov.motorcycleLabel}</div>
                    <div className="font-mono text-[11px] text-[#5A6169]">{mov.sku}</div>
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#121417]">
                      {isChassisTransfer ? (
                        <Hash className="w-3.5 h-3.5 text-[#CC0000]" aria-hidden="true" />
                      ) : isTransfer ? (
                        <ArrowRightLeft className="w-3.5 h-3.5 text-[#CC0000]" aria-hidden="true" />
                      ) : isPositive ? (
                        <ArrowDownLeft className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                      ) : isNegative ? (
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5 text-[#5A6169]" aria-hidden="true" />
                      )}
                      <span>{isChassisTransfer ? 'Traslado · Chasis' : mov.type}</span>
                    </span>
                  </td>

                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      isTransfer
                        ? 'text-[#CC0000]'
                        : isPositive
                          ? 'text-[#15803D]'
                          : isNegative
                            ? 'text-[#B91C1C]'
                            : 'text-[#5A6169]'
                    }`}
                  >
                    {isTransfer
                      ? `${Math.abs(mov.delta)} ${Math.abs(mov.delta) === 1 ? 'ud.' : 'uds.'}`
                      : mov.delta > 0
                        ? `+${mov.delta}`
                        : mov.delta}
                  </td>

                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#121417]">
                    {mov.previousStock} → <span className="font-semibold">{mov.newStock}</span>
                  </td>

                  <td className="py-2.5 px-4 text-xs text-[#5A6169] max-w-[320px] truncate" title={mov.note}>
                    {mov.note}
                  </td>

                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => downloadTransferVoucherPdf(mov)}
                      title={
                        isTransfer
                          ? 'Descargar comprobante de traslado entre bodegas en PDF'
                          : 'Descargar comprobante de movimiento en PDF'
                      }
                      aria-label={`Descargar comprobante PDF de ${mov.type} para ${mov.motorcycleLabel}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-[#121417] bg-[#F6F7F8] hover:bg-black/8 border border-black/12 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#CC0000] shrink-0" aria-hidden="true" />
                      <span>Descargar</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
