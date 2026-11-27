import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeDollarSign,
  Calendar,
  CheckCircle2,
  Download,
  Printer,
  Search,
  ShoppingBag,
  Trash2,
  UserCheck,
  Warehouse,
} from 'lucide-react';
import type { Motorcycle, SaleRecord, TeamMember } from '../types';
import {
  PRESET_SALES_AGENTS,
  WAREHOUSES,
  formatCurrency,
  formatDateTime,
  getColorSwatchHex,
  normalizeSalesAgentKey,
  resolveCanonicalAgentName,
} from '../utils/formatters';
import {
  downloadAgentMonthlySalesPdf,
  downloadMonthlySalesReportPdf,
  downloadSaleVoucherPdf,
} from '../utils/pdfDocuments';

interface SalesWorkspaceProps {
  motorcycles: Motorcycle[];
  sales: SaleRecord[];
  teamMembers: TeamMember[];
  canEdit: boolean;
  isSaving: boolean;
  onSellMotorcycle: (
    moto: Motorcycle,
    payload: {
      salesAgent: string;
      quantity: number;
      unitPrice: number;
      saleMonth: string;
      note: string;
    }
  ) => Promise<SaleRecord | void>;
  onCancelSale: (sale: SaleRecord) => Promise<void>;
}

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function getCurrentMonthKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  if (!y || idx < 0 || idx > 11) return monthKey;
  return `${MONTH_NAMES_ES[idx]} ${y}`;
}

export const SalesWorkspace: React.FC<SalesWorkspaceProps> = ({
  motorcycles,
  sales,
  canEdit,
  isSaving,
  onSellMotorcycle,
  onCancelSale,
}) => {
  const [currentMonth, setCurrentMonth] = useState<string>(() => getCurrentMonthKey());
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('Todas');

  const [selectedMotoId, setSelectedMotoId] = useState<string>('');
  const [salesAgent, setSalesAgent] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('1');
  const [unitPrice, setUnitPrice] = useState<string>('');
  const [saleMonth, setSaleMonth] = useState<string>(() => getCurrentMonthKey());
  const [note, setNote] = useState<string>('');

  const [confirmCancelSaleId, setConfirmCancelSaleId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastCompletedSale, setLastCompletedSale] = useState<SaleRecord | null>(null);

  const agentInputRef = useRef<HTMLSelectElement | null>(null);

  // Automatic monthly reset when calendar rolls into a new month
  useEffect(() => {
    const syncMonth = () => {
      const latest = getCurrentMonthKey();
      setCurrentMonth((prevCurrent) => {
        if (prevCurrent !== latest) {
          setSelectedMonth((prevSelected) => (prevSelected === prevCurrent ? latest : prevSelected));
          setSaleMonth((prevSaleMonth) => (prevSaleMonth === prevCurrent ? latest : prevSaleMonth));
          return latest;
        }
        return prevCurrent;
      });
    };

    const intervalId = window.setInterval(syncMonth, 60000);
    window.addEventListener('visibilitychange', syncMonth);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('visibilitychange', syncMonth);
    };
  }, []);

  // Available motorcycles across ALL warehouses
  const availableMotorcycles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return motorcycles
      .filter((m) => {
        if (m.stock <= 0) return false;
        if (warehouseFilter !== 'Todas' && m.location !== warehouseFilter) return false;
        if (!q) return true;
        return (
          m.brand.toLowerCase().includes(q) ||
          m.model.toLowerCase().includes(q) ||
          m.vin.toLowerCase().includes(q) ||
          m.color.toLowerCase().includes(q) ||
          m.sku.toLowerCase().includes(q) ||
          m.location.toLowerCase().includes(q) ||
          String(m.year).includes(q)
        );
      })
      .sort((a, b) => {
        const modelCmp = a.model.localeCompare(b.model);
        if (modelCmp !== 0) return modelCmp;
        return a.vin.localeCompare(b.vin);
      });
  }, [motorcycles, searchTerm, warehouseFilter]);

  const selectedMoto = useMemo(
    () => motorcycles.find((m) => m.id === selectedMotoId && m.stock > 0) ?? null,
    [motorcycles, selectedMotoId]
  );

  // Month options (current month + any historical sale months)
  const monthOptions = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    for (const s of sales) {
      if (s.saleMonth && /^\d{4}-\d{2}$/.test(s.saleMonth)) {
        set.add(s.saleMonth);
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [sales, currentMonth]);

  // Sales filtered strictly for the selected month (resets cleanly each new month)
  const monthlySales = useMemo(() => {
    return sales.filter((s) => s.saleMonth === selectedMonth);
  }, [sales, selectedMonth]);

  const monthlySummary = useMemo(() => {
    const totalUnits = monthlySales.reduce((sum, s) => sum + s.quantity, 0);
    const totalAmount = monthlySales.reduce((sum, s) => sum + s.totalAmount, 0);

    const byAgent = new Map<
      string,
      {
        agentName: string;
        units: number;
        amount: number;
        transactions: number;
        warehouses: Set<string>;
        agentSales: SaleRecord[];
      }
    >();

    // Pre-seed all 7 registered sales agents in their official order
    for (const presetName of PRESET_SALES_AGENTS) {
      byAgent.set(normalizeSalesAgentKey(presetName), {
        agentName: presetName,
        units: 0,
        amount: 0,
        transactions: 0,
        warehouses: new Set<string>(),
        agentSales: [],
      });
    }

    for (const sale of monthlySales) {
      const canonicalName = resolveCanonicalAgentName(sale.salesAgent || 'Otros');
      const key = normalizeSalesAgentKey(canonicalName);
      const existing = byAgent.get(key) ?? {
        agentName: canonicalName,
        units: 0,
        amount: 0,
        transactions: 0,
        warehouses: new Set<string>(),
        agentSales: [],
      };
      existing.units += sale.quantity;
      existing.amount += sale.totalAmount;
      existing.transactions += 1;
      if (sale.warehouse) existing.warehouses.add(sale.warehouse);
      existing.agentSales.push(sale);
      byAgent.set(key, existing);
    }

    const agentRows = Array.from(byAgent.values())
      .map((row) => ({
        ...row,
        warehousesList: Array.from(row.warehouses),
        sharePercent: totalAmount > 0 ? Math.round((row.amount / totalAmount) * 100) : 0,
      }))
      .sort((a, b) => {
        if (b.amount !== a.amount) return b.amount - a.amount;
        if (b.units !== a.units) return b.units - a.units;
        const idxA = PRESET_SALES_AGENTS.indexOf(a.agentName);
        const idxB = PRESET_SALES_AGENTS.indexOf(b.agentName);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.agentName.localeCompare(b.agentName);
      });

    return {
      totalUnits,
      totalAmount,
      activeAgentsCount: agentRows.filter((r) => r.units > 0).length,
      agentRows,
    };
  }, [monthlySales]);

  // Registered agents list (7 official sellers + any historical legacy seller name)
  const availableAgentOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const presetName of PRESET_SALES_AGENTS) {
      names.set(normalizeSalesAgentKey(presetName), presetName);
    }
    for (const s of sales) {
      const canonical = resolveCanonicalAgentName(s.salesAgent || '');
      const key = normalizeSalesAgentKey(canonical);
      if (key && !names.has(key)) {
        names.set(key, canonical);
      }
    }
    return Array.from(names.values());
  }, [sales]);

  const handleSelectToSell = (moto: Motorcycle) => {
    setFormError(null);
    setSuccessMsg(null);
    setLastCompletedSale(null);
    setSelectedMotoId(moto.id);
    setQuantity('1');
    setUnitPrice(String(moto.salePrice));
    setTimeout(() => {
      agentInputRef.current?.focus();
    }, 40);
  };

  const parsedQty = Math.max(1, Math.floor(Number(quantity) || 1));
  const normalizedUnitPriceText = unitPrice.trim().replace(',', '.');
  const rawUnitPrice = normalizedUnitPriceText === '' ? 0 : Number(normalizedUnitPriceText);
  const parsedUnitPrice = Number.isFinite(rawUnitPrice) && rawUnitPrice >= 0 ? rawUnitPrice : 0;
  const computedTotal = selectedMoto ? parsedQty * parsedUnitPrice : 0;

  const handleConfirmSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    setLastCompletedSale(null);

    if (!canEdit) return;
    if (!selectedMoto) {
      setFormError('Primero busca y haz clic en "Vender" sobre la motocicleta que deseas vender.');
      return;
    }

    const cleanAgent = salesAgent.trim();
    if (!cleanAgent) {
      setFormError('Ingresa el nombre del agente vendedor.');
      agentInputRef.current?.focus();
      return;
    }

    if (parsedQty <= 0 || parsedQty > selectedMoto.stock) {
      setFormError(`La cantidad debe estar entre 1 y ${selectedMoto.stock} unidades disponibles.`);
      return;
    }

    if (
      normalizedUnitPriceText === '' ||
      !Number.isFinite(rawUnitPrice) ||
      rawUnitPrice < 0
    ) {
      setFormError('Ingresa un precio de venta válido.');
      return;
    }

    const validMonth = /^\d{4}-\d{2}$/.test(saleMonth) ? saleMonth : currentMonth;

    try {
      const createdSale = await onSellMotorcycle(selectedMoto, {
        salesAgent: cleanAgent,
        quantity: parsedQty,
        unitPrice: parsedUnitPrice,
        saleMonth: validMonth,
        note: note.trim(),
      });

      if (createdSale) {
        setLastCompletedSale(createdSale);
      }

      setSuccessMsg(
        `Venta registrada: ${selectedMoto.brand} ${selectedMoto.model} (Chasis ${selectedMoto.vin}) vendida desde ${selectedMoto.location} por ${cleanAgent} (${formatCurrency(parsedQty * parsedUnitPrice)}).`
      );
      setSelectedMotoId('');
      setQuantity('1');
      setUnitPrice('');
      setNote('');
      setSelectedMonth(validMonth);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'No se pudo registrar la venta.');
    }
  };

  const handleConfirmCancelSale = async (sale: SaleRecord) => {
    setFormError(null);
    setSuccessMsg(null);
    setLastCompletedSale(null);
    try {
      await onCancelSale(sale);
      setConfirmCancelSaleId(null);
      setSuccessMsg(
        `Venta cancelada: se restauró ${sale.quantity} ${sale.quantity === 1 ? 'unidad' : 'unidades'} de ${sale.motorcycleLabel}${sale.vin ? ` (Chasis ${sale.vin})` : ''} en Bodega ${sale.warehouse}.`
      );
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'No se pudo cancelar la venta.');
    }
  };

  const handlePrintSalesSheet = () => {
    window.print();
  };

  const periodTitle = formatMonthLabel(selectedMonth);

  return (
    <>
      <div className="space-y-6 print:hidden">
        {/* 1. Monthly Sales KPI & Per-Agent Performance Table */}
        <section
          aria-label="Resumen mensual por agente vendedor"
          className="bg-white border border-black/10 rounded-xl p-5 space-y-5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-black/8">
            <div>
              <h2 className="font-display text-base font-bold text-[#121417]">
                Ventas del Mes ({periodTitle})
              </h2>
              <p className="text-xs text-[#5A6169] mt-0.5">
                Corte mensual automático: el monto vendido y unidades por vendedor se renuevan cada mes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#CC0000] shrink-0" aria-hidden="true" />
                <label htmlFor="sales-report-month" className="text-xs font-medium text-[#5A6169] whitespace-nowrap">
                  Mes del reporte:
                </label>
                <select
                  id="sales-report-month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#F6F7F8] border border-black/12 rounded-lg text-[#121417] focus:outline-none focus:border-[#CC0000]"
                >
                  {monthOptions.map((mKey) => (
                    <option key={mKey} value={mKey}>
                      {formatMonthLabel(mKey)}
                      {mKey === currentMonth ? ' (Mes actual)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() =>
                  downloadMonthlySalesReportPdf(selectedMonth, periodTitle, monthlySales)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Descargar Reporte del Mes (PDF)</span>
              </button>

              <button
                type="button"
                onClick={handlePrintSalesSheet}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-lg border border-black/15 bg-white hover:bg-[#F6F7F8] text-xs font-semibold text-[#121417] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#CC0000] shrink-0" aria-hidden="true" />
                <span>Imprimir Hoja de Ventas</span>
              </button>
            </div>
          </div>

          {/* Monthly Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#F6F7F8] border border-black/8 p-4">
              <div className="text-xs font-medium text-[#5A6169]">
                Unidades Vendidas ({periodTitle})
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#121417] mt-1">
                {monthlySummary.totalUnits} <span className="text-xs font-sans font-normal text-[#5A6169]">motos</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F6F7F8] border border-black/8 p-4">
              <div className="text-xs font-medium text-[#5A6169]">
                Monto Total Vendido
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#15803D] mt-1">
                {formatCurrency(monthlySummary.totalAmount)}
              </div>
            </div>

            <div className="rounded-xl bg-[#F6F7F8] border border-black/8 p-4">
              <div className="text-xs font-medium text-[#5A6169]">
                Agentes Vendedores Activos
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#121417] mt-1">
                {monthlySummary.activeAgentsCount}
              </div>
            </div>
          </div>

          {/* Per-Agent Monthly Breakdown Table (always lists all 7 registered sellers) */}
          {monthlySales.length === 0 && (
            <div className="rounded-xl border border-dashed border-black/15 px-4 py-3 text-xs text-[#5A6169]">
              Aún no hay ventas registradas para{' '}
              <strong className="text-[#121417]">{periodTitle}</strong>. Busca una motocicleta abajo y presiona{' '}
              <strong className="text-[#121417]">Vender</strong> para asignar una venta a cualquiera de los vendedores registrados.
            </div>
          )}

          <div className="overflow-x-auto border border-black/8 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/8 bg-[#F6F7F8] text-xs font-semibold text-[#5A6169]">
                  <th className="py-2.5 px-4">Agente Vendedor</th>
                  <th className="py-2.5 px-4 text-right">Unidades Vendidas</th>
                  <th className="py-2.5 px-4 text-right">Valor Total de Motos</th>
                  <th className="py-2.5 px-4">Bodegas</th>
                  <th className="py-2.5 px-4 text-right">Participación</th>
                  <th className="py-2.5 px-4 text-right">Hoja Individual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6 text-sm">
                {monthlySummary.agentRows.map((row, idx) => (
                  <tr key={normalizeSalesAgentKey(row.agentName)} className="hover:bg-[#F6F7F8]/60">
                    <td className="py-3 px-4 font-semibold text-[#121417]">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-[#5A6169] w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <UserCheck className="w-4 h-4 text-[#CC0000] shrink-0" aria-hidden="true" />
                        <span>{row.agentName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#121417]">
                      {row.units} {row.units === 1 ? 'ud.' : 'uds.'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#15803D]">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5A6169]">
                      {row.warehousesList.length > 0 ? row.warehousesList.join(' · ') : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2 justify-end">
                        <div className="w-20 h-2 bg-black/8 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#CC0000] rounded-full"
                            style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-xs font-medium text-[#121417] w-9 text-right">
                          {row.sharePercent}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          downloadAgentMonthlySalesPdf(
                            row.agentName,
                            selectedMonth,
                            periodTitle,
                            row.agentSales,
                            monthlySummary.totalAmount
                          )
                        }
                        title={`Descargar hoja individual de ${row.agentName} en PDF`}
                        aria-label={`Descargar reporte individual PDF de ${row.agentName}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black/12 bg-[#F6F7F8] hover:bg-black/8 text-xs font-semibold text-[#121417] transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#CC0000] shrink-0" aria-hidden="true" />
                        <span>Descargar PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-black/12 bg-[#F6F7F8] text-sm font-bold text-[#121417]">
                  <td className="py-3 px-4">Sumatoria Total ({periodTitle})</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {monthlySummary.totalUnits}{' '}
                    {monthlySummary.totalUnits === 1 ? 'ud.' : 'uds.'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#15803D]">
                    {formatCurrency(monthlySummary.totalAmount)}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-[#5A6169]">
                    {monthlySummary.activeAgentsCount}{' '}
                    {monthlySummary.activeAgentsCount === 1 ? 'con ventas' : 'con ventas'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">100%</td>
                  <td className="py-3 px-4" />
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* 2. Search Motorcycle Across All Warehouses + Register Sale Box */}
        <section
          aria-label="Buscador y registro de venta de motocicletas"
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
        >
          {/* Left: Cross-Warehouse Search & Available Motorcycles */}
          <div className="lg:col-span-7 bg-white border border-black/10 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-black/8">
              <div>
                <h2 className="font-display text-base font-bold text-[#121417]">
                  Buscar Motocicleta Disponible
                </h2>
                <p className="text-xs text-[#5A6169] mt-0.5">
                  Busca cualquier unidad en Chinandega 1, Chinandega 2 o Somotillo y presiona Vender.
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#5A6169] shrink-0">
                {availableMotorcycles.length} disponibles
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#5A6169] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar por modelo, # chasis (VIN), # motor, color o bodega..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#F6F7F8] border border-black/10 rounded-lg focus:outline-none focus:bg-white focus:border-[#CC0000]"
                />
              </div>

              <select
                aria-label="Filtrar bodega en ventas"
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
            </div>

            {availableMotorcycles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-black/15 p-8 text-center text-sm text-[#5A6169]">
                No se encontraron motocicletas con stock disponible que coincidan con tu búsqueda.
              </div>
            ) : (
              <div className="divide-y divide-black/6 border border-black/8 rounded-xl max-h-[520px] overflow-y-auto">
                {availableMotorcycles.map((moto) => {
                  const isSelected = selectedMoto?.id === moto.id;
                  return (
                    <div
                      key={moto.id}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-[#CC0000]/5' : 'hover:bg-[#F6F7F8]/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 h-11 rounded-lg bg-[#F6F7F8] border border-black/8 overflow-hidden shrink-0 flex items-center justify-center">
                          {moto.imageUrl ? (
                            <img
                              src={moto.imageUrl}
                              alt={`${moto.brand} ${moto.model}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ShoppingBag className="w-5 h-5 text-[#5A6169]" aria-hidden="true" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="font-display text-sm font-bold text-[#121417] truncate">
                            {moto.brand} {moto.model} ({moto.year})
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5A6169]">
                            <span className="inline-flex items-center gap-1.5 text-[#121417] font-medium">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: getColorSwatchHex(moto.color) }}
                                aria-hidden="true"
                              />
                              {moto.color || 'Sin color'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#121417]">Chasis: {moto.vin}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#5A6169]">Motor: {moto.sku}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#121417]">
                              <Warehouse className="w-3 h-3 text-[#CC0000]" aria-hidden="true" />
                              {moto.location}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <div className="text-left sm:text-right">
                          <div className="font-mono tabular-nums text-sm font-bold text-[#121417]">
                            {formatCurrency(moto.salePrice)}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-[#5A6169]">
                            {moto.stock} {moto.stock === 1 ? 'ud. disp.' : 'uds. disp.'}
                          </div>
                        </div>

                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleSelectToSell(moto)}
                            className={`px-4 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              isSelected
                                ? 'bg-[#121417] text-white'
                                : 'bg-[#CC0000] hover:bg-[#A30000] text-white'
                            }`}
                          >
                            {isSelected ? 'Seleccionada' : 'Vender'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Sale Checkout & Agent Name Box */}
          <div className="lg:col-span-5 bg-white border border-black/10 rounded-xl p-5 space-y-4">
            <div className="pb-3 border-b border-black/8">
              <h2 className="font-display text-base font-bold text-[#121417]">
                Registrar Venta de Motocicleta
              </h2>
              <p className="text-xs text-[#5A6169] mt-0.5">
                Asigna el agente vendedor y confirma la salida sin importar en qué bodega esté la moto.
              </p>
            </div>

            {successMsg && (
              <div
                role="status"
                className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2.5 text-xs text-emerald-900"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{successMsg}</span>
                </div>
                {lastCompletedSale && (
                  <div className="pl-6">
                    <button
                      type="button"
                      onClick={() => downloadSaleVoucherPdf(lastCompletedSale)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Descargar Comprobante de Venta (.PDF)</span>
                    </button>
                  </div>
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

            {!canEdit ? (
              <div className="rounded-xl bg-[#F6F7F8] border border-black/8 p-5 text-center text-sm text-[#5A6169]">
                Tu cuenta tiene permiso de <strong className="text-[#121417]">Observador</strong>. Solo los administradores pueden registrar o cancelar ventas de motocicletas.
              </div>
            ) : (
              <form onSubmit={(e) => void handleConfirmSale(e)} className="space-y-4">
                {/* Selected unit box */}
                {selectedMoto ? (
                  <div className="rounded-xl bg-[#F6F7F8] border border-black/10 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#121417]">
                        {selectedMoto.brand} {selectedMoto.model} ({selectedMoto.year})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedMotoId('')}
                        className="text-xs font-medium text-[#5A6169] hover:text-[#121417] cursor-pointer"
                      >
                        Cambiar
                      </button>
                    </div>
                    <div className="text-xs text-[#5A6169] flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="inline-flex items-center gap-1.5 text-[#121417]">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: getColorSwatchHex(selectedMoto.color) }}
                          aria-hidden="true"
                        />
                        {selectedMoto.color}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#121417]">Chasis: {selectedMoto.vin}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#CC0000]">Bodega {selectedMoto.location}</span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-black/15 p-4 text-xs text-[#5A6169] text-center">
                    Selecciona una motocicleta en la lista y haz clic en <strong className="text-[#121417]">Vender</strong> para completar la venta.
                  </div>
                )}

                {/* Selector de agente vendedor pre-registrado */}
                <div>
                  <label
                    htmlFor="sale-agent-name"
                    className="block text-xs font-semibold text-[#121417] mb-1.5"
                  >
                    Agente Vendedor *
                  </label>
                  <div className="relative">
                    <UserCheck
                      className="w-4 h-4 text-[#CC0000] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <select
                      ref={agentInputRef}
                      id="sale-agent-name"
                      required
                      value={salesAgent}
                      onChange={(e) => setSalesAgent(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                    >
                      <option value="">Selecciona un agente vendedor...</option>
                      {availableAgentOptions.map((name) => (
                        <option key={normalizeSalesAgentKey(name)} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="sale-unit-price"
                      className="block text-xs font-medium text-[#121417] mb-1.5"
                    >
                      Precio de Venta (USD)
                    </label>
                    <input
                      id="sale-unit-price"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      required
                      disabled={!selectedMoto}
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-black/15 rounded-lg disabled:bg-[#F6F7F8] focus:outline-none focus:border-[#CC0000]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sale-quantity"
                      className="block text-xs font-medium text-[#121417] mb-1.5"
                    >
                      Unidades a Vender
                    </label>
                    <input
                      id="sale-quantity"
                      type="number"
                      min="1"
                      max={selectedMoto ? selectedMoto.stock : 1}
                      step="1"
                      required
                      disabled={!selectedMoto || selectedMoto.stock <= 1}
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-black/15 rounded-lg disabled:bg-[#F6F7F8] focus:outline-none focus:border-[#CC0000]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="sale-month-input"
                      className="block text-xs font-medium text-[#121417] mb-1.5"
                    >
                      Mes de la Venta
                    </label>
                    <input
                      id="sale-month-input"
                      type="month"
                      required
                      value={saleMonth}
                      onChange={(e) => setSaleMonth(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sale-note-input"
                      className="block text-xs font-medium text-[#121417] mb-1.5"
                    >
                      Cliente / Nota (opcional)
                    </label>
                    <input
                      id="sale-note-input"
                      type="text"
                      maxLength={200}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Ej. Contado · Cliente..."
                      className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-black/8 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#5A6169]">Monto total de la venta</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-[#121417]">
                    {formatCurrency(computedTotal)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isSaving || !selectedMoto || selectedMoto.stock <= 0}
                  className="w-full py-2.5 px-4 min-h-[42px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  <BadgeDollarSign className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isSaving ? 'Registrando venta...' : 'Confirmar Venta'}</span>
                </button>
              </form>
            )}
          </div>
        </section>

        {/* 3. Detailed Sales History for Selected Month (with Cancel/Delete + Print) */}
        <section aria-label="Historial de ventas" className="bg-white border border-black/10 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#121417]">
              Detalle de Ventas ({periodTitle})
            </h3>

            <div className="flex items-center gap-3">
              <span className="font-mono tabular-nums text-xs text-[#5A6169]">
                {monthlySales.length} {monthlySales.length === 1 ? 'operación' : 'operaciones'}
              </span>
              <button
                type="button"
                onClick={handlePrintSalesSheet}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/12 bg-[#F6F7F8] hover:bg-black/5 text-xs font-semibold text-[#121417] cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 text-[#CC0000]" aria-hidden="true" />
                <span>Imprimir</span>
              </button>
            </div>
          </div>

          {monthlySales.length === 0 ? (
            <div className="text-xs text-[#5A6169] py-4 text-center">
              No hay ventas registradas en este periodo.
            </div>
          ) : (
            <div className="overflow-x-auto border border-black/8 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/8 bg-[#F6F7F8] text-xs font-semibold text-[#5A6169]">
                    <th className="py-2.5 px-3.5">Fecha</th>
                    <th className="py-2.5 px-3.5">Motocicleta</th>
                    <th className="py-2.5 px-3.5"># Chasis</th>
                    <th className="py-2.5 px-3.5">Bodega</th>
                    <th className="py-2.5 px-3.5">Agente Vendedor</th>
                    <th className="py-2.5 px-3.5 text-right">Uds.</th>
                    <th className="py-2.5 px-3.5 text-right">Monto</th>
                    {canEdit && <th className="py-2.5 px-3.5 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/6 text-xs sm:text-sm">
                  {monthlySales.map((sale) => {
                    const isConfirming = confirmCancelSaleId === sale.id;
                    return (
                      <tr key={sale.id} className="hover:bg-[#F6F7F8]/60">
                        <td className="py-2.5 px-3.5 font-mono text-xs text-[#5A6169] whitespace-nowrap">
                          {formatDateTime(sale.timestamp)}
                        </td>
                        <td className="py-2.5 px-3.5">
                          <div className="font-semibold text-[#121417]">{sale.motorcycleLabel}</div>
                          {sale.color && (
                            <div className="inline-flex items-center gap-1.5 text-xs text-[#5A6169]">
                              <span
                                className="w-2 h-2 rounded-full border border-black/20"
                                style={{ backgroundColor: getColorSwatchHex(sale.color) }}
                                aria-hidden="true"
                              />
                              <span>{sale.color}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-xs text-[#121417] whitespace-nowrap">
                          {sale.vin || '—'}
                        </td>
                        <td className="py-2.5 px-3.5 text-xs font-medium text-[#121417] whitespace-nowrap">
                          {sale.warehouse}
                        </td>
                        <td className="py-2.5 px-3.5 font-semibold text-[#121417]">
                          {sale.salesAgent}
                          {sale.note && (
                            <div className="text-[11px] font-normal text-[#5A6169] truncate max-w-[200px]">
                              {sale.note}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-medium text-[#121417]">
                          {sale.quantity}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-[#15803D] whitespace-nowrap">
                          {formatCurrency(sale.totalAmount)}
                        </td>
                        {canEdit && (
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            {isConfirming ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => void handleConfirmCancelSale(sale)}
                                  className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {isSaving ? 'Anulando...' : 'Confirmar'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => setConfirmCancelSaleId(null)}
                                  className="px-2 py-1 rounded-md border border-black/15 text-xs text-[#5A6169] hover:text-[#121417] cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => downloadSaleVoucherPdf(sale)}
                                  title="Descargar comprobante de esta venta en PDF"
                                  aria-label={`Descargar comprobante PDF de venta ${sale.motorcycleLabel}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-[#121417] bg-[#F6F7F8] hover:bg-black/8 border border-black/12 transition-colors cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 text-[#CC0000] shrink-0" aria-hidden="true" />
                                  <span>Descargar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelSaleId(sale.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>Cancelar venta</span>
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Printable Sales Report: Sheet 1 = Ventas Totales, then 1 independent sheet per seller */}
      <div className="hidden print:block bg-white text-[#121417]">
        {/* Hoja Principal: Ventas Totales del Mes */}
        <div className="space-y-5">
          <div className="border-b-2 border-[#CC0000] pb-3 flex items-end justify-between gap-4">
            <div>
              <div className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#CC0000]">
                Control Honda Occidente
              </div>
              <h1 className="font-display text-xl font-bold text-[#121417] mt-0.5">
                Reporte de Ventas Totales — {periodTitle}
              </h1>
            </div>
            <div className="text-right text-xs text-[#5A6169] font-mono">
              <div>Impreso: {formatDateTime(new Date().toISOString())}</div>
              <div>Bodegas: Chinandega 1 · Chinandega 2 · Somotillo</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="border border-black/20 rounded-lg p-3">
              <div className="text-[11px] text-[#5A6169]">Total Unidades Vendidas</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#121417]">
                {monthlySummary.totalUnits} motos
              </div>
            </div>
            <div className="border border-black/20 rounded-lg p-3">
              <div className="text-[11px] text-[#5A6169]">Monto Total Vendido ({periodTitle})</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#121417]">
                {formatCurrency(monthlySummary.totalAmount)}
              </div>
            </div>
            <div className="border border-black/20 rounded-lg p-3">
              <div className="text-[11px] text-[#5A6169]">Vendedores con Ventas</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#121417]">
                {monthlySummary.activeAgentsCount} / {monthlySummary.agentRows.length}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-sm font-bold text-[#121417]">
              Sumatoria por Vendedor ({periodTitle})
            </h2>
            <table className="w-full text-left border-collapse border border-black/20 text-xs">
              <thead>
                <tr className="bg-[#F6F7F8] border-b border-black/20 font-semibold">
                  <th className="py-1.5 px-2.5">#</th>
                  <th className="py-1.5 px-2.5">Agente Vendedor</th>
                  <th className="py-1.5 px-2.5">Bodegas</th>
                  <th className="py-1.5 px-2.5 text-right">Unidades</th>
                  <th className="py-1.5 px-2.5 text-right">Valor Vendido</th>
                  <th className="py-1.5 px-2.5 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/15">
                {monthlySummary.agentRows.map((row, idx) => (
                  <tr key={normalizeSalesAgentKey(row.agentName)}>
                    <td className="py-1.5 px-2.5 font-mono">{idx + 1}</td>
                    <td className="py-1.5 px-2.5 font-semibold">{row.agentName}</td>
                    <td className="py-1.5 px-2.5">
                      {row.warehousesList.length > 0 ? row.warehousesList.join(', ') : '—'}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">{row.units}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                      {row.sharePercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F6F7F8] border-t-2 border-black/25 font-bold">
                  <td colSpan={3} className="py-1.5 px-2.5">
                    Sumatoria Total ({periodTitle})
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {monthlySummary.totalUnits}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {formatCurrency(monthlySummary.totalAmount)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">100%</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-sm font-bold text-[#121417]">
              Detalle General de Motocicletas Vendidas ({monthlySales.length})
            </h2>
            {monthlySales.length === 0 ? (
              <p className="text-xs text-[#5A6169]">Sin operaciones de venta en este periodo.</p>
            ) : (
              <table className="w-full text-left border-collapse border border-black/20 text-[11px]">
                <thead>
                  <tr className="bg-[#F6F7F8] border-b border-black/20 font-semibold">
                    <th className="py-1.5 px-2">Fecha</th>
                    <th className="py-1.5 px-2">Motocicleta</th>
                    <th className="py-1.5 px-2">Color</th>
                    <th className="py-1.5 px-2"># Chasis</th>
                    <th className="py-1.5 px-2">Bodega</th>
                    <th className="py-1.5 px-2">Vendedor</th>
                    <th className="py-1.5 px-2 text-right">Uds.</th>
                    <th className="py-1.5 px-2 text-right">Monto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/15">
                  {monthlySales.map((sale) => (
                    <tr key={sale.id} className="break-inside-avoid">
                      <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                        {formatDateTime(sale.timestamp)}
                      </td>
                      <td className="py-1.5 px-2 font-semibold">{sale.motorcycleLabel}</td>
                      <td className="py-1.5 px-2">{sale.color || '—'}</td>
                      <td className="py-1.5 px-2 font-mono">{sale.vin || '—'}</td>
                      <td className="py-1.5 px-2">{sale.warehouse}</td>
                      <td className="py-1.5 px-2 font-medium">{sale.salesAgent}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">{sale.quantity}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">
                        {formatCurrency(sale.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="pt-8 grid grid-cols-2 gap-12 text-xs text-[#5A6169]">
            <div className="border-t border-black/40 pt-2 text-center">
              Firma de Administración / Gerencia
            </div>
            <div className="border-t border-black/40 pt-2 text-center">
              Firma de Control de Inventario / Caja
            </div>
          </div>
        </div>

        {/* Hojas Independientes por Cada Vendedor */}
        {monthlySummary.agentRows.map((row) => (
          <div key={normalizeSalesAgentKey(row.agentName)} className="break-before-page space-y-5 pt-2">
            <div className="border-b-2 border-[#CC0000] pb-3 flex items-end justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#CC0000]">
                  Control Honda Occidente · Hoja Individual de Vendedor
                </div>
                <h2 className="font-display text-xl font-bold text-[#121417] mt-0.5">
                  {row.agentName} — {periodTitle}
                </h2>
              </div>
              <div className="text-right text-xs text-[#5A6169] font-mono">
                <div>Impreso: {formatDateTime(new Date().toISOString())}</div>
                <div>
                  Bodegas: {row.warehousesList.length > 0 ? row.warehousesList.join(' · ') : 'Todas'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="border border-black/20 rounded-lg p-3">
                <div className="text-[11px] text-[#5A6169]">Unidades Vendidas</div>
                <div className="font-mono tabular-nums text-lg font-bold text-[#121417]">
                  {row.units} {row.units === 1 ? 'moto' : 'motos'}
                </div>
              </div>
              <div className="border border-black/20 rounded-lg p-3">
                <div className="text-[11px] text-[#5A6169]">Sumatoria Valor Vendido</div>
                <div className="font-mono tabular-nums text-lg font-bold text-[#121417]">
                  {formatCurrency(row.amount)}
                </div>
              </div>
              <div className="border border-black/20 rounded-lg p-3">
                <div className="text-[11px] text-[#5A6169]">Participación del Mes</div>
                <div className="font-mono tabular-nums text-lg font-bold text-[#121417]">
                  {row.sharePercent}%
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="font-display text-sm font-bold text-[#121417]">
                Detalle de Ventas de {row.agentName} ({row.agentSales.length})
              </h3>
              {row.agentSales.length === 0 ? (
                <div className="border border-dashed border-black/25 rounded-lg p-4 text-xs text-[#5A6169] text-center">
                  Sin ventas registradas para {row.agentName} en {periodTitle}.
                </div>
              ) : (
                <table className="w-full text-left border-collapse border border-black/20 text-[11px]">
                  <thead>
                    <tr className="bg-[#F6F7F8] border-b border-black/20 font-semibold">
                      <th className="py-1.5 px-2">Fecha</th>
                      <th className="py-1.5 px-2">Motocicleta</th>
                      <th className="py-1.5 px-2">Color</th>
                      <th className="py-1.5 px-2"># Chasis</th>
                      <th className="py-1.5 px-2"># Motor</th>
                      <th className="py-1.5 px-2">Bodega</th>
                      <th className="py-1.5 px-2 text-right">Uds.</th>
                      <th className="py-1.5 px-2 text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/15">
                    {row.agentSales.map((sale) => (
                      <tr key={sale.id} className="break-inside-avoid">
                        <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                          {formatDateTime(sale.timestamp)}
                        </td>
                        <td className="py-1.5 px-2 font-semibold">{sale.motorcycleLabel}</td>
                        <td className="py-1.5 px-2">{sale.color || '—'}</td>
                        <td className="py-1.5 px-2 font-mono">{sale.vin || '—'}</td>
                        <td className="py-1.5 px-2 font-mono">{sale.sku || '—'}</td>
                        <td className="py-1.5 px-2">{sale.warehouse}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums">{sale.quantity}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">
                          {formatCurrency(sale.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#F6F7F8] border-t-2 border-black/25 font-bold">
                      <td colSpan={6} className="py-1.5 px-2">
                        Sumatoria Total ({row.agentName})
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {row.units}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {formatCurrency(row.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            <div className="pt-8 grid grid-cols-2 gap-12 text-xs text-[#5A6169]">
              <div className="border-t border-black/40 pt-2 text-center">
                Firma de {row.agentName}
              </div>
              <div className="border-t border-black/40 pt-2 text-center">
                Firma de Administración / Gerencia
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
