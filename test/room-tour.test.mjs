import test from 'node:test';
import assert from 'node:assert/strict';
import {daylightClock} from '../room-tour.js';

test('daylight export limits redundant paints and holds its place across a long stall',()=>{
  const tick=daylightClock();
  assert.equal(tick(5000),0);
  assert.equal(tick(5016),null);
  assert.equal(tick(5050),50);
  assert.equal(tick(35050),150);
  let last=150;
  for(let t=35100;t<=51000;t+=50)last=tick(t);
  assert.equal(last,16100);
});
