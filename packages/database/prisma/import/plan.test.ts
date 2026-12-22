import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  diff,
  planTags,
  runStatus,
  sortedHours,
  type CurrentTag,
} from './plan';

describe('diff', () => {
  it('returns null when nothing changed', () => {
    assert.equal(
      diff({ name: 'A', price: 20 }, { name: 'A', price: 20 }),
      null,
    );
  });

  it('lists each changed field with its old and new value', () => {
    assert.deepEqual(diff({ name: 'A', price: 20 }, { name: 'A', price: 25 }), {
      price: { from: 20, to: 25 },
    });
  });

  it('compares lists by value', () => {
    assert.equal(
      diff({ tags: ['cozy', 'wifi'] }, { tags: ['cozy', 'wifi'] }),
      null,
    );
    assert.deepEqual(diff({ tags: ['cozy'] }, { tags: ['cozy', 'wifi'] }), {
      tags: { from: ['cozy'], to: ['cozy', 'wifi'] },
    });
  });

  it('treats a value becoming null as a change', () => {
    assert.deepEqual(diff({ phone: '+961 1 234 567' }, { phone: null }), {
      phone: { from: '+961 1 234 567', to: null },
    });
  });
});

describe('sortedHours', () => {
  it('orders by day, then opening time, and drops other fields', () => {
    const rows = [
      { dayOfWeek: 2, opensAt: 720, closesAt: 1380, id: 'x' },
      { dayOfWeek: 0, opensAt: 1080, closesAt: 1380 },
      { dayOfWeek: 0, opensAt: 480, closesAt: 900 },
    ];
    assert.deepEqual(sortedHours(rows), [
      { dayOfWeek: 0, opensAt: 480, closesAt: 900 },
      { dayOfWeek: 0, opensAt: 1080, closesAt: 1380 },
      { dayOfWeek: 2, opensAt: 720, closesAt: 1380 },
    ]);
  });
});

describe('planTags', () => {
  const tag = (
    tagId: string,
    source: CurrentTag['source'],
    active = true,
  ): CurrentTag => ({
    id: `row-${tagId}`,
    tagId,
    source,
    active,
  });

  it('adds wanted tags the branch has no row for', () => {
    assert.deepEqual(planTags([tag('cozy', 'IMPORT')], ['cozy', 'wifi']), {
      add: ['wifi'],
      remove: [],
    });
  });

  it('removes an imported tag the file no longer lists', () => {
    assert.deepEqual(
      planTags([tag('cozy', 'IMPORT'), tag('wifi', 'IMPORT')], ['cozy']),
      {
        add: [],
        remove: ['row-wifi'],
      },
    );
  });

  it('never brings back a tag someone removed', () => {
    assert.deepEqual(planTags([tag('cozy', 'IMPORT', false)], ['cozy']), {
      add: [],
      remove: [],
    });
  });

  it("leaves owners', admins' and AI tags alone", () => {
    const current = [
      tag('quiet', 'OWNER'),
      tag('rooftop', 'ADMIN'),
      tag('lively', 'AI'),
    ];
    assert.deepEqual(planTags(current, []), { add: [], remove: [] });
  });
});

describe('runStatus', () => {
  it('succeeds when no restaurant failed', () => {
    assert.equal(runStatus(50, 0), 'SUCCEEDED');
    assert.equal(runStatus(0, 0), 'SUCCEEDED');
  });

  it('is partial when some restaurants failed', () => {
    assert.equal(runStatus(50, 3), 'PARTIAL');
  });

  it('fails when every restaurant failed', () => {
    assert.equal(runStatus(2, 2), 'FAILED');
  });
});
