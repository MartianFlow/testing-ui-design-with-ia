import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';

@Component({
  selector: 'app-report-card',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './report-card.component.html',
  styleUrl: './report-card.component.scss',
})
export class ReportCardComponent {
  name = input.required<string>();
  size = input.required<number>();
  modified = input.required<string>();
  mode = input.required<string>();
  engine = input.required<string>();

  view = output<void>();
  download = output<void>();
  delete = output<void>();

  get modeColor(): string {
    return this.mode() === 'visual' ? 'var(--accent-gold)' : 'var(--accent-blue)';
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
