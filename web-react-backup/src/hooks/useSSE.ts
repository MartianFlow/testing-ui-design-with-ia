import { useEffect, useRef, useCallback, useState } from 'react';

interface SSEOptions {
  onMessage?: (data: any) => void;
  onLog?: (message: string) => void;
  onComplete?: (data: any) => void;
  onError?: (error: string) => void;
}

export function useSSE(url: string, active: boolean, options: SSEOptions) {
  const sourceRef = useRef<EventSource | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!active) {
      if (sourceRef.current) {
        sourceRef.current.close();
        sourceRef.current = null;
        setConnected(false);
      }
      return;
    }

    const es = new EventSource(url);
    sourceRef.current = es;

    es.onopen = () => setConnected(true);

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        options.onMessage?.(data);
      } catch { /* ignore parse errors */ }
    };

    es.addEventListener('log', (event: any) => {
      try {
        const data = JSON.parse(event.data);
        options.onLog?.(data.message);
      } catch { /* ignore */ }
    });

    es.addEventListener('complete', (event: any) => {
      try {
        const data = JSON.parse(event.data);
        options.onComplete?.(data);
      } catch { /* ignore */ }
    });

    es.addEventListener('error', (event: any) => {
      if (event.data) {
        try {
          const data = JSON.parse(event.data);
          options.onError?.(data.error);
        } catch { /* ignore */ }
      }
    });

    es.onerror = () => {
      setConnected(false);
    };

    return () => {
      es.close();
      sourceRef.current = null;
      setConnected(false);
    };
  }, [url, active]);

  const close = useCallback(() => {
    if (sourceRef.current) {
      sourceRef.current.close();
      sourceRef.current = null;
      setConnected(false);
    }
  }, []);

  return { connected, close };
}
