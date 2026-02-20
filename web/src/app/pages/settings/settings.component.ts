import { Component, inject, OnInit, signal } from '@angular/core';
import { ApiService } from '../../services/api.service';
import { ConfigResponse } from '../../models/types';

@Component({
  selector: 'app-settings',
  standalone: true,
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent implements OnInit {
  private readonly api = inject(ApiService);

  engine = signal('openai');
  mode = signal('figma');
  hasOpenai = signal(false);
  hasGemini = signal(false);
  saved = signal(false);

  ngOnInit() {
    this.api.get<ConfigResponse>('/config').subscribe({
      next: cfg => {
        this.engine.set(cfg.engine);
        this.mode.set(cfg.comparisonMode);
        this.hasOpenai.set(cfg.hasOpenaiKey);
        this.hasGemini.set(cfg.hasGeminiKey);
      },
    });
  }

  save() {
    this.api.put('/config', { engine: this.engine(), comparisonMode: this.mode() }).subscribe({
      next: () => {
        this.saved.set(true);
        setTimeout(() => this.saved.set(false), 2000);
      },
    });
  }
}
