import { join } from 'node:path';

import { field } from '../src/controller.ts';
import manifest from '../src/manifest.json' with { type: 'json' };

const API = 'https://chromewebstore.googleapis.com';
const PACKAGE = join(import.meta.dir, '..', 'catppuccin-auto-switch.zip');
const UPLOAD_CHECKS = 30;
const UPLOAD_CHECK_INTERVAL_MS = 2000;
// The store reviews one version at a time: a submission in these states holds the next one back.
const WAITING_STATES: ReadonlySet<string> = new Set(['PENDING_REVIEW', 'STAGED']);

interface Revision {
  readonly state: string | undefined;
  readonly versions: readonly string[];
}

export interface ItemStatus {
  readonly published?: Revision | undefined;
  readonly submitted?: Revision | undefined;
  readonly uploadState?: string | undefined;
}

export type Decision =
  | { readonly action: 'deploy' }
  | { readonly action: 'skip'; readonly reason: string }
  | { readonly action: 'blocked'; readonly reason: string };

// Chrome compares versions part by part, a missing part counting as 0.
export function compareVersions(left: string, right: string): number {
  const leftParts = left.split('.').map(Number);
  const rightParts = right.split('.').map(Number);

  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index++) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);

    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}

function versionOf(revision: Revision | undefined): string | undefined {
  return revision?.versions.toSorted(compareVersions).at(-1);
}

export function decide(version: string, status: ItemStatus): Decision {
  const published = versionOf(status.published);

  if (published !== undefined && compareVersions(version, published) <= 0) {
    return { action: 'skip', reason: `${published} is published and ${version} is not newer` };
  }

  const state = status.submitted?.state;

  if (state === undefined || !WAITING_STATES.has(state)) {
    return { action: 'deploy' };
  }

  const waiting = versionOf(status.submitted);

  if (waiting !== undefined && compareVersions(version, waiting) <= 0) {
    return { action: 'skip', reason: `${waiting} is already submitted (${state})` };
  }

  return {
    action: 'blocked',
    reason: `${waiting ?? 'Another version'} is ${state}: run this again once its review ends, or cancel it in the Developer Dashboard`,
  };
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function parseRevision(value: unknown): Revision | undefined {
  if (value === undefined) {
    return undefined;
  }

  return {
    state: text(field(value, 'state')),
    versions: list(field(value, 'distributionChannels')).flatMap(
      (channel) => text(field(channel, 'crxVersion')) ?? [],
    ),
  };
}

export function parseStatus(body: unknown): ItemStatus {
  return {
    published: parseRevision(field(body, 'publishedItemRevisionStatus')),
    submitted: parseRevision(field(body, 'submittedItemRevisionStatus')),
    uploadState: text(field(body, 'lastAsyncUploadState')),
  };
}

function readSetting(name: string): string {
  const value = Bun.env[name];

  if (value === undefined || value === '') {
    throw new Error(`${name} is not set`);
  }

  return value;
}

async function fetchStore(token: string, url: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(url, { ...init, headers: { authorization: `Bearer ${token}` } });

  if (!response.ok) {
    throw new Error(
      `${init.method ?? 'GET'} ${url}: ${String(response.status)} ${await response.text()}`,
    );
  }

  const body: unknown = await response.json();
  return body;
}

async function fetchStatus(token: string, item: string): Promise<ItemStatus> {
  return parseStatus(await fetchStore(token, `${API}/v2/${item}:fetchStatus`));
}

async function waitForUpload(
  token: string,
  item: string,
  state: string | undefined,
  checksLeft: number,
): Promise<void> {
  if (state === 'SUCCEEDED') {
    return;
  }

  if (state !== 'IN_PROGRESS' || checksLeft === 0) {
    throw new Error(`The upload ended ${state ?? 'without a state'}`);
  }

  await Bun.sleep(UPLOAD_CHECK_INTERVAL_MS);
  const status = await fetchStatus(token, item);
  await waitForUpload(token, item, status.uploadState, checksLeft - 1);
}

async function deploy(): Promise<void> {
  const token = readSetting('CWS_ACCESS_TOKEN');
  const item = `publishers/${readSetting('CWS_PUBLISHER_ID')}/items/${readSetting('CWS_ITEM_ID')}`;
  const decision = decide(manifest.version, await fetchStatus(token, item));

  if (decision.action === 'skip') {
    console.log(`Nothing to deploy: ${decision.reason}.`);
    return;
  }

  if (decision.action === 'blocked') {
    throw new Error(decision.reason);
  }

  const upload = await fetchStore(token, `${API}/upload/v2/${item}:upload`, {
    method: 'POST',
    body: Bun.file(PACKAGE),
  });
  await waitForUpload(token, item, text(field(upload, 'uploadState')), UPLOAD_CHECKS);

  const submission = await fetchStore(token, `${API}/v2/${item}:publish`, { method: 'POST' });

  for (const warning of list(field(field(submission, 'warningInfo'), 'warnings'))) {
    console.warn(text(field(warning, 'description')) ?? warning);
  }

  console.log(
    `Submitted ${manifest.version} for review: ${text(field(submission, 'state')) ?? 'no state given'}.`,
  );
}

if (import.meta.main) {
  await deploy();
}
