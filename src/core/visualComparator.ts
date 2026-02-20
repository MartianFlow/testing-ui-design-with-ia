import sharp from 'sharp';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import * as fs from 'fs';
import * as path from 'path';
import { VisualDiffRegion } from '../types/index.js';
import { Config } from './config.js';
import { Logger } from '../utils/logger.js';

export interface PixelDiffResult {
    diffImagePath: string;
    sideByImagePath: string;
    overlayImagePath: string;
    totalPixels: number;
    mismatchCount: number;
    matchPercentage: number;
    mismatchPercentage: number;
    regions: VisualDiffRegion[];
    dimensions: { width: number; height: number };
}

export class VisualComparator {
    private outputDir: string;

    constructor() {
        this.outputDir = Config.paths.output;
    }

    async compare(figmaImagePath: string, webScreenshotPath: string): Promise<PixelDiffResult> {
        Logger.info('Iniciando comparacion visual pixel-a-pixel...');

        // 1. Read web screenshot to get target dimensions
        const webMeta = await sharp(webScreenshotPath).metadata();
        const targetWidth = webMeta.width!;
        const targetHeight = webMeta.height!;
        Logger.info(`Dimensiones objetivo (web screenshot): ${targetWidth}x${targetHeight}`);

        // 2. Normalize Figma image to match web screenshot dimensions
        const figmaNormalized = await sharp(figmaImagePath)
            .resize(targetWidth, targetHeight, { fit: 'fill' })
            .png()
            .toBuffer();

        const webBuffer = await sharp(webScreenshotPath)
            .png()
            .toBuffer();

        // 3. Decode both images to RGBA buffers via pngjs
        const figmaPng = PNG.sync.read(figmaNormalized);
        const webPng = PNG.sync.read(webBuffer);

        const width = figmaPng.width;
        const height = figmaPng.height;
        const totalPixels = width * height;

        Logger.info(`Comparando ${totalPixels.toLocaleString()} pixeles...`);

        // 4. Run pixelmatch
        const diffPng = new PNG({ width, height });
        const mismatchCount = pixelmatch(
            figmaPng.data as unknown as Uint8Array,
            webPng.data as unknown as Uint8Array,
            diffPng.data as unknown as Uint8Array,
            width,
            height,
            { threshold: 0.1, includeAA: false }
        );

        const matchPercentage = ((1 - mismatchCount / totalPixels) * 100);
        const mismatchPercentage = (mismatchCount / totalPixels) * 100;

        Logger.info(`Resultado: ${matchPercentage.toFixed(2)}% coincidencia (${mismatchCount.toLocaleString()} pixeles diferentes)`);

        // 5. Save diff image
        const diffImagePath = path.join(this.outputDir, Config.files.visualDiff);
        const diffBuffer = PNG.sync.write(diffPng);
        fs.writeFileSync(diffImagePath, diffBuffer);
        Logger.success(`Diff image guardada: ${diffImagePath}`);

        // 6. Generate side-by-side (3 panels: Figma | Web | Diff)
        const sideByImagePath = await this.generateSideBySide(
            figmaNormalized, webBuffer, diffBuffer, width, height
        );

        // 7. Generate overlay (web + diff blended)
        const overlayImagePath = await this.generateOverlay(webBuffer, diffBuffer, width, height);

        // 8. Calculate region stats (thirds: Top / Middle / Bottom)
        const regions = this.calculateRegions(
            figmaPng.data as unknown as Uint8Array,
            webPng.data as unknown as Uint8Array,
            width,
            height
        );

        return {
            diffImagePath,
            sideByImagePath,
            overlayImagePath,
            totalPixels,
            mismatchCount,
            matchPercentage: parseFloat(matchPercentage.toFixed(2)),
            mismatchPercentage: parseFloat(mismatchPercentage.toFixed(2)),
            regions,
            dimensions: { width, height },
        };
    }

    private async generateSideBySide(
        figmaBuffer: Buffer,
        webBuffer: Buffer,
        diffBuffer: Buffer,
        width: number,
        height: number
    ): Promise<string> {
        const labelHeight = 40;
        const panelWidth = width;
        const totalWidth = panelWidth * 3;
        const totalHeight = height + labelHeight;

        // Create label SVGs
        const createLabel = (text: string, color: string) => Buffer.from(`
            <svg width="${panelWidth}" height="${labelHeight}">
                <rect width="100%" height="100%" fill="${color}"/>
                <text x="50%" y="50%" font-family="Arial, sans-serif" font-size="24" font-weight="bold"
                      fill="white" text-anchor="middle" dominant-baseline="central">${text}</text>
            </svg>
        `);

        const figmaLabel = createLabel('FIGMA (Referencia)', '#7B2FBE');
        const webLabel = createLabel('WEB (Actual)', '#0043A9');
        const diffLabel = createLabel('DIFERENCIAS', '#C94740');

        // Compose figma panel (label + image)
        const figmaPanel = await sharp({
            create: { width: panelWidth, height: totalHeight, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } }
        })
            .composite([
                { input: await sharp(figmaLabel).png().toBuffer(), top: 0, left: 0 },
                { input: figmaBuffer, top: labelHeight, left: 0 },
            ])
            .png()
            .toBuffer();

        // Compose web panel
        const webPanel = await sharp({
            create: { width: panelWidth, height: totalHeight, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } }
        })
            .composite([
                { input: await sharp(webLabel).png().toBuffer(), top: 0, left: 0 },
                { input: webBuffer, top: labelHeight, left: 0 },
            ])
            .png()
            .toBuffer();

        // Compose diff panel
        const diffPanel = await sharp({
            create: { width: panelWidth, height: totalHeight, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } }
        })
            .composite([
                { input: await sharp(diffLabel).png().toBuffer(), top: 0, left: 0 },
                { input: diffBuffer, top: labelHeight, left: 0 },
            ])
            .png()
            .toBuffer();

        // Combine all three panels side by side
        const sideByPath = path.join(this.outputDir, Config.files.visualSideBySide);
        await sharp({
            create: { width: totalWidth, height: totalHeight, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } }
        })
            .composite([
                { input: figmaPanel, top: 0, left: 0 },
                { input: webPanel, top: 0, left: panelWidth },
                { input: diffPanel, top: 0, left: panelWidth * 2 },
            ])
            .png()
            .toFile(sideByPath);

        Logger.success(`Side-by-side image guardada: ${sideByPath}`);
        return sideByPath;
    }

    private async generateOverlay(
        webBuffer: Buffer,
        diffBuffer: Buffer,
        width: number,
        height: number
    ): Promise<string> {
        // Create a semi-transparent red overlay from the diff
        const diffPng = PNG.sync.read(diffBuffer);
        const overlayPng = new PNG({ width, height });

        for (let i = 0; i < diffPng.data.length; i += 4) {
            const r = diffPng.data[i];
            const g = diffPng.data[i + 1];
            const b = diffPng.data[i + 2];

            // If the pixel is red-ish (mismatch), make it semi-transparent red
            if (r > 200 && g < 100 && b < 100) {
                overlayPng.data[i] = 255;      // R
                overlayPng.data[i + 1] = 0;    // G
                overlayPng.data[i + 2] = 0;    // B
                overlayPng.data[i + 3] = 120;  // A (semi-transparent)
            } else {
                overlayPng.data[i] = 0;
                overlayPng.data[i + 1] = 0;
                overlayPng.data[i + 2] = 0;
                overlayPng.data[i + 3] = 0; // fully transparent
            }
        }

        const overlayBuffer = PNG.sync.write(overlayPng);

        const overlayPath = path.join(this.outputDir, Config.files.visualOverlay);
        await sharp(webBuffer)
            .composite([{ input: overlayBuffer, blend: 'over' }])
            .png()
            .toFile(overlayPath);

        Logger.success(`Overlay image guardada: ${overlayPath}`);
        return overlayPath;
    }

    private calculateRegions(
        figmaData: Uint8Array,
        webData: Uint8Array,
        width: number,
        height: number
    ): VisualDiffRegion[] {
        const thirdHeight = Math.floor(height / 3);

        const regionDefs = [
            { name: 'Top (Header)', startRow: 0, endRow: thirdHeight },
            { name: 'Middle (Content)', startRow: thirdHeight, endRow: thirdHeight * 2 },
            { name: 'Bottom (Footer)', startRow: thirdHeight * 2, endRow: height },
        ];

        return regionDefs.map(({ name, startRow, endRow }) => {
            let mismatchCount = 0;
            const totalPixels = (endRow - startRow) * width;

            for (let row = startRow; row < endRow; row++) {
                for (let col = 0; col < width; col++) {
                    const idx = (row * width + col) * 4;
                    if (
                        Math.abs(figmaData[idx] - webData[idx]) > 25 ||
                        Math.abs(figmaData[idx + 1] - webData[idx + 1]) > 25 ||
                        Math.abs(figmaData[idx + 2] - webData[idx + 2]) > 25
                    ) {
                        mismatchCount++;
                    }
                }
            }

            return {
                name,
                mismatchCount,
                totalPixels,
                mismatchPercentage: parseFloat(((mismatchCount / totalPixels) * 100).toFixed(2)),
            };
        });
    }
}
