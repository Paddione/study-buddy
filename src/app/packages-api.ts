import type { PackageIndex } from './data';

export interface PackagesInfo extends PackageIndex {
  dataRoot: string;
}

export interface ImportOk {
  package: PackageIndex['packages'][number];
  replaced: boolean;
  files: number;
  warnings: number;
}

export type ImportOutcome = { kind: 'ok'; result: ImportOk } | { kind: 'conflict'; message: string };

export const exportUrl = (id: string) => `./api/packages/${encodeURIComponent(id)}/export`;
export const openPackageUrl = (id: string) => `?paket=${encodeURIComponent(id)}#/`;

async function errorText(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    // kein JSON
  }
  return `HTTP ${res.status}`;
}

export async function fetchPackages(): Promise<PackagesInfo> {
  const res = await fetch('./api/packages');
  if (!res.ok) throw new Error(await errorText(res));
  return (await res.json()) as PackagesInfo;
}

/** Lädt eine `.studybuddy.zip` hoch. 409 (Paket vorhanden) wird als `conflict` gemeldet, nicht geworfen. */
export async function uploadPackage(file: Blob, replace = false): Promise<ImportOutcome> {
  const res = await fetch(`./api/packages/import${replace ? '?replace=1' : ''}`, { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: file });
  if (res.status === 409) return { kind: 'conflict', message: await errorText(res) };
  if (!res.ok) throw new Error(await errorText(res));
  return { kind: 'ok', result: (await res.json()) as ImportOk };
}
