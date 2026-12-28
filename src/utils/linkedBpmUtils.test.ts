import assert from 'node:assert/strict';
import type { Song } from '../types';
import {
  analyzeLinkedBpmMerge,
  collectLinkedGroupIds,
  extractValidBpmFromPatch,
  getValidSongBpm,
} from './linkedBpmUtils';

const makeSong = (id: string, title: string, opts: Partial<Song> = {}): Song =>
  ({
    id,
    groupId: 'g1',
    title,
    artist: opts.artist || 'Artist',
    contentChordPro: '',
    tags: [],
    createdAt: '',
    updatedAt: '',
    ...opts,
  }) as Song;

// BPM extraction & bounds
assert.equal(getValidSongBpm(makeSong('1', 'A', { bpm: 78, tempo: 120 })), 78);
assert.equal(getValidSongBpm(makeSong('1', 'A', { tempo: 140 })), 140);
assert.equal(getValidSongBpm(makeSong('1', 'A', { tempo: 0 })), null);
assert.equal(extractValidBpmFromPatch({ title: 'Only title' }), null);
assert.equal(extractValidBpmFromPatch({ tempo: 156 }), 156);
assert.equal(extractValidBpmFromPatch({ bpm: 29 }), null);

// No BPM anywhere -> none
const s1 = makeSong('s1', 'Song FR');
const s2 = makeSong('s2', 'Song EN');
assert.deepEqual(analyzeLinkedBpmMerge([s1, s2], ['s1', 's2']), { status: 'none' });

// Only one song has BPM -> auto propagate
const s3 = makeSong('s3', 'Song FR', { tempo: 140 });
const s4 = makeSong('s4', 'Song EN');
assert.deepEqual(analyzeLinkedBpmMerge([s3, s4], ['s3', 's4']), { status: 'auto', bpm: 140 });

// Identical BPMs -> auto (no modal)
const s5 = makeSong('s5', 'Song FR', { bpm: 78, tempo: 78 });
const s6 = makeSong('s6', 'Song EN', { tempo: 78 });
assert.deepEqual(analyzeLinkedBpmMerge([s5, s6], ['s5', 's6']), { status: 'auto', bpm: 78 });

// Different BPMs -> conflict with grouped options sorted by BPM
const s7 = makeSong('s7', 'Celebrate Jesus', { tempo: 156, language: 'English' });
const s8 = makeSong('s8', 'Célébrez Jésus', { bpm: 78, tempo: 78, language: 'Français' });
const conflict = analyzeLinkedBpmMerge([s7, s8], ['s7', 's8']);
assert.equal(conflict.status, 'conflict');
if (conflict.status === 'conflict') {
  assert.equal(conflict.options.length, 2);
  assert.equal(conflict.options[0].bpm, 78);
  assert.equal(conflict.options[0].songs[0].id, 's8');
  assert.equal(conflict.options[1].bpm, 156);
  assert.equal(conflict.options[1].songs[0].id, 's7');
}

// Transitive linked group traversal (including one-way back-reference)
const a = makeSong('a', 'A', { linkedSongIds: ['b'] });
const b = makeSong('b', 'B', { linkedSongIds: [] });
const c = makeSong('c', 'C', { linkedSongIds: ['b'] });
const d = makeSong('d', 'D');
const group = collectLinkedGroupIds([a, b, c, d], ['a']).sort();
assert.deepEqual(group, ['a', 'b', 'c']);

console.log('linkedBpmUtils tests passed');
