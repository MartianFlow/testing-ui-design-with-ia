import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Finding, Recommendation, AuditResult } from '../types/index.js';

const COLORS = {
    primary: [0, 67, 169] as [number, number, number],
    primaryDark: [0, 49, 126] as [number, number, number],
    textDark: [33, 33, 33] as [number, number, number],
    textSecondary: [100, 100, 100] as [number, number, number],
    passGreen: [25, 133, 0] as [number, number, number],
    failRed: [201, 71, 64] as [number, number, number],
    warningOrange: [177, 92, 0] as [number, number, number],
    bgLight: [246, 250, 255] as [number, number, number],
    bgGray: [242, 242, 242] as [number, number, number],
    white: [255, 255, 255] as [number, number, number],
    divider: [212, 229, 248] as [number, number, number],
    figmaAccent: [162, 89, 255] as [number, number, number],
    dsAccent: [0, 128, 128] as [number, number, number],
};

export async function generatePDFReport(
    auditResult: AuditResult,
    outputPath: string,
    mode: 'figma' | 'design-system'
) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as any;
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const margin = 14;

    const { findings, recommendations } = auditResult;

    const figmaFindings = findings.filter(f => f.source === 'figma');
    const dsFindings = findings.filter(f => f.source === 'design-system' || !f.source);
    const hasFigma = figmaFindings.length > 0;
    const hasDS = dsFindings.length > 0;

    // ═══════════════════════════════════════
    // PORTADA
    // ═══════════════════════════════════════
    drawCoverPage(doc, pageWidth, pageHeight, mode, findings, figmaFindings, dsFindings);

    // ═══════════════════════════════════════
    // RESUMEN EJECUTIVO
    // ═══════════════════════════════════════
    doc.addPage();
    let y = drawSectionTitle(doc, 'Resumen Ejecutivo', margin, 20);

    // Resumen global
    const total = findings.length;
    const passed = findings.filter(f => f.status === 'PASS').length;
    const failed = findings.filter(f => f.status === 'FAIL').length;
    const complianceRate = total > 0 ? ((passed / total) * 100).toFixed(1) : '0';

    autoTable(doc, {
        startY: y + 2,
        head: [['Fuente', 'Propiedades Evaluadas', 'PASS', 'FAIL', '% Cumplimiento']],
        body: [
            ...(hasFigma ? [[
                'Figma vs DOM',
                figmaFindings.length.toString(),
                figmaFindings.filter(f => f.status === 'PASS').length.toString(),
                figmaFindings.filter(f => f.status === 'FAIL').length.toString(),
                figmaFindings.length > 0 ? ((figmaFindings.filter(f => f.status === 'PASS').length / figmaFindings.length) * 100).toFixed(1) + '%' : 'N/A',
            ]] : []),
            ...(hasDS ? [[
                'Design System Tokens',
                dsFindings.length.toString(),
                dsFindings.filter(f => f.status === 'PASS').length.toString(),
                dsFindings.filter(f => f.status === 'FAIL').length.toString(),
                dsFindings.length > 0 ? ((dsFindings.filter(f => f.status === 'PASS').length / dsFindings.length) * 100).toFixed(1) + '%' : 'N/A',
            ]] : []),
            [
                'TOTAL COMBINADO',
                total.toString(),
                passed.toString(),
                failed.toString(),
                `${complianceRate}%`,
            ],
        ],
        theme: 'grid',
        headStyles: { fillColor: COLORS.primary, textColor: COLORS.white, fontSize: 9, fontStyle: 'bold', halign: 'center' },
        bodyStyles: { halign: 'center', fontSize: 9 },
        columnStyles: {
            0: { halign: 'left', fontStyle: 'bold' },
            2: { textColor: COLORS.passGreen },
            3: { textColor: COLORS.failRed },
            4: { textColor: COLORS.primary },
        },
        margin: { left: margin, right: margin },
    });

    y = (doc as any).lastAutoTable.finalY + 10;

    // Desglose por propiedad CSS (todas las fuentes combinadas)
    y = drawSectionSubtitle(doc, 'Desglose por Propiedad CSS', margin, y);
    const propertyGroups = groupByProperty(findings);
    const summaryBody = Object.entries(propertyGroups).map(([prop, items]) => {
        const p = items.filter(f => f.status === 'PASS').length;
        const fl = items.filter(f => f.status === 'FAIL').length;
        const rate = items.length > 0 ? ((p / items.length) * 100).toFixed(1) : '0';
        return [prop, items.length.toString(), p.toString(), fl.toString(), `${rate}%`];
    });

    autoTable(doc, {
        startY: y + 2,
        head: [['Propiedad', 'Total', 'PASS', 'FAIL', '% Cumplimiento']],
        body: summaryBody,
        theme: 'striped',
        headStyles: { fillColor: COLORS.primaryDark, textColor: COLORS.white, fontSize: 9, halign: 'center' },
        bodyStyles: { fontSize: 9, halign: 'center' },
        alternateRowStyles: { fillColor: COLORS.bgLight },
        margin: { left: margin, right: margin },
    });

    // ═══════════════════════════════════════
    // SECCIÓN FIGMA vs DOM
    // ═══════════════════════════════════════
    if (hasFigma) {
        doc.addPage();
        y = drawSectionTitle(doc, 'Comparacion Figma vs DOM', margin, 20);

        // Nota explicativa
        doc.setFontSize(8);
        doc.setTextColor(...COLORS.textSecondary);
        const noteLines = doc.splitTextToSize(
            'Esta seccion compara las propiedades CSS especificadas en el diseno de Figma contra los valores reales extraidos del DOM. Cada elemento fue matcheado automaticamente por texto, componente SP o propiedades similares.',
            pageWidth - margin * 2
        );
        doc.text(noteLines, margin, y);
        y += noteLines.length * 3.5 + 6;

        y = renderFindingsByComponent(doc, figmaFindings, margin, y, pageWidth, pageHeight, COLORS.figmaAccent, 'Figma');
    }

    // ═══════════════════════════════════════
    // SECCIÓN DESIGN SYSTEM TOKENS
    // ═══════════════════════════════════════
    if (hasDS) {
        doc.addPage();
        y = drawSectionTitle(doc, 'Validacion de Tokens del Design System', margin, 20);

        doc.setFontSize(8);
        doc.setTextColor(...COLORS.textSecondary);
        const noteLines = doc.splitTextToSize(
            'Esta seccion valida que cada propiedad CSS del DOM utilice tokens oficiales del Sherpa Design System. Se verifican: colores (paletas), tipografia (familias y escalas), espaciado, border-radius y border-width.',
            pageWidth - margin * 2
        );
        doc.text(noteLines, margin, y);
        y += noteLines.length * 3.5 + 6;

        y = renderFindingsByComponent(doc, dsFindings, margin, y, pageWidth, pageHeight, COLORS.dsAccent, 'DS');
    }

    // ═══════════════════════════════════════
    // SECCIÓN RECOMENDACIONES
    // ═══════════════════════════════════════
    if (recommendations && recommendations.length > 0) {
        doc.addPage();
        y = drawSectionTitle(doc, 'Recomendaciones de Mejora', margin, 20);

        const byPriority: Record<string, Recommendation[]> = { alta: [], media: [], baja: [] };
        for (const rec of recommendations) {
            const p = rec.priority?.toLowerCase() || 'media';
            if (byPriority[p]) {
                byPriority[p].push(rec);
            } else {
                byPriority['media'].push(rec);
            }
        }

        const priorityConfig: Record<string, { label: string; color: [number, number, number] }> = {
            alta: { label: 'PRIORIDAD ALTA', color: COLORS.failRed },
            media: { label: 'PRIORIDAD MEDIA', color: COLORS.warningOrange },
            baja: { label: 'PRIORIDAD BAJA', color: COLORS.primary },
        };

        for (const [priority, recs] of Object.entries(byPriority)) {
            if (recs.length === 0) continue;
            const config = priorityConfig[priority];

            if (y + 30 > pageHeight - 25) { doc.addPage(); y = 20; }

            doc.setFillColor(...config.color);
            doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');
            doc.setFontSize(10);
            doc.setTextColor(...COLORS.white);
            doc.text(config.label, margin + 3, y + 5);
            y += 9;

            for (const rec of recs) {
                if (y + 25 > pageHeight - 25) { doc.addPage(); y = 20; }

                doc.setFillColor(...COLORS.bgGray);
                const catText = rec.category || 'General';
                const catWidth = doc.getStringUnitWidth(catText) * 7 + 6;
                doc.roundedRect(margin, y, catWidth, 5, 1, 1, 'F');
                doc.setFontSize(7);
                doc.setTextColor(...config.color);
                doc.text(catText, margin + 3, y + 3.5);

                doc.setFontSize(10);
                doc.setTextColor(...COLORS.textDark);
                doc.text(rec.title, margin + catWidth + 3, y + 3.5);
                y += 7;

                doc.setFontSize(8);
                doc.setTextColor(...COLORS.textSecondary);
                const descLines = doc.splitTextToSize(rec.description, pageWidth - margin * 2 - 4);
                doc.text(descLines, margin + 2, y);
                y += descLines.length * 3.5 + 4;

                doc.setDrawColor(...COLORS.divider);
                doc.setLineWidth(0.3);
                doc.line(margin, y, pageWidth - margin, y);
                y += 4;
            }
        }
    }

    // ═══════════════════════════════════════
    // FOOTER
    // ═══════════════════════════════════════
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setDrawColor(...COLORS.divider);
        doc.setLineWidth(0.5);
        doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);
        doc.setFontSize(7);
        doc.setTextColor(...COLORS.textSecondary);
        doc.text('Generado por UI Design Audit (IA)', margin, pageHeight - 10);
        doc.text(`Pagina ${i} de ${pageCount}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
    }

    doc.save(outputPath);
    console.log(`Reporte PDF generado exitosamente en: ${outputPath}`);
}

// ═══════════════════════════════════════
// RENDER FINDINGS BY COMPONENT (reutilizable para ambas secciones)
// ═══════════════════════════════════════
function renderFindingsByComponent(
    doc: any,
    findings: Finding[],
    margin: number,
    startY: number,
    pageWidth: number,
    pageHeight: number,
    accentColor: [number, number, number],
    sourceLabel: string
): number {
    let y = startY;
    const elementGroups = groupByElement(findings);

    // Resumen por componente
    const elementSummaryBody = Object.entries(elementGroups).map(([name, items]) => {
        const p = items.filter(f => f.status === 'PASS').length;
        const fl = items.filter(f => f.status === 'FAIL').length;
        const rate = items.length > 0 ? ((p / items.length) * 100).toFixed(1) : '0';
        return [name, items.length.toString(), p.toString(), fl.toString(), `${rate}%`];
    });

    autoTable(doc, {
        startY: y,
        head: [['Componente', 'Props.', 'PASS', 'FAIL', '% Cumpl.']],
        body: elementSummaryBody,
        theme: 'striped',
        headStyles: { fillColor: accentColor, textColor: COLORS.white, fontSize: 8, halign: 'center' },
        bodyStyles: { fontSize: 7.5, halign: 'center' },
        columnStyles: { 0: { halign: 'left', cellWidth: 65 } },
        alternateRowStyles: { fillColor: COLORS.bgLight },
        margin: { left: margin, right: margin },
    });

    y = (doc as any).lastAutoTable.finalY + 10;

    // Detalle por componente
    if (y + 15 > pageHeight - 25) { doc.addPage(); y = 20; }
    y = drawSectionSubtitle(doc, `Detalle ${sourceLabel} por Componente`, margin, y);

    for (const [elementName, elementFindings] of Object.entries(elementGroups)) {
        const tableHeight = estimateTableHeight(elementFindings.length);

        if (y + tableHeight + 20 > pageHeight - 25) {
            doc.addPage();
            y = 20;
        }

        const elemPassed = elementFindings.filter(f => f.status === 'PASS').length;
        const elemFailed = elementFindings.filter(f => f.status === 'FAIL').length;
        const elemRate = elementFindings.length > 0
            ? ((elemPassed / elementFindings.length) * 100).toFixed(0)
            : '0';

        // Section bar
        doc.setFillColor(...accentColor);
        doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
        doc.setFontSize(9);
        doc.setTextColor(...COLORS.white);
        const displayName = elementName.length > 70 ? elementName.substring(0, 67) + '...' : elementName;
        doc.text(displayName, margin + 3, y + 5.5);

        // Badge
        const badgeText = `${elemRate}% (${elemPassed}P / ${elemFailed}F)`;
        const badgeWidth = doc.getTextWidth(badgeText) + 6;
        doc.setFillColor(...COLORS.white);
        doc.roundedRect(pageWidth - margin - badgeWidth - 2, y + 1, badgeWidth, 6, 1, 1, 'F');
        doc.setFontSize(8);
        const badgeColor = elemFailed > 0 ? COLORS.failRed : COLORS.passGreen;
        doc.setTextColor(...badgeColor);
        doc.text(badgeText, pageWidth - margin - badgeWidth + 1, y + 5);

        y += 10;

        const tableBody = elementFindings.map(f => [
            f.property,
            f.expected,
            f.actual,
            {
                content: f.status,
                styles: {
                    textColor: f.status === 'FAIL' ? COLORS.failRed : COLORS.passGreen,
                    fontStyle: 'bold',
                } as any,
            },
            f.comment || '',
        ]);

        autoTable(doc, {
            startY: y,
            head: [['Propiedad', 'Esperado', 'Actual (DOM)', 'Estado', 'Observacion']],
            body: tableBody,
            theme: 'grid',
            headStyles: {
                fillColor: COLORS.bgLight,
                textColor: COLORS.textDark,
                fontSize: 7.5,
                fontStyle: 'bold',
            },
            bodyStyles: { fontSize: 7, overflow: 'linebreak', cellPadding: 1.5 },
            columnStyles: {
                0: { cellWidth: 22, fontStyle: 'bold' },
                1: { cellWidth: 38 },
                2: { cellWidth: 32 },
                3: { cellWidth: 14, halign: 'center' },
                4: { cellWidth: 'auto' },
            },
            alternateRowStyles: { fillColor: [252, 252, 255] },
            margin: { left: margin, right: margin },
            didParseCell: (data: any) => {
                if (data.section === 'body' && data.row.raw) {
                    const statusCell = data.row.raw[3];
                    const status = typeof statusCell === 'object' ? statusCell.content : statusCell;
                    if (status === 'FAIL') {
                        data.cell.styles.fillColor = [255, 231, 230];
                    }
                }
            },
        });

        y = (doc as any).lastAutoTable.finalY + 8;
    }

    return y;
}

// ═══════════════════════════════════════
// FUNCIONES AUXILIARES
// ═══════════════════════════════════════

function drawCoverPage(
    doc: any,
    pageWidth: number,
    pageHeight: number,
    mode: 'figma' | 'design-system',
    findings: Finding[],
    figmaFindings: Finding[],
    dsFindings: Finding[]
) {
    const margin = 14;
    const total = findings.length;
    const passed = findings.filter(f => f.status === 'PASS').length;
    const failed = findings.filter(f => f.status === 'FAIL').length;
    const rate = total > 0 ? ((passed / total) * 100).toFixed(1) : '0';

    // Top bar
    doc.setFillColor(...COLORS.primary);
    doc.rect(0, 0, pageWidth, 45, 'F');

    doc.setFontSize(26);
    doc.setTextColor(...COLORS.white);
    doc.text('Reporte de Auditoria', margin, 22);
    doc.setFontSize(16);
    doc.text('de Diseno UI/UX con IA', margin, 32);

    const modeLabel = mode === 'figma'
        ? 'Combinado (Figma + Design System)'
        : 'Design System (Tokens)';

    doc.setFontSize(11);
    doc.setTextColor(...COLORS.textDark);

    let y = 60;
    const infoItems = [
        ['Modo de Comparacion:', modeLabel],
        ['Fecha de Generacion:', new Date().toLocaleString()],
        ['Total Propiedades Evaluadas:', total.toString()],
        ['Resultado Global:', `${rate}% de cumplimiento`],
    ];

    if (figmaFindings.length > 0) {
        const fp = figmaFindings.filter(f => f.status === 'PASS').length;
        const ff = figmaFindings.filter(f => f.status === 'FAIL').length;
        const fr = ((fp / figmaFindings.length) * 100).toFixed(1);
        infoItems.push(['Figma vs DOM:', `${figmaFindings.length} props (${fp} PASS, ${ff} FAIL, ${fr}%)`]);
    }
    if (dsFindings.length > 0) {
        const dp = dsFindings.filter(f => f.status === 'PASS').length;
        const df = dsFindings.filter(f => f.status === 'FAIL').length;
        const dr = ((dp / dsFindings.length) * 100).toFixed(1);
        infoItems.push(['Design System:', `${dsFindings.length} props (${dp} PASS, ${df} FAIL, ${dr}%)`]);
    }

    for (const [label, value] of infoItems) {
        doc.setFontSize(10);
        doc.setTextColor(...COLORS.textSecondary);
        doc.text(label, margin, y);
        doc.setFontSize(11);
        doc.setTextColor(...COLORS.textDark);
        doc.text(value, margin + 55, y);
        y += 8;
    }

    // Compliance bar
    y += 10;
    doc.setFontSize(12);
    doc.setTextColor(...COLORS.textDark);
    doc.text('Indice de Cumplimiento Global', margin, y);
    y += 5;

    const barWidth = pageWidth - margin * 2;
    const barHeight = 10;
    const passWidth = (passed / Math.max(total, 1)) * barWidth;

    doc.setFillColor(...COLORS.bgGray);
    doc.roundedRect(margin, y, barWidth, barHeight, 2, 2, 'F');
    if (passWidth > 0) {
        doc.setFillColor(...COLORS.passGreen);
        doc.roundedRect(margin, y, passWidth, barHeight, 2, 2, 'F');
    }
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.white);
    if (passWidth > 20) {
        doc.text(`PASS: ${passed}`, margin + passWidth / 2, y + 6.5, { align: 'center' });
    }
    if (failed > 0 && barWidth - passWidth > 20) {
        doc.text(`FAIL: ${failed}`, margin + passWidth + (barWidth - passWidth) / 2, y + 6.5, { align: 'center' });
    }
}

function drawSectionTitle(doc: any, title: string, margin: number, y: number): number {
    doc.setFontSize(16);
    doc.setTextColor(...COLORS.primary);
    doc.text(title, margin, y);
    doc.setDrawColor(...COLORS.primary);
    doc.setLineWidth(0.8);
    doc.line(margin, y + 2, margin + 80, y + 2);
    return y + 10;
}

function drawSectionSubtitle(doc: any, title: string, margin: number, y: number): number {
    doc.setFontSize(12);
    doc.setTextColor(...COLORS.primaryDark);
    doc.text(title, margin, y);
    return y + 6;
}

function groupByElement(findings: Finding[]): Record<string, Finding[]> {
    const groups: Record<string, Finding[]> = {};
    for (const f of findings) {
        const key = f.elementName || 'Sin nombre';
        if (!groups[key]) groups[key] = [];
        groups[key].push(f);
    }
    return groups;
}

function groupByProperty(findings: Finding[]): Record<string, Finding[]> {
    const groups: Record<string, Finding[]> = {};
    for (const f of findings) {
        const key = f.property || 'Otros';
        if (!groups[key]) groups[key] = [];
        groups[key].push(f);
    }
    return groups;
}

function estimateTableHeight(rowCount: number): number {
    return 10 + rowCount * 7;
}
