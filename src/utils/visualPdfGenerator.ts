import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as fs from 'fs';
import { VisualDiffResult, VisualDifference, Recommendation } from '../types/index.js';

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
    visualAccent: [123, 47, 190] as [number, number, number],
    critical: [148, 7, 0] as [number, number, number],
    major: [177, 92, 0] as [number, number, number],
    minor: [0, 67, 169] as [number, number, number],
};

export async function generateVisualPDFReport(
    result: VisualDiffResult,
    outputPath: string
) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as any;
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const margin = 14;

    // =============================================
    // PAGE 1: COVER
    // =============================================
    drawCoverPage(doc, pageWidth, pageHeight, result);

    // =============================================
    // PAGE 2: SIDE-BY-SIDE COMPARISON
    // =============================================
    doc.addPage();
    let y = drawSectionTitle(doc, 'Comparacion Visual Side-by-Side', margin, 20);

    doc.setFontSize(8);
    doc.setTextColor(...COLORS.textSecondary);
    const noteLines = doc.splitTextToSize(
        'Panel izquierdo: Diseno de Figma (referencia). Panel central: Screenshot web (implementacion). Panel derecho: Mapa de diferencias (pixeles rojos = discrepancias).',
        pageWidth - margin * 2
    );
    doc.text(noteLines, margin, y);
    y += noteLines.length * 3.5 + 4;

    // Embed side-by-side image
    if (fs.existsSync(result.sideByImagePath)) {
        const imgData = fs.readFileSync(result.sideByImagePath).toString('base64');
        const imgWidth = pageWidth - margin * 2;
        const imgHeight = imgWidth / 3; // 3 panels wide, roughly square-ish per panel
        doc.addImage(`data:image/png;base64,${imgData}`, 'PNG', margin, y, imgWidth, imgHeight);
        y += imgHeight + 8;
    }

    // Region stats table
    if (y + 40 < pageHeight - 25) {
        y = drawSectionSubtitle(doc, 'Diferencia por Region', margin, y);
        autoTable(doc, {
            startY: y + 2,
            head: [['Region', 'Pixeles Diferentes', 'Total Pixeles', '% Diferencia']],
            body: result.regions.map(r => [
                r.name,
                r.mismatchCount.toLocaleString(),
                r.totalPixels.toLocaleString(),
                `${r.mismatchPercentage}%`,
            ]),
            theme: 'striped',
            headStyles: { fillColor: COLORS.visualAccent, textColor: COLORS.white, fontSize: 9, halign: 'center' },
            bodyStyles: { fontSize: 9, halign: 'center' },
            columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
            alternateRowStyles: { fillColor: COLORS.bgLight },
            margin: { left: margin, right: margin },
        });
        y = (doc as any).lastAutoTable.finalY + 10;
    }

    // =============================================
    // PAGE 3: OVERLAY + FIGMA REFERENCE
    // =============================================
    doc.addPage();
    y = drawSectionTitle(doc, 'Overlay de Diferencias', margin, 20);

    doc.setFontSize(8);
    doc.setTextColor(...COLORS.textSecondary);
    const overlayNote = doc.splitTextToSize(
        'Izquierda: Diseno original de Figma. Derecha: Screenshot web con diferencias superpuestas en rojo semitransparente.',
        pageWidth - margin * 2
    );
    doc.text(overlayNote, margin, y);
    y += overlayNote.length * 3.5 + 4;

    const halfWidth = (pageWidth - margin * 3) / 2;
    const imgAspect = result.dimensions.height / result.dimensions.width;
    const imgH = halfWidth * imgAspect;
    const maxImgH = pageHeight - y - 30;
    const finalH = Math.min(imgH, maxImgH);

    // Figma reference (left)
    if (fs.existsSync(result.figmaImagePath)) {
        const figmaData = fs.readFileSync(result.figmaImagePath).toString('base64');
        doc.setFillColor(...COLORS.visualAccent);
        doc.rect(margin, y - 1, halfWidth, 6, 'F');
        doc.setFontSize(8);
        doc.setTextColor(...COLORS.white);
        doc.text('FIGMA (Referencia)', margin + 2, y + 3);

        doc.addImage(`data:image/png;base64,${figmaData}`, 'PNG', margin, y + 6, halfWidth, finalH);
    }

    // Overlay (right)
    if (fs.existsSync(result.overlayImagePath)) {
        const overlayData = fs.readFileSync(result.overlayImagePath).toString('base64');
        const rightX = margin * 2 + halfWidth;
        doc.setFillColor(...COLORS.failRed);
        doc.rect(rightX, y - 1, halfWidth, 6, 'F');
        doc.setFontSize(8);
        doc.setTextColor(...COLORS.white);
        doc.text('WEB + Diferencias', rightX + 2, y + 3);

        doc.addImage(`data:image/png;base64,${overlayData}`, 'PNG', rightX, y + 6, halfWidth, finalH);
    }

    // =============================================
    // PAGE 4: AI DIFFERENCES
    // =============================================
    if (result.aiDifferences.length > 0) {
        doc.addPage();
        y = drawSectionTitle(doc, 'Diferencias Detectadas por IA', margin, 20);

        // Summary by severity
        const critical = result.aiDifferences.filter(d => d.severity === 'critical');
        const major = result.aiDifferences.filter(d => d.severity === 'major');
        const minor = result.aiDifferences.filter(d => d.severity === 'minor');

        doc.setFontSize(9);
        doc.setTextColor(...COLORS.textDark);
        const summaryText = `Total: ${result.aiDifferences.length} diferencias (${critical.length} criticas, ${major.length} mayores, ${minor.length} menores)`;
        doc.text(summaryText, margin, y);
        y += 8;

        // Grouped tables by severity
        const severityConfig: Array<{ key: string; items: VisualDifference[]; label: string; color: [number, number, number] }> = [
            { key: 'critical', items: critical, label: 'CRITICAS', color: COLORS.critical },
            { key: 'major', items: major, label: 'MAYORES', color: COLORS.major },
            { key: 'minor', items: minor, label: 'MENORES', color: COLORS.minor },
        ];

        for (const { items, label, color } of severityConfig) {
            if (items.length === 0) continue;

            if (y + 25 > pageHeight - 25) { doc.addPage(); y = 20; }

            // Severity header bar
            doc.setFillColor(...color);
            doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');
            doc.setFontSize(10);
            doc.setTextColor(...COLORS.white);
            doc.text(`${label} (${items.length})`, margin + 3, y + 5);
            y += 9;

            autoTable(doc, {
                startY: y,
                head: [['Categoria', 'Elemento', 'Descripcion', 'Ubicacion']],
                body: items.map(d => [d.category, d.element, d.description, d.location]),
                theme: 'grid',
                headStyles: { fillColor: COLORS.bgLight, textColor: COLORS.textDark, fontSize: 8, fontStyle: 'bold' },
                bodyStyles: { fontSize: 7.5, overflow: 'linebreak', cellPadding: 1.5 },
                columnStyles: {
                    0: { cellWidth: 25, fontStyle: 'bold' },
                    1: { cellWidth: 35 },
                    2: { cellWidth: 'auto' },
                    3: { cellWidth: 25 },
                },
                alternateRowStyles: { fillColor: [252, 252, 255] },
                margin: { left: margin, right: margin },
                didParseCell: (data: any) => {
                    if (data.section === 'body' && data.column.index === 0) {
                        data.cell.styles.textColor = color;
                    }
                },
            });

            y = (doc as any).lastAutoTable.finalY + 8;
        }
    }

    // =============================================
    // PAGE 5: RECOMMENDATIONS
    // =============================================
    if (result.recommendations.length > 0) {
        doc.addPage();
        y = drawSectionTitle(doc, 'Recomendaciones de Mejora', margin, 20);

        const byPriority: Record<string, Recommendation[]> = { alta: [], media: [], baja: [] };
        for (const rec of result.recommendations) {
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

    // =============================================
    // FOOTER
    // =============================================
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setDrawColor(...COLORS.divider);
        doc.setLineWidth(0.5);
        doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);
        doc.setFontSize(7);
        doc.setTextColor(...COLORS.textSecondary);
        doc.text('Generado por UI Design Audit - Modo Visual (IA)', margin, pageHeight - 10);
        doc.text(`Pagina ${i} de ${pageCount}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
    }

    doc.save(outputPath);
}

// =============================================
// HELPER FUNCTIONS
// =============================================

function drawCoverPage(
    doc: any,
    pageWidth: number,
    pageHeight: number,
    result: VisualDiffResult
) {
    const margin = 14;

    // Top bar
    doc.setFillColor(...COLORS.visualAccent);
    doc.rect(0, 0, pageWidth, 45, 'F');

    doc.setFontSize(26);
    doc.setTextColor(...COLORS.white);
    doc.text('Reporte de Comparacion', margin, 22);
    doc.setFontSize(16);
    doc.text('Visual Figma vs Web', margin, 32);

    let y = 60;
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.textDark);

    const infoItems: [string, string][] = [
        ['Modo de Comparacion:', 'Visual (Pixel + IA)'],
        ['Fecha de Generacion:', new Date().toLocaleString()],
        ['Dimensiones:', `${result.dimensions.width}x${result.dimensions.height}px`],
        ['Total Pixeles:', result.totalPixels.toLocaleString()],
        ['Pixeles Diferentes:', result.mismatchCount.toLocaleString()],
        ['Coincidencia Global:', `${result.matchPercentage}%`],
        ['Diferencias IA:', `${result.aiDifferences.length} encontradas`],
    ];

    for (const [label, value] of infoItems) {
        doc.setFontSize(10);
        doc.setTextColor(...COLORS.textSecondary);
        doc.text(label, margin, y);
        doc.setFontSize(11);
        doc.setTextColor(...COLORS.textDark);
        doc.text(value, margin + 55, y);
        y += 8;
    }

    // Match bar
    y += 10;
    doc.setFontSize(12);
    doc.setTextColor(...COLORS.textDark);
    doc.text('Indice de Coincidencia Visual', margin, y);
    y += 5;

    const barWidth = pageWidth - margin * 2;
    const barHeight = 12;
    const matchWidth = (result.matchPercentage / 100) * barWidth;

    doc.setFillColor(...COLORS.bgGray);
    doc.roundedRect(margin, y, barWidth, barHeight, 2, 2, 'F');
    if (matchWidth > 0) {
        const barColor: [number, number, number] = result.matchPercentage >= 90
            ? COLORS.passGreen
            : result.matchPercentage >= 70
                ? COLORS.warningOrange
                : COLORS.failRed;
        doc.setFillColor(...barColor);
        doc.roundedRect(margin, y, matchWidth, barHeight, 2, 2, 'F');
    }
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.white);
    if (matchWidth > 30) {
        doc.text(`${result.matchPercentage}% Match`, margin + matchWidth / 2, y + 7.5, { align: 'center' });
    }
    const diffWidth = barWidth - matchWidth;
    if (diffWidth > 30) {
        doc.setTextColor(...COLORS.textSecondary);
        doc.text(`${result.mismatchPercentage}% Diff`, margin + matchWidth + diffWidth / 2, y + 7.5, { align: 'center' });
    }

    y += barHeight + 15;

    // Severity summary
    if (result.aiDifferences.length > 0) {
        const critical = result.aiDifferences.filter(d => d.severity === 'critical').length;
        const major = result.aiDifferences.filter(d => d.severity === 'major').length;
        const minor = result.aiDifferences.filter(d => d.severity === 'minor').length;

        doc.setFontSize(12);
        doc.setTextColor(...COLORS.textDark);
        doc.text('Resumen de Diferencias por Severidad', margin, y);
        y += 8;

        const severityItems: Array<{ label: string; count: number; color: [number, number, number] }> = [
            { label: 'Criticas', count: critical, color: COLORS.critical },
            { label: 'Mayores', count: major, color: COLORS.major },
            { label: 'Menores', count: minor, color: COLORS.minor },
        ];

        const boxWidth = (pageWidth - margin * 2 - 10) / 3;
        for (let i = 0; i < severityItems.length; i++) {
            const item = severityItems[i];
            const x = margin + i * (boxWidth + 5);

            doc.setFillColor(...item.color);
            doc.roundedRect(x, y, boxWidth, 20, 3, 3, 'F');

            doc.setFontSize(18);
            doc.setTextColor(...COLORS.white);
            doc.text(item.count.toString(), x + boxWidth / 2, y + 10, { align: 'center' });

            doc.setFontSize(9);
            doc.text(item.label, x + boxWidth / 2, y + 16, { align: 'center' });
        }
    }
}

function drawSectionTitle(doc: any, title: string, margin: number, y: number): number {
    doc.setFontSize(16);
    doc.setTextColor(...COLORS.visualAccent);
    doc.text(title, margin, y);
    doc.setDrawColor(...COLORS.visualAccent);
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
