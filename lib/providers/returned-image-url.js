// This policy applies only to untrusted URLs returned for image downloads.
// Browser code cannot resolve or pin DNS: a public-looking hostname can resolve
// or rebind to a private address. Server-side network filtering is also needed.
const INVALID_URL = 'Invalid returned image URL';
const unsafeCharacters = /[\u0000-\u001f\u007f-\u009f\\]/;

function isUnsafeIpv4(parts) {
    const [a, b, c] = parts;
    return a === 0 || a === 10 || a === 127 || a >= 224
        || (a === 100 && b >= 64 && b <= 127)
        || (a === 169 && b === 254)
        || (a === 172 && b >= 16 && b <= 31)
        || (a === 192 && b === 168)
        || (a === 192 && b === 0 && (c === 0 || c === 2))
        || (a === 192 && b === 88 && c === 99)
        || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
        || (a === 203 && b === 0 && c === 113);
}

function ipv6Parts(host) {
    const address = host.slice(1, -1);
    const [left, right] = address.split('::');
    const head = left ? left.split(':').map((v) => parseInt(v, 16)) : [];
    if (right === undefined) return head;
    const tail = right ? right.split(':').map((v) => parseInt(v, 16)) : [];
    return [...head, ...Array(8 - head.length - tail.length).fill(0), ...tail];
}

function isUnsafeIpv6(host) {
    const p = ipv6Parts(host);
    const firstFiveZero = p.slice(0, 5).every((n) => n === 0);
    // Unspecified, loopback, IPv4-compatible and IPv4-mapped addresses.
    if (firstFiveZero && (p[5] === 0 || p[5] === 0xffff)) {
        return isUnsafeIpv4([p[6] >> 8, p[6] & 255, p[7] >> 8, p[7] & 255]);
    }
    // The well-known NAT64 prefix embeds an IPv4 address in the last 32 bits.
    if (p[0] === 0x64 && p[1] === 0xff9b && p.slice(2, 6).every((n) => n === 0)) {
        return isUnsafeIpv4([p[6] >> 8, p[6] & 255, p[7] >> 8, p[7] & 255]);
    }
    // 6to4 embeds an IPv4 destination in the next 32 bits.
    if (p[0] === 0x2002 && isUnsafeIpv4([p[1] >> 8, p[1] & 255, p[2] >> 8, p[2] & 255])) return true;
    return (p[0] & 0xfe00) === 0xfc00 // unique local
        || (p[0] & 0xffc0) === 0xfe80 // link-local
        || (p[0] & 0xffc0) === 0xfec0 // deprecated site-local
        || (p[0] & 0xff00) === 0xff00 // multicast
        || (p[0] === 0x64 && p[1] === 0xff9b && p[2] === 1) // local-use NAT64
        || (p[0] === 0x100 && p[1] === 0 && p[2] === 0 && (p[3] === 0 || p[3] === 1))
        || (p[0] === 0x2001 && p[1] === 0) // Teredo can encode a private IPv4 address
        || (p[0] === 0x2001 && p[1] === 0xdb8) // documentation
        || (p[0] === 0x2001 && p[1] === 2 && p[2] === 0); // benchmarking
}

function checkUrl(raw, base) {
    if (typeof raw !== 'string' || !raw || raw.length > 16384 || raw.trim() !== raw || unsafeCharacters.test(raw)) throw new TypeError(INVALID_URL);
    // URL parsing discards empty userinfo, so reject the delimiter itself too.
    if (/^(?:[a-z][a-z\d+.-]*:\/*|\/\/)[^/?#]*@/i.test(raw)) throw new TypeError(INVALID_URL);
    const url = base === undefined ? new URL(raw) : new URL(raw, base);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (url.protocol !== 'https:' || url.username || url.password || !host) throw new TypeError(INVALID_URL);
    if (host.startsWith('[')) {
        if (isUnsafeIpv6(host)) throw new TypeError(INVALID_URL);
    } else if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        if (isUnsafeIpv4(host.split('.').map(Number))) throw new TypeError(INVALID_URL);
    } else {
        const localSuffixes = ['localhost', 'local', 'home.arpa', 'internal', 'lan'];
        if (!host.includes('.') || host.split('.').some(label => !label) || localSuffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))) {
            throw new TypeError(INVALID_URL);
        }
    }
    return url;
}

export function validateReturnedImageUrl(rawUrl, baseUrl) {
    try {
        const base = baseUrl === undefined ? undefined : checkUrl(String(baseUrl));
        return checkUrl(rawUrl, base);
    } catch {
        // Never include signed URLs, userinfo, or native URL parser errors.
        throw new TypeError(INVALID_URL);
    }
}
