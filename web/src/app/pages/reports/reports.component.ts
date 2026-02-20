import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiService } from '../../services/api.service';
import { Report } from '../../models/types';
import { ReportCardComponent } from '../../components/report-card/report-card.component';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [ReportCardComponent],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.scss',
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly sanitizer = inject(DomSanitizer);

  reports = signal<Report[]>([]);
  viewing = signal<string | null>(null);

  viewingUrl = computed<SafeResourceUrl | null>(() => {
    const name = this.viewing();
    if (!name) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `/api/reports/${encodeURIComponent(name)}`
    );
  });

  ngOnInit() {
    this.load();
  }

  load() {
    this.api.get<Report[]>('/reports').subscribe({
      next: r => this.reports.set(r),
    });
  }

  viewReport(name: string) {
    this.viewing.set(name);
  }

  downloadReport(name: string) {
    window.open(`/api/reports/${encodeURIComponent(name)}/download`, '_blank');
  }

  deleteReport(name: string) {
    this.api.del(`/reports/${encodeURIComponent(name)}`).subscribe({
      next: () => this.load(),
    });
  }

  closeViewer() {
    this.viewing.set(null);
  }

  getReportUrl(name: string): string {
    return `/api/reports/${encodeURIComponent(name)}`;
  }
}
