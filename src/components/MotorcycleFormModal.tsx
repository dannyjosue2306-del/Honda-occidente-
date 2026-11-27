import React, { useEffect, useState } from 'react';
import { Upload, X } from 'lucide-react';
import type {
  CatalogModel,
  Motorcycle,
  MotorcycleCategory,
  MotorcycleFormData,
  MotorcycleStatus,
  MotorcycleUnitInput,
  WarehouseName,
} from '../types';
import {
  CATEGORIES,
  HONDA_COLOR_OPTIONS,
  LEGACY_WAREHOUSE_MAP,
  PRESET_IMAGES,
  STATUSES,
  WAREHOUSES,
  normalizeCategory,
} from '../utils/formatters';

interface MotorcycleFormModalProps {
  isOpen: boolean;
  editingMoto: Motorcycle | null;
  prefillModel?: CatalogModel | null;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (data: MotorcycleFormData, units?: MotorcycleUnitInput[]) => Promise<void>;
}

const DEFAULT_FORM: MotorcycleFormData = {
  brand: 'Honda',
  model: '',
  year: 2026,
  cc: 750,
  category: 'Mensajera',
  vin: '',
  sku: '',
  color: 'Rojo Grand Prix',
  location: 'Chinandega 1',
  stock: 1,
  minStock: 0,
  costPrice: 0,
  salePrice: 10900,
  status: 'En Stock',
  imageUrl: PRESET_IMAGES.naked.url,
  notes: '',
};

export const MotorcycleFormModal: React.FC<MotorcycleFormModalProps> = ({
  isOpen,
  editingMoto,
  prefillModel,
  isSaving,
  onClose,
  onSubmit,
}) => {
  const [form, setForm] = useState<MotorcycleFormData>(DEFAULT_FORM);
  const [salePriceInput, setSalePriceInput] = useState<string>('');
  const [unitCount, setUnitCount] = useState<number>(1);
  const [unitRows, setUnitRows] = useState<MotorcycleUnitInput[]>([
    { vin: '', sku: '', color: 'Rojo Grand Prix', location: 'Chinandega 1', status: 'En Stock' },
  ]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingMoto) {
      const resolvedLocation: WarehouseName = WAREHOUSES.includes(editingMoto.location as WarehouseName)
        ? (editingMoto.location as WarehouseName)
        : LEGACY_WAREHOUSE_MAP[editingMoto.location] ?? 'Chinandega 1';

      setForm({
        brand: editingMoto.brand,
        model: editingMoto.model,
        year: editingMoto.year,
        cc: editingMoto.cc,
        category: normalizeCategory(editingMoto.category),
        vin: editingMoto.vin,
        sku: editingMoto.sku,
        color: editingMoto.color,
        location: resolvedLocation,
        stock: editingMoto.stock,
        minStock: editingMoto.minStock,
        costPrice: editingMoto.costPrice,
        salePrice: editingMoto.salePrice,
        status: editingMoto.status === 'Agotado' ? 'En Stock' : editingMoto.status,
        imageUrl: editingMoto.imageUrl,
        notes: editingMoto.notes,
      });
      setSalePriceInput(String(editingMoto.salePrice ?? ''));
      setUnitCount(1);
    } else if (prefillModel) {
      setForm({
        ...DEFAULT_FORM,
        brand: prefillModel.brand,
        model: prefillModel.model,
        year: prefillModel.year,
        cc: prefillModel.cc,
        category: normalizeCategory(prefillModel.category),
        sku: prefillModel.sku,
        salePrice: prefillModel.salePrice,
        imageUrl: prefillModel.imageUrl || PRESET_IMAGES.naked.url,
        notes: prefillModel.notes,
      });
      setSalePriceInput(String(prefillModel.salePrice ?? ''));
      setUnitCount(1);
      setUnitRows([
        {
          vin: '',
          sku: prefillModel.sku || '',
          color: 'Rojo Grand Prix',
          location: 'Chinandega 1',
          status: 'En Stock',
        },
      ]);
    } else {
      setForm({ ...DEFAULT_FORM, salePrice: 0 });
      setSalePriceInput('');
      setUnitCount(1);
      setUnitRows([
        { vin: '', sku: '', color: 'Rojo Grand Prix', location: 'Chinandega 1', status: 'En Stock' },
      ]);
    }
  }, [isOpen, editingMoto, prefillModel]);

  if (!isOpen) return null;

  const handleUnitCountChange = (nextCountRaw: number) => {
    const nextCount = Math.max(1, Math.min(20, Math.floor(nextCountRaw) || 1));
    setUnitCount(nextCount);
    setUnitRows((prev) => {
      const updated = [...prev];
      while (updated.length < nextCount) {
        const idx = updated.length;
        updated.push({
          vin: '',
          sku: form.sku ? `${form.sku}-${idx + 1}` : '',
          color: HONDA_COLOR_OPTIONS[idx % HONDA_COLOR_OPTIONS.length],
          location: (WAREHOUSES.includes(form.location as WarehouseName)
            ? form.location
            : 'Chinandega 1') as WarehouseName,
          status: form.status === 'Agotado' ? 'En Stock' : form.status,
        });
      }
      return updated.slice(0, nextCount);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 720;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.78);
          setForm((prev) => ({ ...prev, imageUrl: compressed }));
        } else {
          setForm((prev) => ({ ...prev, imageUrl: String(reader.result) }));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.brand.trim() || !form.model.trim()) {
      setError('Por favor ingresa la marca y el modelo de la motocicleta.');
      return;
    }

    const normalizedPriceText = salePriceInput.trim().replace(',', '.');
    const parsedSalePrice = normalizedPriceText === '' ? 0 : Number(normalizedPriceText);
    if (!Number.isFinite(parsedSalePrice) || parsedSalePrice < 0) {
      setError('Ingresa un precio de venta válido (mayor o igual a 0).');
      return;
    }

    const payloadWithPrice: MotorcycleFormData = {
      ...form,
      salePrice: parsedSalePrice,
    };

    if (!editingMoto && unitCount > 1) {
      const cleanedUnits = unitRows.map((u, idx) => ({
        vin: (u.vin.trim() || `CH-${Date.now().toString().slice(-5)}-${idx + 1}`).toUpperCase(),
        sku: (u.sku?.trim() || form.sku.trim() || `MOT-${Date.now().toString().slice(-5)}-${idx + 1}`).toUpperCase(),
        color: u.color.trim() || HONDA_COLOR_OPTIONS[idx % HONDA_COLOR_OPTIONS.length],
        location: u.location,
        status: u.status,
      }));
      setError(null);
      await onSubmit({ ...payloadWithPrice, stock: 1, minStock: 0 }, cleanedUnits);
      return;
    }

    setError(null);
    await onSubmit(payloadWithPrice);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="moto-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-xl border border-black/10 shadow-xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-black/10 flex items-center justify-between shrink-0">
          <h2 id="moto-modal-title" className="font-display text-lg font-bold text-[#121417]">
            {editingMoto ? 'Editar Unidad de Motocicleta' : 'Registrar Motocicleta(s)'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="w-8 h-8 rounded-lg hover:bg-[#F6F7F8] flex items-center justify-center text-[#5A6169] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto custom-scroll p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Brand, Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#121417] mb-1">Marca *</label>
              <input
                type="text"
                required
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="Ej. Honda"
                className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#121417] mb-1">Modelo *</label>
              <input
                type="text"
                required
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Ej. CB750 Hornet, CBR1000RR-R"
                className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#121417] mb-1">Año</label>
              <input
                type="number"
                min="1960"
                max="2030"
                value={form.year}
                onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#121417] mb-1">Cilindraje (cc)</label>
              <input
                type="number"
                min="0"
                max="10000"
                step="1"
                value={form.cc}
                onChange={(e) => setForm({ ...form, cc: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#121417] mb-1">Categoría</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as MotorcycleCategory })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#121417] mb-1">Precio Venta ($)</label>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={salePriceInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSalePriceInput(val);
                  const num = Number(val);
                  setForm((prev) => ({
                    ...prev,
                    salePrice: val.trim() !== '' && Number.isFinite(num) && num >= 0 ? num : 0,
                  }));
                }}
                placeholder="Ej. 2450.50"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#121417] mb-1">
                {unitCount > 1 && !editingMoto ? '# Motor (base / serie)' : '# Motor'}
              </label>
              <input
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                placeholder="Ej. RH12E-5008319 (o automático)"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
              />
            </div>

            {!editingMoto ? (
              <div>
                <label className="block text-xs font-medium text-[#121417] mb-1">
                  Cantidad de unidades
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  step="1"
                  value={unitCount}
                  onChange={(e) => handleUnitCountChange(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#121417] mb-1">Stock Unidad</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                />
                {form.stock <= 0 && (
                  <p className="text-[11px] text-[#B91C1C] mt-1">
                    Al guardar con stock 0, esta moto se eliminará del inventario.
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#121417] mb-1">Estado</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as MotorcycleStatus })}
                className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Single-unit fields OR Subdivided Multi-unit Matrix */}
          {editingMoto || unitCount === 1 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#F6F7F8] border border-black/8">
              <div>
                <label className="block text-xs font-medium text-[#121417] mb-1">
                  Número VIN / Chasis
                </label>
                <input
                  type="text"
                  value={form.vin}
                  onChange={(e) => setForm({ ...form, vin: e.target.value.toUpperCase() })}
                  placeholder="Ej. JH2RH12A4TK008319"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#121417] mb-1">Color</label>
                <input
                  type="text"
                  list="honda-colors"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  placeholder="Ej. Rojo Grand Prix"
                  className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#121417] mb-1">Bodega</label>
                <select
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                >
                  {WAREHOUSES.map((wh) => (
                    <option key={wh} value={wh}>
                      {wh}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#F6F7F8] border border-black/10 space-y-3">
              <div>
                <h3 className="font-display text-xs font-bold text-[#121417]">
                  Subdivisión por Unidad ({unitCount} motocicletas independientes)
                </h3>
                <p className="text-[11px] text-[#5A6169] mt-0.5">
                  Asigna # chasis, # motor, color y bodega independientes para cada motocicleta.
                </p>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto custom-scroll pr-1">
                {unitRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-lg border border-black/8"
                  >
                    <div className="sm:col-span-2 text-xs font-mono font-semibold text-[#5A6169]">
                      Unidad #{idx + 1}
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={row.vin}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setUnitRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, vin: val } : item))
                          );
                        }}
                        placeholder={`# Chasis ${idx + 1}`}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-black/15 rounded-md focus:outline-none focus:border-[#CC0000]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={row.sku ?? ''}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setUnitRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, sku: val } : item))
                          );
                        }}
                        placeholder={`# Motor ${idx + 1}`}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-black/15 rounded-md focus:outline-none focus:border-[#CC0000]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        list="honda-colors"
                        value={row.color}
                        onChange={(e) => {
                          const val = e.target.value;
                          setUnitRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, color: val } : item))
                          );
                        }}
                        placeholder="Color"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-black/15 rounded-md focus:outline-none focus:border-[#CC0000]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <select
                        value={row.location}
                        onChange={(e) => {
                          const val = e.target.value as WarehouseName;
                          setUnitRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, location: val } : item))
                          );
                        }}
                        className="w-full px-2 py-1.5 text-xs bg-white border border-black/15 rounded-md focus:outline-none focus:border-[#CC0000]"
                      >
                        {WAREHOUSES.map((wh) => (
                          <option key={wh} value={wh}>
                            {wh}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <datalist id="honda-colors">
            {HONDA_COLOR_OPTIONS.map((col) => (
              <option key={col} value={col} />
            ))}
          </datalist>

          {/* Photography Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[#121417]">Fotografía del Modelo</label>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#CC0000] hover:underline cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Subir foto propia</span>
                <input type="file" accept="image/*" className="sr-only" onChange={handleFileChange} />
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(PRESET_IMAGES).map(([key, preset]) => {
                const selected = form.imageUrl === preset.url;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setForm({ ...form, imageUrl: preset.url })}
                    className={`p-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#CC0000] bg-[#CC0000]/5'
                        : 'border-black/10 hover:border-black/25'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-4/3 object-cover rounded"
                    />
                    <span className="block text-[11px] font-medium text-[#121417] mt-1 truncate">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#121417] mb-1">
              Notas Técnicas o Comerciales
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Equipamiento adicional, estado de documentos, garantía..."
              className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
            />
          </div>

          <div className="pt-3 border-t border-black/10 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 min-h-[40px] rounded-lg border border-black/12 text-sm font-medium text-[#5A6169] hover:text-[#121417] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 min-h-[40px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSaving
                ? 'Guardando...'
                : editingMoto
                  ? 'Guardar Cambios'
                  : unitCount > 1
                    ? `Registrar ${unitCount} Unidades`
                    : 'Registrar Motocicleta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
