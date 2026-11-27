import { jsPDF } from 'jspdf';
import type { InventoryMovement, Motorcycle, SaleRecord } from '../types';
import {
  PRESET_SALES_AGENTS,
  formatCurrency,
  formatDateTime,
  normalizeSalesAgentKey,
  resolveCanonicalAgentName,
} from './formatters';

function sanitizePdfText(value: string): string {
  return value
    .replace(/\u2192/g, ' -> ')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function safeFileSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function drawPdfHondaWing(doc: jsPDF, originX: number, originY: number, widthMm: number) {
  const s = widthMm / 248;
  const px = (x: number) => originX + x * s;
  const py = (y: number) => originY + y * s;

  doc.setFillColor(255, 255, 255);

  // Plinth bar
  doc.moveTo(px(20), py(138));
  doc.lineTo(px(228), py(138));
  doc.lineTo(px(216), py(154));
  doc.lineTo(px(30), py(154));
  doc.close();
  doc.fill();

  // Left crest
  doc.moveTo(px(20), py(130));
  doc.curveTo(px(22), py(86), px(34), py(46), px(54), py(18));
  doc.curveTo(px(58), py(13), px(66), py(16), px(63), py(24));
  doc.curveTo(px(53), py(56), px(48), py(92), px(50), py(130));
  doc.close();
  doc.fill();

  // Primary feather
  doc.moveTo(px(58), py(130));
  doc.curveTo(px(64), py(92), px(120), py(46), px(224), py(14));
  doc.curveTo(px(231), py(12), px(234), py(19), px(226), py(25));
  doc.curveTo(px(168), py(62), px(118), py(96), px(82), py(130));
  doc.close();
  doc.fill();

  // Second feather
  doc.moveTo(px(91), py(130));
  doc.curveTo(px(116), py(100), px(158), py(72), px(210), py(47));
  doc.curveTo(px(217), py(44), px(219), py(51), px(212), py(56));
  doc.curveTo(px(172), py(84), px(138), py(108), px(114), py(130));
  doc.close();
  doc.fill();

  // Third feather
  doc.moveTo(px(123), py(130));
  doc.curveTo(px(143), py(110), px(170), py(93), px(198), py(78));
  doc.curveTo(px(204), py(75), px(206), py(81), px(199), py(86));
  doc.curveTo(px(176), py(102), px(158), py(117), px(144), py(130));
  doc.close();
  doc.fill();

  // Fourth feather
  doc.moveTo(px(153), py(130));
  doc.curveTo(px(166), py(119), px(178), py(111), px(188), py(106));
  doc.curveTo(px(193), py(104), px(194), py(109), px(189), py(113));
  doc.curveTo(px(180), py(119), px(174), py(125), px(170), py(130));
  doc.close();
  doc.fill();
}

function drawHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  folio: string,
  dateIso: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top Honda red bar
  doc.setFillColor(204, 0, 0);
  doc.rect(0, 0, pageWidth, 8, 'F');

  // Dark dealership masthead
  doc.setFillColor(18, 20, 23);
  doc.rect(14, 14, pageWidth - 28, 24, 'F');

  // Red Honda Wing emblem badge inside masthead
  doc.setFillColor(204, 0, 0);
  doc.roundedRect(18, 17.5, 19, 17, 2, 2, 'F');
  drawPdfHondaWing(doc, 19.5, 19.5, 16);

  doc.setTextColor(255, 77, 77);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('CONTROL HONDA OCCIDENTE', 41, 22);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.text(sanitizePdfText(title), 41, 31);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(210, 214, 220);
  doc.text(sanitizePdfText(`Folio: ${folio}`), pageWidth - 20, 22, { align: 'right' });
  doc.text(sanitizePdfText(`Fecha: ${formatDateTime(dateIso)}`), pageWidth - 20, 28, {
    align: 'right',
  });
  doc.text(sanitizePdfText(subtitle), pageWidth - 20, 34, { align: 'right' });

  return 46;
}

function drawFieldBox(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  highlightColor?: [number, number, number]
) {
  doc.setFillColor(248, 249, 250);
  doc.setDrawColor(220, 223, 228);
  doc.roundedRect(x, y, w, h, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 97, 105);
  doc.text(sanitizePdfText(label), x + 4, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  if (highlightColor) {
    doc.setTextColor(highlightColor[0], highlightColor[1], highlightColor[2]);
  } else {
    doc.setTextColor(18, 20, 23);
  }
  const lines = doc.splitTextToSize(sanitizePdfText(value || '-'), w - 8);
  doc.text(lines[0] || '-', x + 4, y + 13);
}

function drawSignatures(doc: jsPDF, y: number, labels: string[]) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const usableWidth = pageWidth - 28;
  const gap = 10;
  const sigWidth = (usableWidth - gap * (labels.length - 1)) / labels.length;

  doc.setDrawColor(120, 125, 132);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 97, 105);

  labels.forEach((label, idx) => {
    const x = 14 + idx * (sigWidth + gap);
    doc.line(x, y, x + sigWidth, y);
    const wrapped = doc.splitTextToSize(sanitizePdfText(label), sigWidth);
    doc.text(wrapped, x + sigWidth / 2, y + 5, { align: 'center' });
  });
}

export function downloadSaleVoucherPdf(sale: SaleRecord): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = drawHeader(
    doc,
    'COMPROBANTE DE VENTA',
    `Mes: ${sale.saleMonth}`,
    sale.id,
    sale.timestamp
  );

  // Two-column info grid
  const halfW = (pageWidth - 28 - 6) / 2;
  drawFieldBox(doc, 14, y, halfW, 18, 'Agente Vendedor', sale.salesAgent);
  drawFieldBox(doc, 14 + halfW + 6, y, halfW, 18, 'Bodega / Tienda de Salida', sale.warehouse);
  y += 23;

  drawFieldBox(
    doc,
    14,
    y,
    halfW,
    18,
    'Registrado por',
    sale.createdByEmail || 'Administrador autorizado'
  );
  drawFieldBox(
    doc,
    14 + halfW + 6,
    y,
    halfW,
    18,
    'Monto Total de Venta',
    formatCurrency(sale.totalAmount),
    [21, 128, 61]
  );
  y += 26;

  // Motorcycle Detail Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(18, 20, 23);
  doc.text('Detalle de la Motocicleta Vendida', 14, y);
  y += 4;

  // Table header
  doc.setFillColor(241, 243, 245);
  doc.setDrawColor(210, 214, 220);
  doc.rect(14, y, pageWidth - 28, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 66, 74);
  doc.text('Concepto', 18, y + 6);
  doc.text('Detalle / Especificacion', 74, y + 6);
  y += 9;

  const rows: Array<[string, string]> = [
    ['Motocicleta / Modelo', sale.motorcycleLabel],
    ['# de Motor', sale.sku || 'No especificado'],
    ['Numero de Chasis (VIN)', sale.vin || 'No especificado'],
    ['Color', sale.color || 'No especificado'],
    ['Bodega de Despacho', sale.warehouse],
    ['Cantidad Vendida', `${sale.quantity} ${sale.quantity === 1 ? 'unidad' : 'unidades'}`],
    ['Precio Unitario', formatCurrency(sale.unitPrice)],
    ['Total Cobrado (USD)', formatCurrency(sale.totalAmount)],
  ];

  rows.forEach(([k, v], idx) => {
    const rowH = 9.5;
    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 251);
      doc.rect(14, y, pageWidth - 28, rowH, 'F');
    }
    doc.setDrawColor(225, 228, 232);
    doc.rect(14, y, pageWidth - 28, rowH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(80, 86, 94);
    doc.text(sanitizePdfText(k), 18, y + 6.2);

    doc.setFont('helvetica', idx === rows.length - 1 ? 'bold' : 'normal');
    doc.setTextColor(18, 20, 23);
    doc.text(sanitizePdfText(v), 74, y + 6.2);
    y += rowH;
  });

  y += 8;

  // Notes box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(18, 20, 23);
  doc.text('Notas / Datos del Cliente', 14, y);
  y += 3;
  doc.setFillColor(248, 249, 250);
  doc.setDrawColor(220, 223, 228);
  doc.roundedRect(14, y, pageWidth - 28, 20, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 76, 84);
  const noteLines = doc.splitTextToSize(
    sanitizePdfText(sale.note || 'Sin observaciones adicionales.'),
    pageWidth - 36
  );
  doc.text(noteLines.slice(0, 3), 18, y + 6.5);
  y += 42;

  drawSignatures(doc, Math.max(y, 215), [
    `Agente Vendedor (${sale.salesAgent})`,
    'Administracion / Caja',
    'Recibido Conforme (Cliente)',
  ]);

  const slug = safeFileSlug(sale.vin || sale.motorcycleLabel || sale.id);
  doc.save(`comprobante-venta-${slug}.pdf`);
}

function parseMovementDetails(mov: InventoryMovement): {
  chassis: string;
  route: string;
  extraNote: string;
} {
  const parts = mov.note
    .split('·')
    .map((p) => p.trim())
    .filter(Boolean);

  let chassis = '';
  let route = '';
  const others: string[] = [];

  for (const part of parts) {
    if (!chassis && /^chasis\s+/i.test(part)) {
      chassis = part.replace(/^chasis\s+/i, '').trim();
    } else if (!route && (part.includes('→') || part.includes('->'))) {
      route = part;
    } else {
      others.push(part);
    }
  }

  return {
    chassis: chassis || 'Lote por cantidad',
    route: route || 'Movimiento interno de bodega',
    extraNote: others.join(' · '),
  };
}

export function downloadTransferVoucherPdf(mov: InventoryMovement): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const isTransfer = mov.type === 'Traslado';
  const isDeletion = mov.type === 'Eliminación';
  const parsed = parseMovementDetails(mov);

  let y = drawHeader(
    doc,
    isTransfer
      ? 'COMPROBANTE DE TRASLADO ENTRE BODEGAS'
      : isDeletion
        ? 'COMPROBANTE DE ELIMINACION DE INVENTARIO'
        : `COMPROBANTE DE ${mov.type.toUpperCase()}`,
    `Tipo: ${mov.type}`,
    mov.id,
    mov.timestamp
  );

  const halfW = (pageWidth - 28 - 6) / 2;
  drawFieldBox(
    doc,
    14,
    y,
    halfW,
    18,
    isTransfer
      ? 'Ruta de Traslado (Origen -> Destino)'
      : isDeletion
        ? 'Motivo de Baja'
        : 'Tipo de Movimiento',
    isTransfer ? parsed.route : isDeletion ? 'Salida definitiva de bodega' : mov.type,
    [204, 0, 0]
  );
  drawFieldBox(
    doc,
    14 + halfW + 6,
    y,
    halfW,
    18,
    'Autorizado / Registrado por',
    mov.createdByEmail || 'Administrador autorizado'
  );
  y += 26;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(18, 20, 23);
  doc.text(
    isDeletion ? 'Detalle de la Motocicleta Eliminada' : 'Detalle de la Unidad / Movimiento',
    14,
    y
  );
  y += 4;

  doc.setFillColor(241, 243, 245);
  doc.setDrawColor(210, 214, 220);
  doc.rect(14, y, pageWidth - 28, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 66, 74);
  doc.text('Campo', 18, y + 6);
  doc.text('Informacion Registrada', 74, y + 6);
  y += 9;

  const qtyText = isTransfer
    ? `${Math.abs(mov.delta)} ${Math.abs(mov.delta) === 1 ? 'unidad trasladada' : 'unidades trasladadas'}`
    : isDeletion
      ? `${Math.abs(mov.delta)} ${Math.abs(mov.delta) === 1 ? 'unidad dada de baja' : 'unidades dadas de baja'}`
      : `${mov.delta > 0 ? `+${mov.delta}` : mov.delta} uds.`;

  const rows: Array<[string, string]> = [
    ['Motocicleta / Modelo', mov.motorcycleLabel],
    ['# de Motor', mov.sku || 'No especificado'],
    ['Numero de Chasis (VIN)', parsed.chassis],
    ['Cantidad', qtyText],
    ['Stock en Bodega Origen', `${mov.previousStock} -> ${mov.newStock} uds.`],
    ['Movimiento / Ruta', isTransfer ? parsed.route : mov.type],
  ];

  rows.forEach(([k, v], idx) => {
    const rowH = 9.5;
    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 251);
      doc.rect(14, y, pageWidth - 28, rowH, 'F');
    }
    doc.setDrawColor(225, 228, 232);
    doc.rect(14, y, pageWidth - 28, rowH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(80, 86, 94);
    doc.text(sanitizePdfText(k), 18, y + 6.2);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(18, 20, 23);
    doc.text(sanitizePdfText(v), 74, y + 6.2);
    y += rowH;
  });

  y += 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(18, 20, 23);
  doc.text(
    isDeletion ? 'Comentario / Motivo de Eliminacion' : 'Observaciones / Bitacora Completa',
    14,
    y
  );
  y += 3;
  doc.setFillColor(248, 249, 250);
  doc.setDrawColor(220, 223, 228);
  doc.roundedRect(14, y, pageWidth - 28, 24, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 76, 84);
  const obsText = isDeletion ? mov.note : parsed.extraNote || mov.note || 'Sin observaciones.';
  const noteLines = doc.splitTextToSize(sanitizePdfText(obsText), pageWidth - 36);
  doc.text(noteLines.slice(0, 4), 18, y + 6.5);
  y += 46;

  drawSignatures(
    doc,
    Math.max(y, 215),
    isTransfer
      ? [
          'Entrega (Bodega / Tienda Origen)',
          'Responsable de Traslado',
          'Recibido Conforme (Tienda Destino)',
        ]
      : [
          'Responsable de Bodega',
          'Administracion Honda Occidente',
        ]
  );

  const prefix = isTransfer
    ? 'comprobante-traslado'
    : isDeletion
      ? 'comprobante-eliminacion'
      : 'comprobante-movimiento';
  const slug = safeFileSlug(
    parsed.chassis !== 'Lote por cantidad' ? parsed.chassis : `${mov.sku}-${mov.id.slice(-6)}`
  );
  doc.save(`${prefix}-${slug}.pdf`);
}

export function downloadDeletionVoucherPdf(
  motos: Motorcycle[],
  comment: string,
  deletedByEmail?: string,
  timestampIso?: string
): void {
  if (motos.length === 0) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const dateIso = timestampIso || new Date().toISOString();
  const totalUnits = motos.reduce((sum, m) => sum + Math.max(1, m.stock), 0);
  const folio = `BAJA-${dateIso.slice(0, 10).replace(/-/g, '')}-${String(Date.now()).slice(-4)}`;

  let y = drawHeader(
    doc,
    'COMPROBANTE DE ELIMINACION DE INVENTARIO',
    `${motos.length} ${motos.length === 1 ? 'motocicleta' : 'motocicletas'} · ${totalUnits} uds.`,
    folio,
    dateIso
  );

  const halfW = (pageWidth - 28 - 6) / 2;
  drawFieldBox(
    doc,
    14,
    y,
    halfW,
    18,
    'Total Unidades Dadas de Baja',
    `${totalUnits} ${totalUnits === 1 ? 'unidad' : 'unidades'} (${motos.length} ${motos.length === 1 ? 'registro' : 'registros'})`,
    [204, 0, 0]
  );
  drawFieldBox(
    doc,
    14 + halfW + 6,
    y,
    halfW,
    18,
    'Autorizado / Registrado por',
    deletedByEmail || 'Administrador autorizado'
  );
  y += 24;

  // Prominent Comment Box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(18, 20, 23);
  doc.text('Comentario / Motivo de Eliminacion', 14, y);
  y += 3.5;

  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(239, 154, 154);
  doc.roundedRect(14, y, pageWidth - 28, 22, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(18, 20, 23);
  const commentLines = doc.splitTextToSize(
    sanitizePdfText(comment.trim() || 'Baja definitiva del inventario general.'),
    pageWidth - 36
  );
  doc.text(commentLines.slice(0, 3), 18, y + 6.5);
  y += 29;

  const drawTableHeader = (startY: number): number => {
    doc.setFillColor(241, 243, 245);
    doc.setDrawColor(210, 214, 220);
    doc.rect(14, startY, pageWidth - 28, 8.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(60, 66, 74);
    doc.text('#', 16.5, startY + 5.7);
    doc.text('Motocicleta / Modelo', 23, startY + 5.7);
    doc.text('# Motor', 80, startY + 5.7);
    doc.text('# Chasis (VIN)', 114, startY + 5.7);
    doc.text('Color', 152, startY + 5.7);
    doc.text('Bodega', 173, startY + 5.7);
    doc.text('Uds.', pageWidth - 16.5, startY + 5.7, { align: 'right' });
    return startY + 8.5;
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(18, 20, 23);
  doc.text('Motocicletas Eliminadas del Inventario', 14, y);
  y += 4;
  y = drawTableHeader(y);

  motos.forEach((moto, idx) => {
    if (y > pageHeight - 40) {
      doc.addPage();
      y = 18;
      y = drawTableHeader(y);
    }

    const rowH = 8.5;
    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 251);
      doc.rect(14, y, pageWidth - 28, rowH, 'F');
    }
    doc.setDrawColor(225, 228, 232);
    doc.rect(14, y, pageWidth - 28, rowH, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(80, 86, 94);
    doc.text(String(idx + 1), 16.5, y + 5.6);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(18, 20, 23);
    const labelText =
      doc.splitTextToSize(sanitizePdfText(`${moto.brand} ${moto.model} (${moto.year})`), 54)[0] || '';
    doc.text(labelText, 23, y + 5.6);

    doc.setFont('helvetica', 'normal');
    doc.text(sanitizePdfText(moto.sku || '-').slice(0, 18), 80, y + 5.6);
    doc.text(sanitizePdfText(moto.vin || '-').slice(0, 20), 114, y + 5.6);
    doc.text(sanitizePdfText(moto.color || '-').slice(0, 12), 152, y + 5.6);
    doc.text(sanitizePdfText(moto.location || '-').slice(0, 13), 173, y + 5.6);

    doc.setFont('helvetica', 'bold');
    doc.text(String(moto.stock), pageWidth - 16.5, y + 5.6, { align: 'right' });
    y += rowH;
  });

  if (y > pageHeight - 36) {
    doc.addPage();
    y = 40;
  }

  drawSignatures(doc, Math.max(y + 20, pageHeight - 32), [
    'Responsable de Bodega',
    'Autorizado por Administracion',
    'Auditoria / Control de Inventario',
  ]);

  const slug = safeFileSlug(
    motos.length === 1 ? motos[0].vin || motos[0].sku || motos[0].model : 'lote'
  );
  doc.save(`comprobante-eliminacion-${slug}-${dateIso.slice(0, 10)}.pdf`);
}

export function downloadBatchTransferVoucherPdf(movements: InventoryMovement[]): void {
  if (movements.length === 0) return;
  if (movements.length === 1) {
    downloadTransferVoucherPdf(movements[0]);
    return;
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const usableW = pageWidth - marginX * 2;
  const first = movements[0];
  const parsedList = movements.map((m) => parseMovementDetails(m));
  const totalUnits = movements.reduce((sum, m) => sum + Math.abs(m.delta), 0);

  const uniqueRoutes = Array.from(new Set(parsedList.map((p) => p.route).filter(Boolean)));
  const hasMixedRoutes = uniqueRoutes.length > 1;
  const routeDisplay =
    uniqueRoutes.length <= 1
      ? uniqueRoutes[0] || 'Movimiento interno de bodega'
      : `${uniqueRoutes.length} rutas (${uniqueRoutes.slice(0, 2).join(' / ')}${uniqueRoutes.length > 2 ? '...' : ''})`;

  const uniqueNotes = Array.from(new Set(parsedList.map((p) => p.extraNote).filter(Boolean)));
  const combinedNote = uniqueNotes.join(' · ');

  let y = drawHeader(
    doc,
    'COMPROBANTE DE TRASLADO MULTIPLE',
    `${movements.length} registros - ${totalUnits} uds. (1 hoja)`,
    `LOTE-${first.id.slice(-6).toUpperCase()}`,
    first.timestamp
  );

  // Compact metadata boxes to maximize single-sheet row capacity
  y -= 3;
  const halfW = (usableW - 4) / 2;
  drawFieldBox(
    doc,
    marginX,
    y,
    halfW,
    15,
    'Ruta de Traslado (Origen -> Destino)',
    routeDisplay,
    [204, 0, 0]
  );
  drawFieldBox(
    doc,
    marginX + halfW + 4,
    y,
    halfW,
    15,
    'Autorizado / Registrado por',
    first.createdByEmail || 'Administrador autorizado'
  );
  y += 19;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(18, 20, 23);
  doc.text(`Detalle de Unidades Trasladadas (${movements.length} reg. / ${totalUnits} uds.)`, marginX, y);
  y += 3;

  // Reserve exact space at bottom of page 1 for note (if any) + 3 signatures
  const sigY = pageHeight - 16;
  const noteHeight = combinedNote ? 11 : 0;
  const noteGap = combinedNote ? 5 : 0;
  const maxTableBottomY = sigY - 9 - noteHeight - noteGap;
  const headerH = 6.5;
  const rowsStartY = y + headerH;
  const availableRowsH = Math.max(40, maxTableBottomY - rowsStartY);

  // Use 2 side-by-side columns when > 34 items so even large batches (35-84+ items) stay on 1 sheet
  const useTwoColumns = movements.length > 34;

  if (!useTwoColumns) {
    const rowH = Math.min(7.4, Math.max(4.4, availableRowsH / movements.length));
    const fontSize = rowH >= 6.4 ? 8 : rowH >= 5.3 ? 7.2 : 6.4;
    const textOffsetY = rowH * 0.67;

    const drawSingleTableHeader = (startY: number): number => {
      doc.setFillColor(241, 243, 245);
      doc.setDrawColor(210, 214, 220);
      doc.rect(marginX, startY, usableW, headerH, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(60, 66, 74);
      doc.text('#', marginX + 2, startY + 4.5);
      doc.text('Motocicleta / Modelo', marginX + 9, startY + 4.5);
      if (hasMixedRoutes) {
        doc.text('Chasis (VIN)', marginX + 64, startY + 4.5);
        doc.text('# Motor', marginX + 104, startY + 4.5);
        doc.text('Ruta', marginX + 138, startY + 4.5);
      } else {
        doc.text('Chasis (VIN)', marginX + 76, startY + 4.5);
        doc.text('# Motor', marginX + 126, startY + 4.5);
      }
      doc.text('Cant.', pageWidth - marginX - 2, startY + 4.5, { align: 'right' });
      return startY + headerH;
    };

    y = drawSingleTableHeader(y);

    movements.forEach((mov, idx) => {
      if (y + rowH > pageHeight - 16) {
        doc.addPage();
        y = 14;
        y = drawSingleTableHeader(y);
      }

      const parsed = parsedList[idx];
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 251);
        doc.rect(marginX, y, usableW, rowH, 'F');
      }
      doc.setDrawColor(225, 228, 232);
      doc.rect(marginX, y, usableW, rowH, 'S');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(80, 86, 94);
      doc.text(String(idx + 1), marginX + 2, y + textOffsetY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(18, 20, 23);
      const maxLabelW = hasMixedRoutes ? 52 : 64;
      const labelText = doc.splitTextToSize(sanitizePdfText(mov.motorcycleLabel), maxLabelW)[0] || '';
      doc.text(labelText, marginX + 9, y + textOffsetY);

      doc.setFont('helvetica', 'normal');
      if (hasMixedRoutes) {
        doc.text(sanitizePdfText(parsed.chassis).slice(0, 21), marginX + 64, y + textOffsetY);
        doc.text(sanitizePdfText(mov.sku).slice(0, 17), marginX + 104, y + textOffsetY);
        const shortRoute = doc.splitTextToSize(sanitizePdfText(parsed.route), 36)[0] || '';
        doc.text(shortRoute, marginX + 138, y + textOffsetY);
      } else {
        doc.text(sanitizePdfText(parsed.chassis).slice(0, 24), marginX + 76, y + textOffsetY);
        doc.text(sanitizePdfText(mov.sku).slice(0, 20), marginX + 126, y + textOffsetY);
      }

      doc.setFont('helvetica', 'bold');
      doc.text(`${Math.abs(mov.delta)} ud.`, pageWidth - marginX - 2, y + textOffsetY, { align: 'right' });
      y += rowH;
    });
  } else {
    const colGap = 4;
    const colW = (usableW - colGap) / 2;
    const rowsPerSide = Math.ceil(movements.length / 2);
    const rowH = Math.min(5.2, Math.max(3.8, availableRowsH / rowsPerSide));
    const fontSize = rowH >= 4.6 ? 6.3 : 5.7;
    const textOffsetY = rowH * 0.68;

    const drawHalfHeader = (startX: number, startY: number) => {
      doc.setFillColor(241, 243, 245);
      doc.setDrawColor(210, 214, 220);
      doc.rect(startX, startY, colW, headerH, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(60, 66, 74);
      doc.text('#', startX + 1.5, startY + 4.4);
      doc.text('Modelo', startX + 6.5, startY + 4.4);
      doc.text('Chasis / Motor', startX + 43, startY + 4.4);
      doc.text('Uds.', startX + colW - 1.5, startY + 4.4, { align: 'right' });
    };

    const tableTopY = y;
    drawHalfHeader(marginX, tableTopY);
    drawHalfHeader(marginX + colW + colGap, tableTopY);
    const firstRowY = tableTopY + headerH;

    let maxDrawnY = firstRowY;
    for (let i = 0; i < movements.length; i++) {
      const isRight = i >= rowsPerSide;
      const rowIdx = isRight ? i - rowsPerSide : i;
      const cellX = isRight ? marginX + colW + colGap : marginX;
      const cellY = firstRowY + rowIdx * rowH;

      const mov = movements[i];
      const parsed = parsedList[i];

      if (rowIdx % 2 === 1) {
        doc.setFillColor(250, 250, 251);
        doc.rect(cellX, cellY, colW, rowH, 'F');
      }
      doc.setDrawColor(225, 228, 232);
      doc.rect(cellX, cellY, colW, rowH, 'S');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(80, 86, 94);
      doc.text(String(i + 1), cellX + 1.5, cellY + textOffsetY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(18, 20, 23);
      const modelTxt = doc.splitTextToSize(sanitizePdfText(mov.motorcycleLabel), 35)[0] || '';
      doc.text(modelTxt, cellX + 6.5, cellY + textOffsetY);

      doc.setFont('helvetica', 'normal');
      const idStr =
        parsed.chassis && parsed.chassis !== 'Lote por cantidad'
          ? `${parsed.chassis} / ${mov.sku}`
          : mov.sku;
      const idTxt = doc.splitTextToSize(sanitizePdfText(idStr), 40)[0] || '';
      doc.text(idTxt, cellX + 43, cellY + textOffsetY);

      doc.setFont('helvetica', 'bold');
      doc.text(String(Math.abs(mov.delta)), cellX + colW - 1.5, cellY + textOffsetY, { align: 'right' });

      if (cellY + rowH > maxDrawnY) {
        maxDrawnY = cellY + rowH;
      }
    }
    y = maxDrawnY;
  }

  if (combinedNote) {
    const noteBoxY = Math.min(y + 3, sigY - 9 - noteHeight);
    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(220, 223, 228);
    doc.roundedRect(marginX, noteBoxY, usableW, noteHeight, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(18, 20, 23);
    doc.text('Nota:', marginX + 3, noteBoxY + 4.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(70, 76, 84);
    const noteLines = doc.splitTextToSize(sanitizePdfText(combinedNote), usableW - 18);
    doc.text(noteLines.slice(0, 2), marginX + 13, noteBoxY + 4.5);
  }

  drawSignatures(doc, sigY, [
    'Entrega (Bodega / Tienda Origen)',
    'Responsable de Traslado',
    'Recibido Conforme (Tienda Destino)',
  ]);

  const slug = safeFileSlug(routeDisplay || 'lote');
  doc.save(`comprobante-traslado-multiple-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function downloadWarehouseInventoryPdf(
  warehouse: string,
  motorcycles: Motorcycle[],
  includeFinancials: boolean
): void {
  const isAll = warehouse === 'Todas';
  const filtered = (isAll
    ? [...motorcycles]
    : motorcycles.filter((m) => m.location === warehouse)
  ).sort((a, b) => {
    const whCmp = a.location.localeCompare(b.location);
    if (whCmp !== 0 && isAll) return whCmp;
    const brandCmp = a.brand.localeCompare(b.brand);
    if (brandCmp !== 0) return brandCmp;
    const modelCmp = a.model.localeCompare(b.model);
    if (modelCmp !== 0) return modelCmp;
    return a.vin.localeCompare(b.vin);
  });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const nowIso = new Date().toISOString();

  const totalUnits = filtered.reduce((sum, m) => sum + m.stock, 0);
  const distinctModels = new Set(
    filtered.map((m) => `${m.brand.toLowerCase()}|${m.model.toLowerCase()}|${m.year}`)
  ).size;
  const totalValue = filtered.reduce((sum, m) => sum + m.salePrice * m.stock, 0);
  const availableUnits = filtered
    .filter((m) => m.status === 'En Stock' || m.status === 'Stock Bajo')
    .reduce((sum, m) => sum + m.stock, 0);

  let y = drawHeader(
    doc,
    isAll ? 'INVENTARIO GENERAL DE BODEGAS' : `INVENTARIO DE BODEGA: ${warehouse.toUpperCase()}`,
    `${totalUnits} ${totalUnits === 1 ? 'unidad' : 'unidades'}`,
    `INV-${safeFileSlug(warehouse).toUpperCase()}-${nowIso.slice(0, 10)}`,
    nowIso
  );

  // 3 summary KPI boxes
  const boxGap = 5;
  const boxW = (pageWidth - 28 - boxGap * 2) / 3;
  drawFieldBox(
    doc,
    14,
    y,
    boxW,
    18,
    'Total Unidades en Bodega',
    `${totalUnits} ${totalUnits === 1 ? 'moto' : 'motos'}`,
    [204, 0, 0]
  );
  drawFieldBox(
    doc,
    14 + boxW + boxGap,
    y,
    boxW,
    18,
    'Modelos / Chasis',
    `${distinctModels} modelos · ${filtered.length} reg.`
  );
  if (includeFinancials) {
    drawFieldBox(
      doc,
      14 + (boxW + boxGap) * 2,
      y,
      boxW,
      18,
      'Valor Total Inventario',
      formatCurrency(totalValue),
      [21, 128, 61]
    );
  } else {
    drawFieldBox(
      doc,
      14 + (boxW + boxGap) * 2,
      y,
      boxW,
      18,
      'Disponibles para Entrega',
      `${availableUnits} ${availableUnits === 1 ? 'unidad' : 'unidades'}`
    );
  }
  y += 24;

  const drawTableHeader = (startY: number): number => {
    doc.setFillColor(241, 243, 245);
    doc.setDrawColor(210, 214, 220);
    doc.rect(14, startY, pageWidth - 28, 8.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(60, 66, 74);
    doc.text('#', 16, startY + 5.7);
    doc.text('Modelo (Año)', 22, startY + 5.7);
    doc.text('Color', 63, startY + 5.7);
    doc.text('# Chasis (VIN)', 83, startY + 5.7);
    doc.text('# Motor', 117, startY + 5.7);
    if (isAll) {
      doc.text('Bodega', 144, startY + 5.7);
      doc.text('Uds.', 169, startY + 5.7, { align: 'right' });
      doc.text('Estado', 172, startY + 5.7);
    } else {
      doc.text('Uds.', 151, startY + 5.7, { align: 'right' });
      doc.text('Estado', 155, startY + 5.7);
    }
    if (includeFinancials) {
      doc.text('Precio USD', pageWidth - 16, startY + 5.7, { align: 'right' });
    }
    return startY + 8.5;
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(18, 20, 23);
  doc.text(
    sanitizePdfText(
      isAll
        ? 'Listado Detallado de Unidades por Chasis y # Motor'
        : `Listado de Unidades en Bodega ${warehouse}`
    ),
    14,
    y
  );
  y += 4;
  y = drawTableHeader(y);

  if (filtered.length === 0) {
    doc.setDrawColor(225, 228, 232);
    doc.rect(14, y, pageWidth - 28, 14, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 97, 105);
    doc.text('No hay motocicletas registradas en esta bodega actualmente.', 18, y + 9);
    y += 20;
  } else {
    filtered.forEach((moto, idx) => {
      if (y > pageHeight - 28) {
        doc.addPage();
        y = 16;
        y = drawTableHeader(y);
      }

      const rowH = 8;
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 251);
        doc.rect(14, y, pageWidth - 28, rowH, 'F');
      }
      doc.setDrawColor(225, 228, 232);
      doc.rect(14, y, pageWidth - 28, rowH, 'S');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(90, 97, 105);
      doc.text(String(idx + 1), 16, y + 5.3);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(18, 20, 23);
      const modelLabel = sanitizePdfText(`${moto.brand} ${moto.model} (${moto.year})`);
      doc.text(doc.splitTextToSize(modelLabel, 39)[0] || '', 22, y + 5.3);

      doc.setFont('helvetica', 'normal');
      const colorLabel = sanitizePdfText(moto.color || '-');
      doc.text(doc.splitTextToSize(colorLabel, 18)[0] || '', 63, y + 5.3);

      doc.setFont('helvetica', 'normal');
      doc.text(sanitizePdfText(moto.vin || '-').slice(0, 19), 83, y + 5.3);
      doc.text(sanitizePdfText(moto.sku || '-').slice(0, 15), 117, y + 5.3);

      if (isAll) {
        doc.text(sanitizePdfText(moto.location).slice(0, 12), 144, y + 5.3);
        doc.setFont('helvetica', 'bold');
        doc.text(String(moto.stock), 169, y + 5.3, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.text(sanitizePdfText(moto.status).slice(0, 10), 172, y + 5.3);
      } else {
        doc.setFont('helvetica', 'bold');
        doc.text(String(moto.stock), 151, y + 5.3, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.text(sanitizePdfText(moto.status).slice(0, 15), 155, y + 5.3);
      }

      if (includeFinancials) {
        doc.setFont('helvetica', 'bold');
        doc.text(formatCurrency(moto.salePrice), pageWidth - 16, y + 5.3, { align: 'right' });
      }

      y += rowH;
    });
  }

  // Signatures on last page if space remains, else add page
  if (y > pageHeight - 38) {
    doc.addPage();
    y = 24;
  }
  drawSignatures(doc, Math.max(y + 22, pageHeight - 28), [
    'Control de Inventario / Auditoria',
    isAll ? 'Administracion General' : `Responsable Bodega ${warehouse}`,
  ]);

  // Add page numbers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 125, 132);
    doc.text(
      `Control Honda Occidente · Control de Inventario · Pagina ${p} de ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const slug = safeFileSlug(warehouse === 'Todas' ? 'general' : warehouse);
  doc.save(`inventario-bodega-${slug}-${nowIso.slice(0, 10)}.pdf`);
}

interface AgentAggRow {
  agentName: string;
  units: number;
  amount: number;
  operations: number;
  warehouses: string[];
  sharePercent: number;
  sales: SaleRecord[];
}

function aggregateSalesByAgent(sales: SaleRecord[], totalAmount: number): AgentAggRow[] {
  const map = new Map<
    string,
    {
      agentName: string;
      units: number;
      amount: number;
      operations: number;
      warehouses: Set<string>;
      sales: SaleRecord[];
    }
  >();

  // Pre-seed all 7 official sales agents in fixed order
  for (const preset of PRESET_SALES_AGENTS) {
    map.set(normalizeSalesAgentKey(preset), {
      agentName: preset,
      units: 0,
      amount: 0,
      operations: 0,
      warehouses: new Set<string>(),
      sales: [],
    });
  }

  for (const s of sales) {
    const canonical = resolveCanonicalAgentName(s.salesAgent || 'Otros');
    const key = normalizeSalesAgentKey(canonical);
    const cur = map.get(key) ?? {
      agentName: canonical,
      units: 0,
      amount: 0,
      operations: 0,
      warehouses: new Set<string>(),
      sales: [],
    };
    cur.units += s.quantity;
    cur.amount += s.totalAmount;
    cur.operations += 1;
    if (s.warehouse) cur.warehouses.add(s.warehouse);
    cur.sales.push(s);
    map.set(key, cur);
  }

  return Array.from(map.values()).map((r) => ({
    agentName: r.agentName,
    units: r.units,
    amount: r.amount,
    operations: r.operations,
    warehouses: Array.from(r.warehouses),
    sharePercent: totalAmount > 0 ? Math.round((r.amount / totalAmount) * 100) : 0,
    sales: r.sales,
  }));
}

function renderAgentSheetPages(
  doc: jsPDF,
  opts: {
    agentName: string;
    monthKey: string;
    periodTitle: string;
    agentSales: SaleRecord[];
    monthTotalAmount: number;
    nowIso: string;
  }
): void {
  const { agentName, monthKey, periodTitle, agentSales, monthTotalAmount, nowIso } = opts;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const sortedSales = [...agentSales].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const totalUnits = sortedSales.reduce((sum, s) => sum + s.quantity, 0);
  const totalAmount = sortedSales.reduce((sum, s) => sum + s.totalAmount, 0);
  const sharePercent = monthTotalAmount > 0 ? Math.round((totalAmount / monthTotalAmount) * 100) : 0;
  const warehouses = Array.from(new Set(sortedSales.map((s) => s.warehouse).filter(Boolean)));

  let y = drawHeader(
    doc,
    'REPORTE INDIVIDUAL DE VENDEDOR',
    `Periodo: ${periodTitle}`,
    `VEND-${safeFileSlug(agentName).toUpperCase()}-${monthKey || 'MES'}`,
    nowIso
  );

  // Row 1: Agent & Warehouses
  const halfW = (pageWidth - 28 - 6) / 2;
  drawFieldBox(doc, 14, y, halfW, 18, 'Agente Vendedor', agentName);
  drawFieldBox(
    doc,
    14 + halfW + 6,
    y,
    halfW,
    18,
    'Bodegas de Operacion',
    warehouses.join(', ') || '-'
  );
  y += 22;

  // Row 2: Sumatoria (Unidades, Valor, Participacion)
  const boxGap = 5;
  const boxW = (pageWidth - 28 - boxGap * 2) / 3;
  drawFieldBox(
    doc,
    14,
    y,
    boxW,
    18,
    `Total Unidades (${periodTitle})`,
    `${totalUnits} ${totalUnits === 1 ? 'moto' : 'motos'}`,
    [204, 0, 0]
  );
  drawFieldBox(
    doc,
    14 + boxW + boxGap,
    y,
    boxW,
    18,
    'Sumatoria Valor Vendido',
    formatCurrency(totalAmount),
    [21, 128, 61]
  );
  drawFieldBox(
    doc,
    14 + (boxW + boxGap) * 2,
    y,
    boxW,
    18,
    'Operaciones / Participacion',
    `${sortedSales.length} ventas · ${sharePercent}% del mes`
  );
  y += 24;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(18, 20, 23);
  doc.text(
    sanitizePdfText(`Detalle de Ventas de ${agentName} (${periodTitle})`),
    14,
    y
  );
  y += 4;

  const drawAgentDetailHeader = (startY: number): number => {
    doc.setFillColor(241, 243, 245);
    doc.setDrawColor(210, 214, 220);
    doc.rect(14, startY, pageWidth - 28, 8.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(60, 66, 74);
    doc.text('#', 16, startY + 5.7);
    doc.text('Fecha', 22, startY + 5.7);
    doc.text('Motocicleta / Color', 47, startY + 5.7);
    doc.text('# Chasis / # Motor', 100, startY + 5.7);
    doc.text('Bodega', 137, startY + 5.7);
    doc.text('Uds.', 164, startY + 5.7, { align: 'right' });
    doc.text('P. Unit.', 182, startY + 5.7, { align: 'right' });
    doc.text('Total', pageWidth - 16, startY + 5.7, { align: 'right' });
    return startY + 8.5;
  };

  y = drawAgentDetailHeader(y);

  if (sortedSales.length === 0) {
    doc.setDrawColor(225, 228, 232);
    doc.rect(14, y, pageWidth - 28, 12, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(90, 97, 105);
    doc.text('No se registraron ventas para este vendedor en el periodo.', 18, y + 7.8);
    y += 16;
  } else {
    sortedSales.forEach((sale, idx) => {
      if (y > pageHeight - 30) {
        doc.addPage();
        y = 16;
        y = drawAgentDetailHeader(y);
      }

      const rowH = 10;
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 251);
        doc.rect(14, y, pageWidth - 28, rowH, 'F');
      }
      doc.setDrawColor(225, 228, 232);
      doc.rect(14, y, pageWidth - 28, rowH, 'S');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(90, 97, 105);
      doc.text(String(idx + 1), 16, y + 5.3);
      doc.text(sanitizePdfText(formatDateTime(sale.timestamp)).slice(0, 15), 22, y + 5.3);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(18, 20, 23);
      doc.text(doc.splitTextToSize(sanitizePdfText(sale.motorcycleLabel), 51)[0] || '', 47, y + 4.3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(90, 97, 105);
      const subMoto = `${sale.color || '-'}${sale.note ? ` · ${sale.note}` : ''}`;
      doc.text(doc.splitTextToSize(sanitizePdfText(subMoto), 51)[0] || '', 47, y + 8.2);

      doc.setFontSize(7.2);
      doc.setTextColor(18, 20, 23);
      doc.text(sanitizePdfText(sale.vin || '-').slice(0, 19), 100, y + 4.3);
      doc.setFontSize(6.8);
      doc.setTextColor(90, 97, 105);
      doc.text(sanitizePdfText(`Motor: ${sale.sku || '-'}`).slice(0, 21), 100, y + 8.2);

      doc.setFontSize(7.3);
      doc.setTextColor(18, 20, 23);
      doc.text(sanitizePdfText(sale.warehouse || '-').slice(0, 13), 137, y + 5.3);

      doc.text(String(sale.quantity), 164, y + 5.3, { align: 'right' });
      doc.text(formatCurrency(sale.unitPrice), 182, y + 5.3, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(21, 128, 61);
      doc.text(formatCurrency(sale.totalAmount), pageWidth - 16, y + 5.3, { align: 'right' });

      y += rowH;
    });

    // Total Row for Seller
    if (y > pageHeight - 28) {
      doc.addPage();
      y = 16;
    }
    doc.setFillColor(241, 243, 245);
    doc.setDrawColor(190, 195, 202);
    doc.rect(14, y, pageWidth - 28, 9, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(18, 20, 23);
    doc.text(sanitizePdfText(`SUMATORIA TOTAL · ${agentName.toUpperCase()}`), 22, y + 5.8);
    doc.text(`${totalUnits} ${totalUnits === 1 ? 'ud.' : 'uds.'}`, 164, y + 5.8, { align: 'right' });
    doc.setTextColor(21, 128, 61);
    doc.text(formatCurrency(totalAmount), pageWidth - 16, y + 5.8, { align: 'right' });
    y += 14;
  }

  if (y > pageHeight - 38) {
    doc.addPage();
    y = 24;
  }
  drawSignatures(doc, Math.max(y + 22, pageHeight - 28), [
    `Firma Vendedor (${agentName})`,
    'Administracion / Gerencia',
  ]);
}

export function downloadMonthlySalesReportPdf(
  monthKey: string,
  periodTitle: string,
  sales: SaleRecord[]
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const nowIso = new Date().toISOString();

  const sortedSales = [...sales].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const totalUnits = sortedSales.reduce((sum, s) => sum + s.quantity, 0);
  const totalAmount = sortedSales.reduce((sum, s) => sum + s.totalAmount, 0);
  const agentRows = aggregateSalesByAgent(sortedSales, totalAmount);
  const activeSellersCount = agentRows.filter((r) => r.units > 0).length;

  let y = drawHeader(
    doc,
    'REPORTE MENSUAL DE VENTAS TOTALES',
    `Periodo: ${periodTitle}`,
    `VTA-${monthKey || 'MES'}`,
    nowIso
  );

  // 3 Summary Boxes
  const boxGap = 5;
  const boxW = (pageWidth - 28 - boxGap * 2) / 3;
  drawFieldBox(
    doc,
    14,
    y,
    boxW,
    18,
    `Unidades Vendidas (${periodTitle})`,
    `${totalUnits} ${totalUnits === 1 ? 'moto' : 'motos'}`,
    [204, 0, 0]
  );
  drawFieldBox(
    doc,
    14 + boxW + boxGap,
    y,
    boxW,
    18,
    'Monto Total Vendido',
    formatCurrency(totalAmount),
    [21, 128, 61]
  );
  drawFieldBox(
    doc,
    14 + (boxW + boxGap) * 2,
    y,
    boxW,
    18,
    'Vendedores / Operaciones',
    `${activeSellersCount} activos · ${sortedSales.length} ventas`
  );
  y += 24;

  // Section 1: Sumatoria por Agente Vendedor
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(18, 20, 23);
  doc.text(sanitizePdfText(`Resumen General por Agente Vendedor (${periodTitle})`), 14, y);
  y += 4;

  const drawAgentTableHeader = (startY: number): number => {
    doc.setFillColor(241, 243, 245);
    doc.setDrawColor(210, 214, 220);
    doc.rect(14, startY, pageWidth - 28, 8.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(60, 66, 74);
    doc.text('#', 16, startY + 5.7);
    doc.text('Agente Vendedor', 23, startY + 5.7);
    doc.text('Bodegas', 84, startY + 5.7);
    doc.text('Ops.', 135, startY + 5.7, { align: 'right' });
    doc.text('Unidades', 157, startY + 5.7, { align: 'right' });
    doc.text('Valor Total', 184, startY + 5.7, { align: 'right' });
    doc.text('%', pageWidth - 16, startY + 5.7, { align: 'right' });
    return startY + 8.5;
  };

  y = drawAgentTableHeader(y);

  agentRows.forEach((row, idx) => {
    if (y > pageHeight - 32) {
      doc.addPage();
      y = 16;
      y = drawAgentTableHeader(y);
    }
    const rowH = 8;
    if (idx % 2 === 1) {
      doc.setFillColor(250, 250, 251);
      doc.rect(14, y, pageWidth - 28, rowH, 'F');
    }
    doc.setDrawColor(225, 228, 232);
    doc.rect(14, y, pageWidth - 28, rowH, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(90, 97, 105);
    doc.text(String(idx + 1), 16, y + 5.3);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(18, 20, 23);
    doc.text(doc.splitTextToSize(sanitizePdfText(row.agentName), 58)[0] || '', 23, y + 5.3);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(70, 76, 84);
    doc.text(
      doc.splitTextToSize(sanitizePdfText(row.warehouses.join(', ') || '-'), 42)[0] || '',
      84,
      y + 5.3
    );

    doc.setTextColor(18, 20, 23);
    doc.text(String(row.operations), 135, y + 5.3, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(`${row.units} ${row.units === 1 ? 'ud.' : 'uds.'}`, 157, y + 5.3, { align: 'right' });

    doc.setTextColor(21, 128, 61);
    doc.text(formatCurrency(row.amount), 184, y + 5.3, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(18, 20, 23);
    doc.text(`${row.sharePercent}%`, pageWidth - 16, y + 5.3, { align: 'right' });

    y += rowH;
  });

  // Agent Table Grand Total row
  if (y > pageHeight - 28) {
    doc.addPage();
    y = 16;
  }
  doc.setFillColor(241, 243, 245);
  doc.setDrawColor(190, 195, 202);
  doc.rect(14, y, pageWidth - 28, 8.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(18, 20, 23);
  doc.text('SUMATORIA TOTAL DEL MES', 23, y + 5.6);
  doc.text(String(sortedSales.length), 135, y + 5.6, { align: 'right' });
  doc.text(`${totalUnits} ${totalUnits === 1 ? 'ud.' : 'uds.'}`, 157, y + 5.6, { align: 'right' });
  doc.setTextColor(21, 128, 61);
  doc.text(formatCurrency(totalAmount), 184, y + 5.6, { align: 'right' });
  doc.setTextColor(18, 20, 23);
  doc.text(totalAmount > 0 ? '100%' : '0%', pageWidth - 16, y + 5.6, { align: 'right' });
  y += 14;

  // Section 2: Detalle Completo de Todas las Ventas del Mes
  if (y > pageHeight - 42) {
    doc.addPage();
    y = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(18, 20, 23);
  doc.text(
    sanitizePdfText(`Detalle Completo de Ventas Totales (${sortedSales.length} operaciones)`),
    14,
    y
  );
  y += 4;

  const drawSalesDetailHeader = (startY: number): number => {
    doc.setFillColor(241, 243, 245);
    doc.setDrawColor(210, 214, 220);
    doc.rect(14, startY, pageWidth - 28, 8.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(60, 66, 74);
    doc.text('Fecha', 16, startY + 5.7);
    doc.text('Motocicleta / # Motor', 41, startY + 5.7);
    doc.text('# Chasis (VIN)', 86, startY + 5.7);
    doc.text('Bodega', 117, startY + 5.7);
    doc.text('Vendedor', 140, startY + 5.7);
    doc.text('Uds.', 175, startY + 5.7, { align: 'right' });
    doc.text('Valor', pageWidth - 16, startY + 5.7, { align: 'right' });
    return startY + 8.5;
  };

  y = drawSalesDetailHeader(y);

  if (sortedSales.length === 0) {
    doc.setDrawColor(225, 228, 232);
    doc.rect(14, y, pageWidth - 28, 12, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(90, 97, 105);
    doc.text('Sin operaciones de venta en este periodo.', 18, y + 7.8);
    y += 16;
  } else {
    sortedSales.forEach((sale, idx) => {
      if (y > pageHeight - 30) {
        doc.addPage();
        y = 16;
        y = drawSalesDetailHeader(y);
      }

      const rowH = 10;
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 251);
        doc.rect(14, y, pageWidth - 28, rowH, 'F');
      }
      doc.setDrawColor(225, 228, 232);
      doc.rect(14, y, pageWidth - 28, rowH, 'S');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(90, 97, 105);
      doc.text(sanitizePdfText(formatDateTime(sale.timestamp)).slice(0, 16), 16, y + 4.3);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(18, 20, 23);
      doc.text(doc.splitTextToSize(sanitizePdfText(sale.motorcycleLabel), 43)[0] || '', 41, y + 4.3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(90, 97, 105);
      doc.text(
        doc.splitTextToSize(
          sanitizePdfText(`Motor: ${sale.sku || '-'}${sale.color ? ` · ${sale.color}` : ''}`),
          43
        )[0] || '',
        41,
        y + 8.2
      );

      doc.setFontSize(7.3);
      doc.setTextColor(18, 20, 23);
      doc.text(sanitizePdfText(sale.vin || '-').slice(0, 18), 86, y + 4.5);
      doc.text(sanitizePdfText(sale.warehouse || '-').slice(0, 13), 117, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.text(
        doc.splitTextToSize(sanitizePdfText(resolveCanonicalAgentName(sale.salesAgent)), 28)[0] ||
          '',
        140,
        y + 4.5
      );
      if (sale.note) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.7);
        doc.setTextColor(90, 97, 105);
        doc.text(doc.splitTextToSize(sanitizePdfText(sale.note), 28)[0] || '', 140, y + 8.2);
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(18, 20, 23);
      doc.text(String(sale.quantity), 175, y + 5.5, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(21, 128, 61);
      doc.text(formatCurrency(sale.totalAmount), pageWidth - 16, y + 5.5, { align: 'right' });

      y += rowH;
    });
  }

  if (y > pageHeight - 38) {
    doc.addPage();
    y = 24;
  }
  drawSignatures(doc, Math.max(y + 22, pageHeight - 28), [
    'Administracion / Gerencia',
    'Control de Inventario / Caja',
  ]);

  // Separate independent page(s) for EACH sales agent
  for (const agent of agentRows) {
    doc.addPage();
    renderAgentSheetPages(doc, {
      agentName: agent.agentName,
      monthKey,
      periodTitle,
      agentSales: agent.sales,
      monthTotalAmount: totalAmount,
      nowIso,
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 125, 132);
    doc.text(
      sanitizePdfText(
        `Control Honda Occidente · Reporte de Ventas (${periodTitle}) · Pagina ${p} de ${totalPages}`
      ),
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  doc.save(`reporte-ventas-mensual-${safeFileSlug(monthKey || nowIso.slice(0, 7))}.pdf`);
}

export function downloadAgentMonthlySalesPdf(
  agentName: string,
  monthKey: string,
  periodTitle: string,
  agentSales: SaleRecord[],
  monthTotalAmount: number
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const nowIso = new Date().toISOString();

  renderAgentSheetPages(doc, {
    agentName,
    monthKey,
    periodTitle,
    agentSales,
    monthTotalAmount,
    nowIso,
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 125, 132);
    doc.text(
      sanitizePdfText(
        `Control Honda Occidente · Reporte Individual (${agentName}) · Pagina ${p} de ${totalPages}`
      ),
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  doc.save(
    `reporte-vendedor-${safeFileSlug(agentName)}-${safeFileSlug(monthKey || nowIso.slice(0, 7))}.pdf`
  );
}


