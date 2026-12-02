import assert from 'node:assert/strict';
import type { RoadmapItem } from '../types';
import {
  DEFAULT_ROADMAP_FEATURES,
  ROADMAP_COLUMNS,
  ROADMAP_DESCRIPTION_MAX,
  ROADMAP_FEATURE_NAME_MAX,
  ROADMAP_MAX_IMAGES,
  ROADMAP_TITLE_MAX,
  canChangeRoadmapStatus,
  canEditRoadmapItem,
  formatRoadmapDate,
  isMainAppAdmin,
  moveRoadmapItemStatus,
  resolveRoadmapItemFeatureName,
  sanitizeRoadmapComment,
  sanitizeRoadmapFeatureName,
  sanitizeRoadmapInput
} from './roadmapUtils';

// 1. Columns structure
assert.deepEqual(
  ROADMAP_COLUMNS.map(c => c.id),
  ['idea_bug', 'planned', 'in_progress', 'live']
);
assert.equal(ROADMAP_COLUMNS[1].label, 'Planifié');

// 2. Main admin detection & status change permissions
assert.equal(isMainAppAdmin('kriveravelasquez@rivera-marketing.com'), true);
assert.equal(isMainAppAdmin('KRIVERAVELASQUEZ@RIVERA-MARKETING.COM '), true);
assert.equal(isMainAppAdmin('member@example.com'), false);
assert.equal(isMainAppAdmin(null), false);

assert.equal(canChangeRoadmapStatus('kriveravelasquez@rivera-marketing.com', false), true);
assert.equal(canChangeRoadmapStatus('kriveravelasquez@rivera-marketing.com', true), false);
assert.equal(canChangeRoadmapStatus('other@example.com', false), false);

// 3. Author edit permissions
assert.equal(canEditRoadmapItem({ authorId: 'u1' }, 'u1', false), true);
assert.equal(canEditRoadmapItem({ authorId: 'u1' }, 'u2', false), false);
assert.equal(canEditRoadmapItem({ authorId: 'u1' }, 'u1', true), false);
assert.equal(canEditRoadmapItem({ authorId: 'u1' }, null, false), false);

// 4. Input sanitization & image limits
const sanitized = sanitizeRoadmapInput({
  title: '  ' + 'A'.repeat(ROADMAP_TITLE_MAX + 20),
  description: '  ' + 'B'.repeat(ROADMAP_DESCRIPTION_MAX + 20),
  category: 'bug',
  images: ['img1', 'img2', 'img3', 'img4']
});
assert.equal(sanitized.title.length, ROADMAP_TITLE_MAX);
assert.equal(sanitized.description.length, ROADMAP_DESCRIPTION_MAX);
assert.equal(sanitized.category, 'bug');
assert.equal(sanitized.images.length, ROADMAP_MAX_IMAGES);

assert.throws(() =>
  sanitizeRoadmapInput({ title: '   ', description: 'ok', category: 'idea', images: [] })
);
assert.throws(() =>
  sanitizeRoadmapInput({ title: 'ok', description: '   ', category: 'idea', images: [] })
);
assert.throws(() => sanitizeRoadmapComment('   '));
assert.equal(sanitizeRoadmapComment('  Super idée !  '), 'Super idée !');

// 5. Date formatting
const now = 1700000000000;
assert.equal(formatRoadmapDate(new Date(now - 30_000), now), 'À l’instant');
assert.equal(formatRoadmapDate(new Date(now - 5 * 60_000), now), 'Il y a 5 min');
assert.equal(formatRoadmapDate(new Date(now - 3 * 3600_000), now), 'Il y a 3 h');
assert.equal(formatRoadmapDate(new Date(now - 2 * 86400_000), now), 'Il y a 2 j');

// 6. Feature sanitization & resolution
assert.ok(DEFAULT_ROADMAP_FEATURES.length >= 5);
assert.equal(sanitizeRoadmapFeatureName('  Planning & Répétitions  '), 'Planning & Répétitions');
assert.equal(
  sanitizeRoadmapFeatureName('X'.repeat(ROADMAP_FEATURE_NAME_MAX + 15)).length,
  ROADMAP_FEATURE_NAME_MAX
);
assert.throws(() => sanitizeRoadmapFeatureName('   '));

const withFeature = sanitizeRoadmapInput({
  title: 'Test',
  description: 'Desc',
  category: 'idea',
  featureId: 'feat_planning',
  featureName: 'Planning & Répétitions',
  images: []
});
assert.equal(withFeature.featureId, 'feat_planning');
assert.equal(withFeature.featureName, 'Planning & Répétitions');

const invalidFeature = sanitizeRoadmapInput({
  title: 'Test',
  description: 'Desc',
  category: 'idea',
  featureId: 'bad id with spaces!',
  featureName: 'Planning',
  images: []
});
assert.equal(invalidFeature.featureId, null);
assert.equal(invalidFeature.featureName, null);

assert.equal(
  resolveRoadmapItemFeatureName(
    { featureId: 'feat_planning', featureName: 'Ancien nom' },
    [{ id: 'feat_planning', name: 'Planning (nouveau)' }]
  ),
  'Planning (nouveau)'
);
assert.equal(
  resolveRoadmapItemFeatureName(
    { featureId: 'feat_deleted', featureName: 'Module archivé' },
    [{ id: 'feat_planning', name: 'Planning' }]
  ),
  'Module archivé'
);
assert.equal(
  resolveRoadmapItemFeatureName({ featureId: null, featureName: null }, []),
  null
);

// 7. Optimistic status move helper
const sampleItems: RoadmapItem[] = [
  {
    id: 'rm_1',
    title: 'One',
    description: 'Desc',
    category: 'idea',
    status: 'idea_bug',
    images: [],
    authorId: 'u1',
    authorName: 'Alice',
    likesCount: 0,
    commentsCount: 0,
    createdAt: null,
    updatedAt: null
  },
  {
    id: 'rm_2',
    title: 'Two',
    description: 'Desc',
    category: 'bug',
    status: 'in_progress',
    images: [],
    authorId: 'u2',
    authorName: 'Bob',
    likesCount: 1,
    commentsCount: 0,
    createdAt: null,
    updatedAt: null
  }
];
const moved = moveRoadmapItemStatus(sampleItems, 'rm_1', 'live');
assert.equal(moved[0].status, 'live');
assert.equal(moved[1].status, 'in_progress');
const reverted = moveRoadmapItemStatus(moved, 'rm_1', 'idea_bug');
assert.equal(reverted[0].status, 'idea_bug');
assert.strictEqual(moveRoadmapItemStatus(sampleItems, 'rm_2', 'in_progress')[1], sampleItems[1]);

console.log('roadmapUtils self-check passed');
