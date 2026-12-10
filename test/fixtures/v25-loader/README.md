# v2.5 loader fixture

Source commit: `a24f157f0b57e17ea7c64d057ee71055953a6281` (manifest version 2.5.0), from this repository. The `lib/` files are unmodified copies of the transitive static imports of the settings, provider and appearance migrations. `loader.js` contains verbatim extracted `DEFAULT_EXTRA_STORY_TOOLS` and its normalizer, `defaultSettings`, and `loadSettings` from that commit, surrounded by a harness that stubs host/UI effects and disables optional feature activation. It uses in-memory settings and never schedules recovery or contacts providers. This is a migration boundary test, not a host startup or image generation test.

The source is distributed under the repository license; see the root LICENSE file. Fixture is vendored so CI needs no Git history or network.

The source files have these Git blob IDs at the pinned commit (LF line endings):

```text
683deee95a7eaaa1845822a1f46adbcbc497ee26 lib/settings-migration-change.js
0a80771b879ddcd8b7f9f4248b3c6fab2f43afcd lib/providers/contracts.js
7088cdd59534e61e85c99130ad16ef69a8cb1e20 lib/providers/custom-connections.js
6511363a1c2547cc64916c5220e6b3c3265cb794 lib/providers/registry.js
3d4a8bfbd9a6e8b691e8037f3cd371a19a8798f1 lib/providers/settings-migration.js
f800512f789ede35f42d5c76f9d9bac1ff4cbb95 lib/rp/appearance-library.js
914dbce6ffcf270264f5a75c964e6b43ebde5393 lib/rp/identities.js
```

The repository license is the Unlicense (public-domain dedication and fallback license); see `LICENSE` at the repository root.
