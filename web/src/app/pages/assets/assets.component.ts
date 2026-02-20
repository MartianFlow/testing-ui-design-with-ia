import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../services/api.service';
import { AssetFile, ExpectedFile } from '../../models/types';
import { FileUploaderComponent } from '../../components/file-uploader/file-uploader.component';

@Component({
  selector: 'app-assets',
  standalone: true,
  imports: [FileUploaderComponent, DatePipe],
  templateUrl: './assets.component.html',
  styleUrl: './assets.component.scss',
})
export class AssetsComponent implements OnInit {
  private readonly api = inject(ApiService);

  files = signal<AssetFile[]>([]);

  readonly expectedFiles: ExpectedFile[] = [
    { key: 'figmaCSS', name: 'css-obtained-from-figma.css', label: 'CSS de Figma', desc: 'Exportaci\u00f3n CSS del dise\u00f1o en Figma', accept: '.css' },
    { key: 'designSystem', name: 'design-systems-properties.json', label: 'JSON Design System', desc: 'Tokens DS (colores, fuentes, espaciado)', accept: '.json' },
    { key: 'figmaImage', name: 'captura-leads-figma.png', label: 'Imagen de Figma', desc: 'Captura de pantalla del dise\u00f1o en Figma', accept: '.png,.jpg,.jpeg' },
  ];

  ngOnInit() {
    this.load();
  }

  load() {
    this.api.get<AssetFile[]>('/assets').subscribe({
      next: f => this.files.set(f),
    });
  }

  getExistingFile(name: string): AssetFile | undefined {
    return this.files().find(f => f.name === name);
  }

  uploadFile(file: File) {
    this.api.upload('/assets/upload', file).subscribe({
      next: () => this.load(),
    });
  }

  deleteFile(name: string) {
    this.api.del(`/assets/${encodeURIComponent(name)}`).subscribe({
      next: () => this.load(),
    });
  }
}
