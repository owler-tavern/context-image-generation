import { extractSceneText } from '../scene-prompt.js';

export function buildCorrectionPrompt({ scene = '', change } = {}) {
    if (typeof change !== 'string' || change.length > 10240) throw new TypeError('Describe the change in 10,240 characters or fewer.');
    const instruction = extractSceneText(change);
    if (!instruction) throw new TypeError('Describe what should change.');
    const original = typeof scene === 'string' && scene.trim() ? extractSceneText(scene) : '';
    const result = [original ? `[Original scene context]:\n${original}` : '[Original scene context]: Use the explicitly supplied source image.',
        `[Requested change — takes precedence over conflicting original scene details]:\n${instruction}`,
        'Preserve the rest of the scene unless the requested change requires otherwise. Generate one new image; do not reproduce a comparison or before/after panel.'].join('\n\n');
    if (result.length > 102400) throw new RangeError('The corrected scene is too long.');
    return result;
}
