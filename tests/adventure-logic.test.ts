import assert from 'node:assert/strict';
import { astar, castDamage, fbm, noise2, xpForLevel } from '../src/game/adventure';

assert.equal(xpForLevel(1), 80);
assert.ok(xpForLevel(5) > xpForLevel(4));
assert.equal(castDamage(18, 1), 18);
assert.ok(castDamage(18, 3, true) > castDamage(18, 3));
assert.equal(noise2(3.25, -7.5), noise2(3.25, -7.5), 'noise deterministic');
assert.ok(Math.abs(fbm(1.2, 3.4)) < 1.2);
const pos = [{x:0,z:0},{x:10,z:0},{x:20,z:0},{x:10,z:10}];
const edges = new Map([[0,[1,3]],[1,[0,2]],[2,[1]],[3,[0,2]]]);
const path = astar(0, 2, edges, pos);
assert.equal(path[0], 0); assert.equal(path[path.length - 1], 2);
assert.deepEqual(astar(0, 99, edges, pos), []);
console.log('adventure logic tests: PASS (xp, damage, noise, fbm, A*)');
