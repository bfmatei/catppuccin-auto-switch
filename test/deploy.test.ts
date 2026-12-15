import { expect, test } from 'bun:test';

import { compareVersions, decide, parseStatus } from '../scripts/deploy.ts';

const PUBLISHED = { state: 'PUBLISHED', versions: ['1.0.0'] };

test('versions compare part by part, a missing part counting as 0', () => {
  const pairs = [
    ['1.0.10', '1.0.9'],
    ['1.0', '1.0.0'],
    ['1.2', '1.10'],
    ['2', '1.9.9.9'],
  ] as const;

  expect(pairs.map(([left, right]) => Math.sign(compareVersions(left, right)))).toEqual([
    1, 0, -1, 1,
  ]);
});

test("fetchStatus's answer is read as the documentation shapes it", () => {
  expect(
    parseStatus({
      name: 'publishers/publisher/items/item',
      itemId: 'item',
      publishedItemRevisionStatus: {
        state: 'PUBLISHED',
        distributionChannels: [{ deployPercentage: 100, crxVersion: '1.0.0' }],
      },
      submittedItemRevisionStatus: {
        state: 'PENDING_REVIEW',
        distributionChannels: [{ deployPercentage: 100, crxVersion: '1.0.1' }],
      },
      lastAsyncUploadState: 'SUCCEEDED',
    }),
  ).toEqual({
    published: PUBLISHED,
    submitted: { state: 'PENDING_REVIEW', versions: ['1.0.1'] },
    uploadState: 'SUCCEEDED',
  });
});

test('a version newer than the published one is deployed', () => {
  expect(decide('1.0.1', { published: PUBLISHED })).toEqual({ action: 'deploy' });
});

test('a version that is not newer than the published one is skipped', () => {
  expect(decide('1.0.0', { published: PUBLISHED }).action).toEqual('skip');
});

test('a version already in review is skipped', () => {
  expect(
    decide('1.0.0', { submitted: { state: 'PENDING_REVIEW', versions: ['1.0.0'] } }).action,
  ).toEqual('skip');
});

test('a newer version waits while another is in review or staged', () => {
  expect(
    ['PENDING_REVIEW', 'STAGED'].map(
      (state) =>
        decide('1.0.2', { published: PUBLISHED, submitted: { state, versions: ['1.0.1'] } }).action,
    ),
  ).toEqual(['blocked', 'blocked']);
});

test('a rejected or cancelled submission does not hold the next version back', () => {
  expect(
    ['REJECTED', 'CANCELLED'].map(
      (state) =>
        decide('1.0.2', { published: PUBLISHED, submitted: { state, versions: ['1.0.1'] } }).action,
    ),
  ).toEqual(['deploy', 'deploy']);
});
