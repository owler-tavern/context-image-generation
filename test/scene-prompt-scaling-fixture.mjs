import assert from 'node:assert/strict';
import { extractSceneText } from '../lib/scene-prompt.js';

const size = Number(process.argv[2]);
for (const source of [
    '<span ' + ' '.repeat(size),
    '<span title="' + "'".repeat(size),
    '<details><summary ' + ' '.repeat(size),
    '[parallel|' + '['.repeat(size),
    '<x '.repeat(Math.floor(size / 3)),
    '<tracker>' + '<div>'.repeat(Math.floor((size - 9) / 14)) + '</absent>'.repeat(Math.floor((size - 9) / 14)),
]) assert.equal(typeof extractSceneText(source), 'string');
assert.equal(extractSceneText('<prose>Before <span title="a > b">story</span>.</prose><tracker>secret</tracker>After.'), 'Before story.\n\nAfter.');
console.log('completed');
