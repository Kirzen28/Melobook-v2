import assert from 'node:assert/strict';
import {
  buildMelobookBundle,
  buildSyncDigest,
  compactDataChannelSdp,
  computeDeltaOps,
  decodeSignalingQr,
  encodeQrFrames,
  encodeSignalingQr,
  mergeDeltaOps,
  parseMelobookBundle,
  QrFrameCollector,
  sanitizeIncomingSong
} from './localSyncProtocol';
import type { Setlist, Song } from '../types';

async function runTests() {
  // 1. Compact SDP & QR signaling round-trip
  const fakeSdp = [
    'v=0',
    'o=- 123 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    'a=ice-ufrag:abcd',
    'a=ice-pwd:123456789012345678901234',
    'a=fingerprint:sha-256 AA:BB:CC',
    'a=setup:actpass',
    'a=mid:0',
    'a=sctp-port:5000',
    'a=candidate:1 1 udp 2122260223 192.168.43.1 54321 typ host',
    'a=candidate:2 1 tcp 1518280447 192.168.43.1 9 typ host tcptype active',
    'a=ignored-extension:foo'
  ].join('\r\n');

  const compacted = compactDataChannelSdp(fakeSdp);
  assert.ok(compacted.includes('typ host'));
  assert.ok(!compacted.includes(' tcp '));
  assert.ok(!compacted.includes('ignored-extension'));

  const encodedSig = await encodeSignalingQr({
    v: 1,
    t: 'o',
    r: 'room_1',
    p: 'dev_leader',
    n: 'Tablette Chef',
    rl: 'leader',
    s: fakeSdp
  });
  const decodedSig = await decodeSignalingQr(encodedSig);
  assert.equal(decodedSig.r, 'room_1');
  assert.equal(decodedSig.rl, 'leader');
  assert.ok(decodedSig.s.includes('m=application'));

  // 2. Multi-frame QR round-trip in out-of-order sequence
  const songA: Song = {
    id: 'song_1',
    groupId: 'grp_1',
    title: 'Grâce Infinie',
    artist: 'Test',
    key: 'G',
    tempo: 72,
    contentChordPro: '{title: Grâce Infinie}\n[G]Amazing [C]grace [G]how sweet the sound\n'.repeat(25),
    updatedAt: '2026-12-26T10:00:00.000Z'
  };
  const setlistA: Setlist = {
    id: 'sl_1',
    groupId: 'grp_1',
    name: 'Culte Dimanche',
    date: '2026-12-27',
    songIds: ['song_1'],
    createdAt: '2026-12-26T09:00:00.000Z'
  };
  const bundle = buildMelobookBundle('grp_1', 'dev_a', 'all', [songA], [setlistA], []);
  const frames = await encodeQrFrames(JSON.stringify(bundle), 'sess1', 200);
  assert.ok(frames.length >= 1);

  const collector = new QrFrameCollector();
  for (const frame of [...frames].reverse()) {
    collector.addFrame(frame);
  }
  assert.equal(collector.getProgress().complete, true);
  const assembled = await collector.assemble();
  const parsedBundle = parseMelobookBundle(assembled);
  assert.equal(parsedBundle.ops.length, 2);

  // Corrupted frame is rejected
  const bad = collector.addFrame(frames[0].replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')));
  assert.equal(bad.accepted, false);

  // 3. Delta computation, LWW merge & conflict detection
  const songALocalNewer: Song = {
    ...songA,
    key: 'A',
    contentChordPro: '[A]Modif locale',
    updatedAt: '2026-12-26T10:01:00.000Z'
  };
  const songARemoteOlder: Song = {
    ...songA,
    key: 'F',
    contentChordPro: '[F]Modif distante',
    updatedAt: '2026-12-26T10:00:30.000Z'
  };
  const digestEmpty = buildSyncDigest([], [], []);
  const opsToSend = computeDeltaOps([songARemoteOlder], [setlistA], [], digestEmpty, 'dev_remote');
  const merged = mergeDeltaOps([songALocalNewer], [], [], opsToSend, 'dev_local', 'grp_1');
  assert.equal(merged.upsertedSetlists.length, 1);
  assert.equal(merged.upsertedSongs.length, 0); // local is newer
  assert.equal(merged.conflicts.length, 1); // within 5 min window & different devices

  // Even when remote is newer within the conflict window, local song is preserved until user resolves
  const songARemoteNewer: Song = {
    ...songA,
    key: 'D',
    contentChordPro: '[D]Modif distante plus récente',
    updatedAt: '2026-12-26T10:02:00.000Z'
  };
  const opsRemoteNewer = computeDeltaOps([songARemoteNewer], [], [], digestEmpty, 'dev_remote');
  const mergedConflict = mergeDeltaOps([songALocalNewer], [], [], opsRemoteNewer, 'dev_local', 'grp_1');
  assert.equal(mergedConflict.upsertedSongs.length, 0);
  assert.equal(mergedConflict.conflicts.length, 1);
  assert.equal(mergedConflict.conflicts[0].localSong.key, 'A');
  assert.equal(mergedConflict.conflicts[0].remoteSong.key, 'D');

  // Tombstone deletes older live song
  const deleteResult = mergeDeltaOps(
    [songALocalNewer],
    [],
    [],
    [{
      opId: 'op_del',
      entityType: 'song',
      id: 'song_1',
      action: 'delete',
      updatedAt: Date.parse('2026-12-26T10:10:00.000Z'),
      deviceId: 'dev_remote',
      rev: 1,
      deletedAt: Date.parse('2026-12-26T10:10:00.000Z')
    }],
    'dev_local',
    'grp_1'
  );
  assert.deepEqual(deleteResult.deletedSongIds, ['song_1']);

  // Sanitization strips invalid song & keeps safe song
  assert.equal(sanitizeIncomingSong({ id: '', title: 'Bad' }, 'grp_1'), null);
  const safe = sanitizeIncomingSong({ id: 's2', title: 'Ok', contentChordPro: '[C]Hello' }, 'grp_1');
  assert.equal(safe?.groupId, 'grp_1');

  console.log('localSyncProtocol tests passed');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
