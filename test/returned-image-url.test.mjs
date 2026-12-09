import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateReturnedImageUrl as validate } from '../lib/providers/returned-image-url.js';

const reject = (url, base) => assert.throws(() => validate(url, base), (error) => {
    assert.equal(error.constructor, TypeError);
    assert.equal(error.message, 'Invalid returned image URL');
    return true;
});

test('allows public CDN, IPv4 and IPv6 addresses and signed URLs', () => {
    for (const url of [
        'https://cdn.example.com/image.png?signature=a%2Fb&token=x',
        'https://8.8.8.8/image', 'https://[2606:4700:4700::1111]/image',
        'https://[64:ff9b::808:808]/image', 'https://[::ffff:808:808]/image',
        'https://[2001:4860:4860::8888]/image',
    ]) assert.equal(validate(url).href, new URL(url).href);
});

test('rejects private, local, reserved and normalized IPv4 hosts', () => {
    for (const host of ['0.0.0.0', '10.1.2.3', '127.0.0.1', '169.254.169.254',
        '172.16.0.1', '172.31.255.255', '192.168.1.1', '100.64.0.1',
        '198.18.0.1', '224.0.0.1', '255.255.255.255', '0x7f000001',
        '0177.0.0.1', '2130706433', '0xa9fea9fe', '%31%32%37.0.0.1',
        'localhost', 'foo.localhost.', 'foo.local', 'router', 'foo.home.arpa', 'app.internal', 'printer.lan']) {
        reject(`https://${host}/secret`);
    }
    for (const host of ['172.15.0.1', '172.32.0.1', '100.63.255.255', '100.128.0.1']) {
        assert.ok(validate(`https://${host}/`));
    }
});

test('rejects local IPv6, embedded IPv4 and transition addresses', () => {
    for (const host of ['::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'febf::1',
        'fec0::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:a9fe:a9fe',
        '::127.0.0.1', '64:ff9b::a9fe:a9fe', '64:ff9b:1::1',
        '2002:7f00:1::', '2001:0::1', '2001:db8::1', '100::1']) {
        reject(`https://[${host}]/secret`);
    }
});

test('rejects insecure, ambiguous, malformed or credentialed URLs without echoing them', () => {
    for (const url of ['http://example.com/', 'file:///tmp/a', 'https://user:secret@example.com/',
        'https://@example.com/', 'https:////@example.com/', 'https:@example.com/', ' https://@example.com/', 'https://user@example.com/', 'https://example.com\\@127.0.0.1/',
        'https://example.com/\nsecret', 'https://example.com/\u007fsecret', 'not a url', '']) reject(url);
});

test('resolves relative redirects, validating both base and destination', () => {
    assert.equal(validate('../image.png?sig=x', 'https://cdn.example.com/a/b').href,
        'https://cdn.example.com/image.png?sig=x');
    assert.equal(validate('//other.example.net/image', new URL('https://cdn.example.com/a')).hostname, 'other.example.net');
    for (const target of ['http://example.com/', '//127.0.0.1/a', '//user:secret@example.com/', '\\evil']) {
        reject(target, 'https://cdn.example.com/a');
    }
    for (const base of ['https://localhost/', 'http://cdn.example.com/', 'https://user:secret@cdn.example.com/', 'garbage']) {
        reject('/image', base);
        reject('https://cdn.example.com/image', base);
    }
});
