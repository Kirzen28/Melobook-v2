import assert from 'node:assert/strict';
import { PlanningAvailability } from '../types';
import { buildPlanningConflicts, PlanningConflictTarget } from './planningConflicts';

const availMap = new Map<string, PlanningAvailability>([
  [
    '2026-12-27::u1',
    {
      id: '2026-12-27__u1',
      groupId: 'g1',
      date: '2026-12-27',
      uid: 'u1',
      displayName: 'Marie',
      status: 'unavailable'
    }
  ]
]);

const targets: PlanningConflictTarget[] = [
  {
    id: 't1',
    assignmentId: 'a1',
    title: 'Culte matin',
    date: '2026-12-27',
    hasValidDate: true,
    slots: [
      { uid: 'u1', memberName: 'Marie' },
      { uid: 'u2', memberName: 'Lucas' },
      { uid: 'u2', memberName: 'Lucas' } // same event twice -> NOT double-booked
    ]
  },
  {
    id: 't2',
    assignmentId: 'a2',
    title: 'Culte soir',
    date: '2026-12-27',
    hasValidDate: true,
    slots: [{ uid: 'u2', memberName: 'Lucas' }]
  },
  {
    id: 't3',
    assignmentId: 'a3',
    parentAssignmentId: 'a1',
    parentTargetId: 't1',
    title: 'Répétition Culte matin',
    date: '2026-12-27',
    hasValidDate: true,
    slots: [{ uid: 'u2', memberName: 'Lucas' }] // linked rehearsal -> ignored
  }
];

const { byTargetId, datesWithConflicts } = buildPlanningConflicts(targets, availMap);

const c1 = byTargetId.get('t1')!;
assert.equal(c1.unavailableUids.has('u1'), true);
assert.deepEqual(c1.doubleBookedByUid.get('u2'), ['Culte soir']);
assert.equal(c1.conflictCount, 2);
assert.equal(c1.summaryTooltip.includes('Marie (indisponible)'), true);
assert.equal(c1.summaryTooltip.includes('Lucas (déjà sur Culte soir)'), true);

const c2 = byTargetId.get('t2')!;
assert.deepEqual(c2.doubleBookedByUid.get('u2'), ['Culte matin']);
assert.equal(c2.conflictCount, 1);

const c3 = byTargetId.get('t3')!;
assert.deepEqual(c3.doubleBookedByUid.get('u2'), ['Culte soir']);
assert.equal(c3.conflictCount, 1);

assert.equal(datesWithConflicts.has('2026-12-27'), true);
assert.equal(datesWithConflicts.has('2026-12-28'), false);

console.log('planningConflicts tests passed');
