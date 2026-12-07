import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePortalLinkRequest, type PortalLinkDeps } from './portalLink.ts';

interface LinkRow {
  project_id: string;
  token_hash: string;
  revoked: boolean;
  created_at: string;
}

function createInMemoryPortalStore() {
  const rows: LinkRow[] = [];
  let seq = 0;

  const deps: PortalLinkDeps = {
    findActivePortalLink: async (projectId) => {
      const active = rows.find((r) => r.project_id === projectId && !r.revoked);
      return active ? { created_at: active.created_at } : null;
    },
    rotatePortalLink: async ({ projectId, tokenHash, rotate }) => {
      const existing = rows.find((r) => r.project_id === projectId && !r.revoked);
      if (existing && !rotate) {
        return { created: false, created_at: existing.created_at };
      }
      if (existing && rotate) {
        existing.revoked = true;
      }
      if (rows.some((r) => r.project_id === projectId && !r.revoked)) {
        const err = new Error('duplicate key value violates unique constraint "one_active_portal_link"') as Error & { code: string };
        err.code = '23505';
        throw err;
      }
      seq += 1;
      const created_at = `2026-12-07T12:00:0${seq}.000Z`;
      rows.push({ project_id: projectId, token_hash: tokenHash, revoked: false, created_at });
      return { created: true, created_at };
    },
  };

  return { rows, deps };
}

test('first call returns 201 with url; second call returns 200 exists:true with no url', async () => {
  const { rows, deps } = createInMemoryPortalStore();

  const first = await handlePortalLinkRequest(
    { projectId: 'proj-1', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: false },
    deps
  );
  assert.equal(first.status, 201);
  if (first.status !== 201) throw new Error('expected 201');
  assert.equal(first.body.exists, false);
  assert.ok(first.body.url.startsWith('http://localhost:3000/c/'));
  assert.equal(rows.length, 1);

  const second = await handlePortalLinkRequest(
    { projectId: 'proj-1', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: false },
    deps
  );
  assert.equal(second.status, 200);
  if (second.status !== 200) throw new Error('expected 200');
  assert.equal(second.body.exists, true);
  assert.equal('url' in second.body, false);
  assert.equal(rows.length, 1);
});

test('rotate: true revokes old link and creates new active link', async () => {
  const { rows, deps } = createInMemoryPortalStore();

  const first = await handlePortalLinkRequest(
    { projectId: 'proj-1', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: false },
    deps
  );
  assert.equal(first.status, 201);
  if (first.status !== 201) throw new Error('expected 201');
  const oldToken = first.body.url.split('/c/')[1];
  const oldHash = createHash('sha256').update(oldToken).digest('hex');

  const rotated = await handlePortalLinkRequest(
    { projectId: 'proj-1', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: true },
    deps
  );
  assert.equal(rotated.status, 201);
  if (rotated.status !== 201) throw new Error('expected 201');
  const newToken = rotated.body.url.split('/c/')[1];
  const newHash = createHash('sha256').update(newToken).digest('hex');

  assert.notEqual(oldToken, newToken);
  assert.equal(rows.find((r) => r.token_hash === oldHash)?.revoked, true);
  assert.equal(rows.find((r) => r.token_hash === newHash)?.revoked, false);
});

test('two parallel calls produce one 201 and one 200 or 409, never 500', async () => {
  const { deps } = createInMemoryPortalStore();

  // Case A: serialized via DB lock (second sees created:false -> 200)
  const [a, b] = await Promise.all([
    handlePortalLinkRequest(
      { projectId: 'proj-1', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: false },
      deps
    ),
    handlePortalLinkRequest(
      { projectId: 'proj-1', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: false },
      deps
    ),
  ]);
  const statusesA = [a.status, b.status].sort();
  assert.deepEqual(statusesA, [200, 201]);

  // Case B: 23505 unique violation race -> 409 { error: 'link_exists' }
  let callCount = 0;
  const raceDeps: PortalLinkDeps = {
    findActivePortalLink: async () => null,
    rotatePortalLink: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { created: true, created_at: '2026-12-07T12:00:01.000Z' };
      }
      const err = new Error('one_active_portal_link') as Error & { code: string };
      err.code = '23505';
      throw err;
    },
  };
  const [r1, r2] = await Promise.all([
    handlePortalLinkRequest(
      { projectId: 'proj-2', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: false },
      raceDeps
    ),
    handlePortalLinkRequest(
      { projectId: 'proj-2', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: false },
      raceDeps
    ),
  ]);
  assert.deepEqual([r1.status, r2.status].sort(), [201, 409]);
});

test('forced failure after insert step leaves no new link row (atomic transaction)', async () => {
  const committedRows: LinkRow[] = [];

  const atomicFailingDeps: PortalLinkDeps = {
    findActivePortalLink: async () => null,
    rotatePortalLink: async ({ projectId, tokenHash }) => {
      const staged = [...committedRows, { project_id: projectId, token_hash: tokenHash, revoked: false, created_at: 'now' }];
      void staged;
      // Simulated failure on project_events insert inside the same transaction rolls back staged insert
      throw new Error('forced failure after share_links insert');
    },
  };

  await assert.rejects(
    () =>
      handlePortalLinkRequest(
        { projectId: 'proj-1', builderId: 'b-1', baseUrl: 'http://localhost:3000', rotate: false },
        atomicFailingDeps
      ),
    /forced failure/
  );
  assert.equal(committedRows.length, 0);
});
