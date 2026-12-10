# Pinned current-main 1.7.1 loader

`loader.js` contains verbatim `defaultSettings`, `getProviderApiKey`, `getProviderModelEntries`, `updateModelDropdown`, and `loadSettings` extracted with `git show 23d82eca5b175c19efc013ab1ccae6153701a50e:index.js`. The pinned manifest identifies version 1.7.1; the historical index header still says 1.3.3. `provenance.json` records source commit, exact Git blobs, and harness checksum. `lib/providers/{registry,ui-projection,model-manager}.js` are unmodified transitive dependencies from that commit. No current provider implementation is substituted.

The harness supplies isolated in-memory extension settings, counts saves, and stubs jQuery rendering, image-size visibility, provider-specific rendering, model-manager rendering, and gallery rendering. It preserves the authentic model-selection mutation in `updateModelDropdown`; jQuery methods only chain. It never runs host bootstrapping or generation. Each call clones its input and output to represent a serialized settings boundary. UI usability is checked only through the historical pure UI projection, not a real installed host.

Reproduction: `node --test test/v3-upgrade-rollback.test.mjs` from the repository root. The fixture is vendored so normal test execution requires neither Git history nor network. Source is covered by the repository's Unlicense; see root `LICENSE`.
