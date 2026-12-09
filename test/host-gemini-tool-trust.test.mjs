import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const exec = promisify(execFile);
const verify = path.resolve('scripts/verify-sillytavern-gemini.mjs');
const patch = path.resolve('scripts/patch-sillytavern-gemini.mjs');
const source = `async function sendMakerSuiteRequest(request, response) {
 const model = String(request.body.model);
 const aspectRatio = String(request.body.request_image_aspect_ratio);
 const imageSize = String(request.body.request_image_resolution);
 const imageGenerationModels = ['gemini-3-pro-image', ];
 const enable = requestImages && imageGenerationModels.includes(model);
}
async function otherHandler() {}
`;

async function hostFixture(root, name, content) {
    const host = path.join(root, name);
    const src = path.join(host, 'src');
    const endpoints = path.join(src, 'endpoints');
    const backends = path.join(endpoints, 'backends');
    await mkdir(backends, { recursive: true });
    const file = path.join(backends, 'chat-completions.js');
    await writeFile(file, content);
    return { host, file, src, endpoints, backends };
}
async function cleanHost(fixture) {
    await unlink(fixture.file);
    await rmdir(fixture.backends); await rmdir(fixture.endpoints); await rmdir(fixture.src); await rmdir(fixture.host);
}

test('verifier refuses host source before any read until trust is explicit', async () => {
    const missing = path.join(tmpdir(), 'cig-verifier-nonexistent-fixture');
    await assert.rejects(exec(process.execPath, [verify, '--host-root', '--trust-host-source']), error => {
        assert.equal(error.code, 2);
        assert.match(error.stderr, /Usage:/);
        assert.doesNotMatch(error.stderr, /ENOENT/);
        return true;
    });
    await assert.rejects(exec(process.execPath, [verify, '--host-root', missing]), error => {
        assert.match(error.stderr, /--trust-host-source/);
        assert.doesNotMatch(error.stderr, /ENOENT/);
        return true;
    });
    await assert.rejects(exec(process.execPath, [verify, '--host-root', missing, '--trust-host-source']), error => {
        assert.match(error.stderr, /ENOENT/);
        return true;
    });
    await assert.rejects(exec(process.execPath, [verify, '--help']), error => {
        assert.match(error.stderr, /--trust-host-source/);
        assert.match(error.stderr, /not a security sandbox/);
        return true;
    });
});

test('two fixture patches produce unique backups and can be rolled back exactly', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'cig-host-script-test-'));
    const one = await hostFixture(root, 'one', source), two = await hostFixture(root, 'two', source);
    const env = { ...process.env, TMP: root, TEMP: root, TMPDIR: root };
    const first = JSON.parse((await exec(process.execPath, [patch, '--host-root', one.host, '--apply'], { env })).stdout);
    const second = JSON.parse((await exec(process.execPath, [patch, '--host-root', two.host, '--apply'], { env })).stdout);
    assert.equal(first.status, 'patched'); assert.equal(second.status, 'patched');
    assert.notEqual(first.backup, second.backup);
    assert.equal(await readFile(first.backup, 'utf8'), source);
    assert.equal(await readFile(second.backup, 'utf8'), source);
    for (const [fixture, result] of [[one, first], [two, second]]) {
        assert.notEqual(await readFile(fixture.file, 'utf8'), source);
        await writeFile(fixture.file, await readFile(result.backup));
        assert.equal(await readFile(fixture.file, 'utf8'), source);
        await unlink(result.backup); await rmdir(path.dirname(result.backup));
        await cleanHost(fixture);
    }
    await rmdir(root);
});

test('acknowledged fixture source reaches the verifier execution path', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'cig-verifier-test-'));
    const fixture = await hostFixture(root, 'host', 'async function sendMakerSuiteRequest() { throw new Error("fixture-executed"); }\n');
    const converter = path.join(fixture.src, 'prompt-converters.js');
    await writeFile(converter, 'function convertGooglePrompt() { return []; }\n');
    await assert.rejects(exec(process.execPath, [verify, '--host-root', fixture.host, '--trust-host-source']), error => {
        assert.match(error.stderr, /fixture-executed/);
        return true;
    });
    await unlink(converter); await cleanHost(fixture); await rmdir(root);
});
