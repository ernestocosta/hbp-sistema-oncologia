import { jsPDF } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import * as XLSX from 'xlsx';

type RGB = [number, number, number];

// Identidade BP (mesmas cores do sistema)
const BP_GREEN: RGB = [78, 125, 50]; // #4E7D32
const BP_GREEN_DARK: RGB = [52, 86, 32]; // #345620
const BP_GREEN_SOFT: RGB = [244, 247, 241]; // #F4F7F1
const BP_GREEN_LINE: RGB = [219, 229, 211]; // #DBE5D3
const ON_GREEN_SOFT: RGB = [222, 234, 214]; // texto secundário sobre o verde
const INK: RGB = [31, 41, 55];
const BODY: RGB = [55, 65, 81];
const MUTED: RGB = [107, 114, 128];
const LINE: RGB = [226, 231, 236];

const AREA_COLOR: Record<string, RGB> = {
  Onco: [2, 82, 91],
  Oncologia: [2, 82, 91],
  Hemato: [126, 28, 52],
  Hematologia: [126, 28, 52],
  Outras: [63, 74, 87],
};

const INSTITUTION = 'Beneficente Portuguesa do Pará';
const LOGO_URL = '/logo-beneficente.png';

export interface ReportSummaryItem {
  label: string;
  value: number | string;
  hint?: string;
}

export interface ReportParam {
  label: string;
  value: string;
}

export interface ReportColumn {
  header: string;
  /** largura em mm; omitido = automática */
  width?: number;
  align?: 'left' | 'center' | 'right';
  /** tipo de destaque da célula */
  kind?: 'area' | 'status' | 'strong';
}

export interface ReportPdfOptions {
  /** ex.: "Pacientes ativos — Hematologia" */
  title: string;
  /** quem emitiu (nome do usuário logado) */
  issuedBy?: string | null;
  params: ReportParam[];
  summary: ReportSummaryItem[];
  columns: ReportColumn[];
  rows: (string | number)[][];
  fileName: string;
}

function fmtNow() {
  const d = new Date();
  const date = d.toLocaleDateString('pt-BR');
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${date} às ${time}`;
}

// ---------- Logo oficial (branco), recortado das margens transparentes ----------
let logoPromise: Promise<{ data: string; ratio: number } | null> | null = null;

function loadLogo() {
  if (!logoPromise) {
    logoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0);
          const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
          let minX = width, minY = height, maxX = -1, maxY = -1;
          for (let y = 0; y < height; y += 2) {
            for (let x = 0; x < width; x += 2) {
              if (data[(y * width + x) * 4 + 3] > 16) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX < 0) return resolve(null);
          const w = maxX - minX + 2;
          const h = maxY - minY + 2;
          const out = document.createElement('canvas');
          out.width = w;
          out.height = h;
          out.getContext('2d')?.drawImage(c, minX, minY, w, h, 0, 0, w, h);
          resolve({ data: out.toDataURL('image/png'), ratio: w / h });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = LOGO_URL;
    });
  }
  return logoPromise;
}

/**
 * PDF A4 paisagem na identidade BP: faixa verde com logo, título, emissão,
 * parâmetros do relatório, resumo, tabela, campo de conferência e rodapé
 * paginado com aviso de dados sensíveis.
 */
export async function exportReportPdf(opts: ReportPdfOptions) {
  const logo = await loadLogo();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 12;
  const contentW = pageW - M * 2;
  const issuedAt = fmtNow();

  function drawLogo(x: number, y: number, h: number) {
    if (logo) {
      doc.addImage(logo.data, 'PNG', x, y, h * logo.ratio, h);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(h * 2);
      doc.setTextColor(255, 255, 255);
      doc.text('BP', x, y + h * 0.8);
    }
  }

  // ---------- Faixa institucional ----------
  const bandH = 24;
  doc.setFillColor(...BP_GREEN);
  doc.rect(0, 0, pageW, bandH, 'F');
  drawLogo(M, 6, 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('ONCOLOGIA  ·  ENFERMAGEM', pageW - M, 11, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...ON_GREEN_SOFT);
  doc.text('Relatório de acompanhamento de pacientes', pageW - M, 16.5, { align: 'right' });

  // ---------- Título e emissão ----------
  let y = bandH + 11;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...INK);
  doc.text(opts.title, M, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`Sistema Oncologia  ·  ${INSTITUTION}`, M, y + 5.5);

  doc.setFontSize(8.5);
  doc.text(`Emitido em ${issuedAt}`, pageW - M, y - 0.5, { align: 'right' });
  if (opts.issuedBy) doc.text(`Emitido por ${opts.issuedBy}`, pageW - M, y + 5, { align: 'right' });
  y += 11;

  // ---------- Parâmetros ----------
  const cols = 4;
  const cellW = (contentW - 8) / cols;
  const rowsN = Math.ceil(opts.params.length / cols);
  doc.setFontSize(8.5);
  const valueLines = opts.params.map((p) => (doc.splitTextToSize(p.value || 'Todos', cellW - 4) as string[]).slice(0, 2));
  const rowHeights = Array.from({ length: rowsN }, (_, r) =>
    Math.max(...valueLines.slice(r * cols, r * cols + cols).map((l) => 8 + l.length * 3.8)),
  );
  const boxH = 6 + rowHeights.reduce((a, b) => a + b, 0) + 1;
  doc.setDrawColor(...BP_GREEN_LINE);
  doc.setFillColor(...BP_GREEN_SOFT);
  doc.roundedRect(M, y, contentW, boxH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...BP_GREEN_DARK);
  doc.text('PARÂMETROS DO RELATÓRIO', M + 4, y + 5);

  let ry = y + 7;
  for (let r = 0; r < rowsN; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const p = opts.params[i];
      if (!p) continue;
      const x = M + 4 + c * cellW;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...MUTED);
      doc.text(p.label.toUpperCase(), x, ry + 3.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(valueLines[i], x, ry + 7.6);
    }
    ry += rowHeights[r];
  }
  y += boxH + 5;

  // ---------- Resumo ----------
  const gap = 4;
  const n = opts.summary.length;
  const sumW = (contentW - gap * (n - 1)) / n;
  const sumH = 16;
  opts.summary.forEach((s, i) => {
    const x = M + i * (sumW + gap);
    doc.setDrawColor(...LINE);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, sumW, sumH, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(s.label.toUpperCase(), x + 4, y + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...BP_GREEN_DARK);
    const valueText = String(s.value);
    doc.text(valueText, x + 4, y + 12.4);

    if (s.hint) {
      const vw = doc.getTextWidth(valueText);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      const hint = doc.splitTextToSize(s.hint, sumW - vw - 11)[0] as string;
      doc.text(hint, x + 4 + vw + 2.5, y + 12.4);
    }
  });
  y += sumH + 6;

  // ---------- Tabela ----------
  const columnStyles: Record<number, Record<string, unknown>> = {};
  opts.columns.forEach((c, i) => {
    columnStyles[i] = {
      ...(c.width ? { cellWidth: c.width } : {}),
      halign: c.align ?? 'left',
      ...(c.kind === 'strong' ? { fontStyle: 'bold', textColor: INK } : {}),
    };
  });

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, top: 20, bottom: 16 },
    head: [opts.columns.map((c) => c.header)],
    body: opts.rows,
    theme: 'plain',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.4, bottom: 2.4, left: 2.5, right: 2.5 },
      textColor: BODY,
      lineColor: LINE,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: BP_GREEN,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: { top: 2.8, bottom: 2.8, left: 2.5, right: 2.5 },
    },
    alternateRowStyles: { fillColor: BP_GREEN_SOFT },
    bodyStyles: { lineWidth: { bottom: 0.15 } },
    columnStyles,
    didParseCell: (data: CellHookData) => {
      if (data.section !== 'body') return;
      const col = opts.columns[data.column.index];
      const text = String(data.cell.raw ?? '');
      if (col?.kind === 'area') {
        const first = text.split(',')[0].trim();
        if (AREA_COLOR[first]) {
          data.cell.styles.textColor = AREA_COLOR[first];
          data.cell.styles.fontStyle = 'bold';
        }
      }
      if (col?.kind === 'status' && text.startsWith('Início')) {
        data.cell.styles.textColor = BP_GREEN_DARK;
        data.cell.styles.fontStyle = 'bold';
      }
    },
    didDrawPage: () => {
      const page = doc.getCurrentPageInfo().pageNumber;
      // Faixa reduzida nas páginas seguintes
      if (page > 1) {
        doc.setFillColor(...BP_GREEN);
        doc.rect(0, 0, pageW, 13, 'F');
        drawLogo(M, 3, 7);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(255, 255, 255);
        doc.text(opts.title, pageW - M, 8.2, { align: 'right' });
      }
      // Rodapé
      doc.setDrawColor(...BP_GREEN_LINE);
      doc.setLineWidth(0.3);
      doc.line(M, pageH - 11, pageW - M, pageH - 11);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...MUTED);
      doc.text(
        `${INSTITUTION}  ·  Sistema Oncologia  ·  Documento de uso interno com dados de pacientes (LGPD)`,
        M,
        pageH - 6.5,
      );
      doc.text(`Emitido em ${issuedAt}   |   Página ${page} de {total}`, pageW - M, pageH - 6.5, { align: 'right' });
    },
  });

  // ---------- Conferência ----------
  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  let sy = lastY + 16;
  if (sy + 12 > pageH - 16) {
    doc.addPage();
    sy = 40;
    // a página nova não passa pelo didDrawPage: desenha faixa e rodapé
    doc.setFillColor(...BP_GREEN);
    doc.rect(0, 0, pageW, 13, 'F');
    drawLogo(M, 3, 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(opts.title, pageW - M, 8.2, { align: 'right' });
    doc.setDrawColor(...BP_GREEN_LINE);
    doc.line(M, pageH - 11, pageW - M, pageH - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    doc.text(
      `${INSTITUTION}  ·  Sistema Oncologia  ·  Documento de uso interno com dados de pacientes (LGPD)`,
      M,
      pageH - 6.5,
    );
    doc.text(`Emitido em ${issuedAt}   |   Página ${doc.getNumberOfPages()} de {total}`, pageW - M, pageH - 6.5, {
      align: 'right',
    });
  }
  const sigW = 80;
  const sigs = ['Responsável pela emissão', 'Conferência — Enfermagem Oncologia'];
  doc.setDrawColor(...MUTED);
  doc.setLineWidth(0.25);
  sigs.forEach((label, i) => {
    const x = M + i * (sigW + 24);
    doc.line(x, sy, x + sigW, sy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(label, x, sy + 4);
  });
  const dx = M + 2 * (sigW + 24);
  doc.line(dx, sy, dx + 40, sy);
  doc.text('Data', dx, sy + 4);

  doc.putTotalPages('{total}');
  doc.save(`${opts.fileName}.pdf`);
}

export interface ReportXlsxOptions {
  sheetName: string;
  rows: Record<string, string | number>[];
  /** largura de cada coluna em caracteres, na ordem das chaves */
  widths?: number[];
  fileName: string;
}

/** Planilha com larguras de coluna e filtro automático no cabeçalho. */
export function exportReportXlsx(opts: ReportXlsxOptions) {
  const ws = XLSX.utils.json_to_sheet(opts.rows);
  const keys = opts.rows.length > 0 ? Object.keys(opts.rows[0]) : [];
  ws['!cols'] = keys.map((k, i) => ({
    wch:
      opts.widths?.[i] ??
      Math.min(50, Math.max(k.length + 2, ...opts.rows.slice(0, 300).map((r) => String(r[k] ?? '').length + 1))),
  }));
  if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, opts.sheetName);
  XLSX.writeFile(wb, `${opts.fileName}.xlsx`);
}
