import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { ConfigResponse, Report, AssetFile } from '../../models/types';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  reportCount = signal(0);
  assetCount = signal(0);
  engine = signal('...');
  comparisonMode = signal('...');

  ngOnInit() {
    this.api.get<Report[]>('/reports').subscribe({
      next: r => this.reportCount.set(r.length),
    });
    this.api.get<AssetFile[]>('/assets').subscribe({
      next: a => this.assetCount.set(a.length),
    });
    this.api.get<ConfigResponse>('/config').subscribe({
      next: cfg => {
        this.engine.set(cfg.engine?.toUpperCase() ?? '...');
        this.comparisonMode.set(cfg.comparisonMode ?? '...');
      },
    });
  }

  navigate(page: string) {
    this.router.navigate([page]);
  }
}
