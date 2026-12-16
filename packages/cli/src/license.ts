import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  PKG_SLUG,
  POLAR_API_BASE,
  POLAR_BENEFIT_ID,
  POLAR_CHECKOUT_URL,
  POLAR_ORG_ID,
} from './config.js';
import type { LicenseRecord } from './types.js';

export interface LicenseOptions {
  fetchImpl?: typeof fetch;
  licensePath?: string;
}

export function getDefaultLicensePath(): string {
  return path.join(os.homedir(), '.config', PKG_SLUG, 'license.json');
}

export function readStoredLicense(licensePath = getDefaultLicensePath()): LicenseRecord | null {
  if (!fs.existsSync(licensePath)) return null;
  try {
    const raw = fs.readFileSync(licensePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LicenseRecord>;
    if (!parsed.key || !parsed.activationId || !parsed.benefitId || !parsed.organizationId) {
      return null;
    }
    return parsed as LicenseRecord;
  } catch {
    return null;
  }
}

export function saveStoredLicense(
  record: LicenseRecord,
  licensePath = getDefaultLicensePath()
): void {
  const dir = path.dirname(licensePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(licensePath, JSON.stringify(record, null, 2) + '\n', { mode: 0o600 });
  fs.chmodSync(licensePath, 0o600);
}

export async function activateLicenseKey(
  rawKey: string,
  options: LicenseOptions = {}
): Promise<LicenseRecord> {
  const key = rawKey.trim();
  if (!key) {
    throw new Error('License key cannot be empty.');
  }

  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const label = `${os.hostname() || 'workstation'} (${os.platform()})`;

  const res = await fetchFn(`${POLAR_API_BASE}/activate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      key,
      organization_id: POLAR_ORG_ID,
      label,
    }),
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const detail =
      typeof data.detail === 'string'
        ? data.detail
        : typeof data.error === 'string'
          ? data.error
          : `HTTP ${res.status}`;
    throw new Error(
      `Polar license activation failed (${detail}). Purchase a Pro license at ${POLAR_CHECKOUT_URL}`
    );
  }

  const lk = (data.license_key as Record<string, unknown> | undefined) ?? data;
  const benefitId = String(lk.benefit_id ?? '');
  const orgId = String(lk.organization_id ?? POLAR_ORG_ID);
  const status = String(lk.status ?? 'granted');
  const activationId = String(data.id ?? '');

  if (orgId !== POLAR_ORG_ID) {
    throw new Error('License key does not belong to the authorized Polar organization.');
  }
  if (benefitId !== POLAR_BENEFIT_ID) {
    throw new Error('License key does not match the Deck Preflight Pro License benefit.');
  }
  if (status !== 'granted') {
    throw new Error(`License key status is "${status}" (expected "granted").`);
  }
  if (!activationId) {
    throw new Error('Polar activation response missing activation id.');
  }

  const now = new Date().toISOString();
  const record: LicenseRecord = {
    key,
    activationId,
    organizationId: orgId,
    benefitId,
    label,
    activatedAt: now,
    lastValidatedAt: now,
  };

  saveStoredLicense(record, options.licensePath);
  return record;
}

export async function validateStoredLicense(
  options: LicenseOptions = {}
): Promise<{ valid: true; record: LicenseRecord } | { valid: false; reason: string }> {
  const licensePath = options.licensePath ?? getDefaultLicensePath();
  const stored = readStoredLicense(licensePath);
  if (!stored) {
    return {
      valid: false,
      reason: `No activated Pro license found. Get a $29 one-time license at ${POLAR_CHECKOUT_URL} and run \`npx ${PKG_SLUG} activate <KEY>\`.`,
    };
  }

  if (stored.organizationId !== POLAR_ORG_ID || stored.benefitId !== POLAR_BENEFIT_ID) {
    return {
      valid: false,
      reason: 'Stored license does not match Deck Preflight Pro organization/benefit.',
    };
  }

  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  let res: Response;
  try {
    res = await fetchFn(`${POLAR_API_BASE}/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        key: stored.key,
        organization_id: POLAR_ORG_ID,
        activation_id: stored.activationId,
      }),
    });
  } catch (err) {
    return {
      valid: false,
      reason: `Could not reach Polar license validation API: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : `HTTP ${res.status}`;
    return {
      valid: false,
      reason: `License validation rejected by Polar (${detail}). Re-activate or purchase at ${POLAR_CHECKOUT_URL}`,
    };
  }

  const benefitId = String(data.benefit_id ?? '');
  const orgId = String(data.organization_id ?? POLAR_ORG_ID);
  const status = String(data.status ?? '');

  if (orgId !== POLAR_ORG_ID || benefitId !== POLAR_BENEFIT_ID || status !== 'granted') {
    return {
      valid: false,
      reason: `License is not active for Deck Preflight Pro (status="${status}").`,
    };
  }

  const updated: LicenseRecord = {
    ...stored,
    lastValidatedAt: new Date().toISOString(),
  };
  saveStoredLicense(updated, licensePath);
  return { valid: true, record: updated };
}
