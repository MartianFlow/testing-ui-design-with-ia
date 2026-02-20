export interface NavItem {
  id: string;
  label: string;
  icon: string;
  route: string;
}

export interface ConfigResponse {
  engine: string;
  comparisonMode: string;
  hasOpenaiKey: boolean;
  hasGeminiKey: boolean;
}

export interface AssetFile {
  name: string;
  size: number;
  modified: string;
  type: string;
}

export interface Report {
  name: string;
  size: number;
  modified: string;
  mode: string;
  engine: string;
}

export interface TestProgress {
  step: number;
  totalSteps: number;
  label: string;
  state: string;
}

export interface TestEngineResult {
  pdfName: string;
  mode: string;
}

export interface SSEEvent {
  type: 'message' | 'log' | 'complete' | 'error';
  data: any;
}

export interface ExpectedFile {
  key: string;
  name: string;
  label: string;
  desc: string;
  accept: string;
}
