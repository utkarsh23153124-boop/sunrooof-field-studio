import test from 'node:test';
import assert from 'node:assert/strict';
import {roomNames} from '../survey-storage.js';

test('duplicate picker labels stay distinct without renaming earlier rooms',()=>{
  const rooms=['Kitchen',' kitchen ','Kitchen (2)','Kitchen','Dining  Hall','Dining Hall'].map(name=>({name}));
  const copy=structuredClone(rooms);
  assert.deepEqual(roomNames(rooms),['Kitchen','kitchen (3)','Kitchen (2)','Kitchen (4)','Dining  Hall','Dining Hall (2)']);
  assert.deepEqual(rooms,copy);
});
test('numbered copies fit the 64 character room file limit',()=>{
  const name='a'.repeat(59)+'🌙xyz';
  const next=roomNames([{name},{name}])[1];
  assert.ok(next.length<=64);
  assert.equal(next,'a'.repeat(59)+' (2)');
});
