import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNotificationItem, upsertNotificationList } from './NotificationContext';

test('buildNotificationItem normalizes string and object payloads', () => {
  const simple = buildNotificationItem('Enregistré');
  assert.equal(simple.title, 'Enregistré');
  assert.equal(simple.message, '');
  assert.equal(simple.type, 'success');
  assert.equal(simple.duration, 2200);

  const detailed = buildNotificationItem({
    title: 'Erreur réseau',
    message: 'Connexion requise',
    type: 'error',
    duration: 4000
  });
  assert.equal(detailed.title, 'Erreur réseau');
  assert.equal(detailed.message, 'Connexion requise');
  assert.equal(detailed.type, 'error');
  assert.equal(detailed.duration, 4000);
});

test('upsertNotificationList deduplicates by title and caps list at 2 visible toasts', () => {
  const n1 = buildNotificationItem('Un');
  const n2 = buildNotificationItem('Deux');
  const n3 = buildNotificationItem('Trois');
  const n2Updated = buildNotificationItem({ title: 'Deux', message: 'Mis à jour', type: 'info' });

  let list = upsertNotificationList([], n1);
  list = upsertNotificationList(list, n2);
  assert.equal(list.length, 2);

  // Updating existing title replaces in-place without adding duplicate
  list = upsertNotificationList(list, n2Updated);
  assert.equal(list.length, 2);
  assert.equal(list[1].message, 'Mis à jour');

  // Adding a 3rd distinct toast keeps only the 2 most recent
  list = upsertNotificationList(list, n3);
  assert.equal(list.length, 2);
  assert.deepEqual(list.map(n => n.title), ['Deux', 'Trois']);
});
