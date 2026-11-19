import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const index = await readFile(new URL('../index.js', import.meta.url), 'utf8');
const settings = await readFile(new URL('../settings.html', import.meta.url), 'utf8');

test('uses one avatar-reference setting while keeping legacy swipe generation inert', () => {
    assert.match(index, /use_avatars:\s*false/);
    assert.match(index, /captureReferenceContributorSnapshot\(\{[\s\S]*?avatarEnabled: settingsSnapshot\.use_avatars === true/u);
    assert.match(index, /createCapturedReferenceContributors\(\{[\s\S]*?resolveAvatarReferences/u);
    assert.match(index, /cigSettings\.use_char_avatar \|\| cigSettings\.use_user_avatar/);
    assert.match(index, /delete cigSettings\.use_char_avatar/);
    assert.match(index, /delete cigSettings\.use_user_avatar/);
    assert.doesNotMatch(index, /regenerate_on_swipe:\s*false/);
    assert.doesNotMatch(index, /\$\('#cig_regenerate_on_swipe'\)/u);
    assert.doesNotMatch(settings, /id="cig_regenerate_on_swipe"/u);
    assert.match(settings, /id="cig_use_avatars"/);
    assert.match(index, /resolveRouteReferenceCapability\(\{ model: routeModel, transportId: legacyTransport, protocol: customRoute\?\.protocol \}\)/);
    assert.doesNotMatch(settings, /id="cig_use_char_avatar"/);
    assert.doesNotMatch(settings, /id="cig_use_user_avatar"/);
});
