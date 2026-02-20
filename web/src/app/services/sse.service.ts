import { Injectable, inject, NgZone } from '@angular/core';
import { Observable } from 'rxjs';
import { SSEEvent } from '../models/types';

@Injectable({ providedIn: 'root' })
export class SseService {
  private readonly zone = inject(NgZone);

  connect(url: string): Observable<SSEEvent> {
    return new Observable<SSEEvent>(subscriber => {
      const es = new EventSource(url);

      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.zone.run(() => subscriber.next({ type: 'message', data }));
        } catch { /* ignore parse errors */ }
      };

      es.addEventListener('log', (event: any) => {
        try {
          const data = JSON.parse(event.data);
          this.zone.run(() => subscriber.next({ type: 'log', data }));
        } catch { /* ignore */ }
      });

      es.addEventListener('complete', (event: any) => {
        try {
          const data = JSON.parse(event.data);
          this.zone.run(() => subscriber.next({ type: 'complete', data }));
        } catch { /* ignore */ }
      });

      es.addEventListener('error', (event: any) => {
        if (event.data) {
          try {
            const data = JSON.parse(event.data);
            this.zone.run(() => subscriber.next({ type: 'error', data }));
          } catch { /* ignore */ }
        }
      });

      es.onerror = () => {
        // Connection lost — let subscriber handle reconnection
      };

      return () => {
        es.close();
      };
    });
  }
}
