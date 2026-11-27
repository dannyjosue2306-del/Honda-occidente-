import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Hash,
  Trash2,
  Warehouse,
  X,
} from 'lucide-react';
import type { Motorcycle } from '../types';
import { getColorSwatchHex } from '../utils/formatters';
import { downloadDeletionVoucherPdf } from '../utils/pdfDocuments';

interface DeleteMotorcycleModalProps {
  motorcycles: Motorcycle[] | null;
  deletedByEmail?: string;
  isSaving: boolean;
  onClose: () => void;
  onConfirmDelete: (motos: Motorcycle[], comment: string) => Promise<void>;
}

const PRESET_REASONS = [
  'Se mueve totalmente de nuestras bodegas hacia otra sucursal externa',
  'Devolución completa de unidad al proveedor / fábrica',
  'Baja definitiva del inventario general por traslado externo',
];

export const DeleteMotorcycleModal: React.FC<DeleteMotorcycleModalProps> = ({
  motorcycles,
  deletedByEmail,
  isSaving,
  onClose,
  onConfirmDelete,
}) => {
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deletedResult, setDeletedResult] = useState<{
    motos: Motorcycle[];
    comment: string;
    timestamp: string;
  } | null>(null);

  useEffect(() => {
    if (motorcycles && motorcycles.length > 0) {
      setComment('');
      setError(null);
      setDeletedResult(null);
    }
  }, [motorcycles]);

  if ((!motorcycles || motorcycles.length === 0) && !deletedResult) return null;

  const activeMotos = deletedResult?.motos ?? motorcycles ?? [];
  const isMultiple = activeMotos.length > 1;
  const totalUnits = activeMotos.reduce((sum, m) => sum + m.stock, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motorcycles || motorcycles.length === 0) return;
    const clean = comment.trim();
    if (clean.length < 5) {
      setError(
        'Por favor escribe un comentario indicando el motivo (ej. que se está moviendo totalmente de nuestras bodegas).'
      );
      return;
    }
    setError(null);
    try {
      const snapshotMotos = [...motorcycles];
      await onConfirmDelete(snapshotMotos, clean);
      setDeletedResult({
        motos: snapshotMotos,
        comment: clean,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar del inventario.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-moto-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white rounded-xl border border-black/15 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                deletedResult
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {deletedResult ? (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="delete-moto-modal-title"
                className="font-display text-base font-bold text-[#121417] truncate"
              >
                {deletedResult
                  ? 'Eliminación registrada en bitácora'
                  : isMultiple
                    ? `Eliminar ${activeMotos.length} motos del inventario general`
                    : 'Eliminar moto del inventario general'}
              </h2>
              <p className="text-xs text-[#5A6169]">
                {deletedResult
                  ? `Comprobante listo para descargar (${totalUnits} ${totalUnits === 1 ? 'unidad' : 'unidades'})`
                  : `Salida definitiva de nuestras bodegas (${totalUnits} ${totalUnits === 1 ? 'unidad' : 'unidades'})`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Cerrar diálogo"
            className="w-8 h-8 rounded-lg border border-black/10 hover:bg-[#F6F7F8] flex items-center justify-center text-[#5A6169] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {deletedResult ? (
          <div className="p-5 space-y-4 overflow-y-auto custom-scroll">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs text-emerald-950">
              <div className="font-display font-bold text-sm text-emerald-900">
                {deletedResult.motos.length === 1
                  ? 'Motocicleta eliminada del inventario activo'
                  : `${deletedResult.motos.length} motocicletas eliminadas del inventario activo`}
              </div>
              <p className="text-emerald-800">
                El modelo se mantiene fijo en el Catálogo y el movimiento quedó guardado en bitácora.
              </p>
              <div className="p-2.5 rounded-lg bg-white border border-emerald-200/80 text-[#121417]">
                <span className="block text-[11px] font-semibold text-[#5A6169] mb-0.5">
                  Comentario guardado:
                </span>
                <span className="text-xs">{deletedResult.comment}</span>
              </div>
            </div>

            <div className="max-h-40 overflow-y-auto custom-scroll border border-black/10 rounded-lg divide-y divide-black/6 bg-[#FAFAFB]">
              {deletedResult.motos.map((moto) => (
                <div key={moto.id} className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#121417] truncate">
                      {moto.brand} {moto.model} ({moto.year})
                    </div>
                    <div className="text-[11px] text-[#5A6169] font-mono truncate">
                      Motor: {moto.sku} · Chasis: {moto.vin} · {moto.location}
                    </div>
                  </div>
                  <span className="font-mono font-semibold text-[#121417] shrink-0">
                    {moto.stock} ud.
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-black/10 flex flex-col sm:flex-row sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 min-h-[38px] rounded-lg border border-black/15 bg-white hover:bg-[#F6F7F8] text-xs font-medium text-[#121417] transition-colors cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadDeletionVoucherPdf(
                    deletedResult.motos,
                    deletedResult.comment,
                    deletedByEmail,
                    deletedResult.timestamp
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[38px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Descargar Archivo de Eliminación (PDF)</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4 overflow-y-auto custom-scroll">
            {/* Selected units summary */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5A6169]">
                {isMultiple
                  ? 'Motocicletas que se eliminarán del inventario:'
                  : 'Motocicleta seleccionada para baja:'}
              </div>
              <div className="max-h-48 overflow-y-auto custom-scroll border border-black/10 rounded-lg divide-y divide-black/6 bg-[#FAFAFB]">
                {activeMotos.map((moto) => (
                  <div key={moto.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-display font-semibold text-[#121417] truncate">
                        {moto.brand} {moto.model} ({moto.year})
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#5A6169]">
                        <span className="inline-flex items-center gap-1 font-mono text-[#121417]">
                          <Hash className="w-3 h-3 text-[#CC0000]" aria-hidden="true" />
                          {moto.vin}
                        </span>
                        <span className="font-mono">Motor: {moto.sku}</span>
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20"
                            style={{ backgroundColor: getColorSwatchHex(moto.color) }}
                            aria-hidden="true"
                          />
                          {moto.color}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Warehouse className="w-3 h-3 text-[#5A6169]" aria-hidden="true" />
                          {moto.location}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#121417] shrink-0">
                      {moto.stock} {moto.stock === 1 ? 'ud.' : 'uds.'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {error && (
              <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            )}

            {/* Bottom Comment Box */}
            <div className="pt-1 space-y-2">
              <label
                htmlFor="delete-moto-comment"
                className="block text-xs font-semibold text-[#121417]"
              >
                Comentarios de salida (motivo por el que sale totalmente de nuestras bodegas) *
              </label>
              <textarea
                id="delete-moto-comment"
                rows={3}
                required
                maxLength={240}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Ej. Se está moviendo totalmente de nuestras bodegas hacia otra sucursal / devolución definitiva..."
                className="w-full px-3 py-2.5 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000] resize-none"
              />
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#5A6169]">
                <span>Quedará guardado en bitácora y podrás descargar el comprobante PDF con este comentario.</span>
                <span className="font-mono tabular-nums shrink-0">{comment.length}/240</span>
              </div>

              <div className="space-y-1 pt-1">
                <span className="block text-[11px] font-medium text-[#5A6169]">
                  Sugerencias rápidas:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setComment(reason)}
                      className="text-left px-2.5 py-1 rounded-md border border-black/10 bg-[#F6F7F8] hover:border-[#CC0000]/40 hover:bg-white text-[11px] text-[#121417] transition-colors cursor-pointer"
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-black/10 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="px-4 py-2 min-h-[38px] rounded-lg border border-black/15 bg-white hover:bg-[#F6F7F8] text-xs font-medium text-[#121417] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isSaving
                    ? 'Eliminando...'
                    : isMultiple
                      ? `Eliminar ${activeMotos.length} motos`
                      : 'Confirmar Eliminación'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
