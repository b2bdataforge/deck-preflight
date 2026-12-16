export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM';

export type BucketId =
  | 'steamos_crash_pck'
  | 'deck_display_legibility'
  | 'controller_navigation'
  | 'export_presets_arm64'
  | 'pck_bloat_hygiene';

export interface Finding {
  id: string;
  severity: Severity;
  bucket: BucketId;
  bucketLabel: string;
  file: string;
  line: number;
  message: string;
  fix: string;
}

export interface ScanSummary {
  critical: number;
  high: number;
  medium: number;
  total: number;
  score: number;
}

export interface ScanReport {
  projectDir: string;
  scannedAt: string;
  filesScanned: number;
  findings: Finding[];
  summary: ScanSummary;
}

export interface LicenseRecord {
  key: string;
  activationId: string;
  organizationId: string;
  benefitId: string;
  label: string;
  activatedAt: string;
  lastValidatedAt: string;
}

export interface FixResult {
  projectDir: string;
  backupCreated: string | null;
  filesWritten: string[];
  presetsAdded: string[];
}
