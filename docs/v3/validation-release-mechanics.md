# Release mechanics dry run

Verified 2026-12-10 against clean v3 commit `560afbfb63e38d28e0d2fc995c732b1ac24dea05` and main `23d82eca5b175c19efc013ab1ccae6153701a50e`. This is local release-mechanics validation, not a published release or installed-host acceptance. The candidate manifest remains **2.5.0**. Uncommitted validation tests, reports, dependency changes, and this helper are not in the candidate ZIP.

## Scope and isolation

The opt-in helper `test/helpers/v3-release-dry-run.mjs` created disposable full HTTPS clones only under the assigned artifact root's `v3-validation/release` directory. It refuses to reuse an existing clone, verifies output stays under that directory, and never pushes, rewrites history, edits the installed profile, or invokes a provider. No package script or production import invokes it. The original worktree's HEAD, every existing ref, and main were captured before and after and matched exactly. Remote heads and tags from `git ls-remote` also matched before and after.

The canonical passing evidence is **`release/verified/`**, containing `release-mechanics.json`, `archive-entries.txt`, `candidate-560afbf.zip`, and `full-remote-clone/`. JSON includes every Git command, working directory, exit code, duration, stdout/stderr, inventories, runtime dependency edges, refs, and tree hashes. `release/` retains the first successful mechanics run; `release/final/failure.json` retains an additional integrity check that exposed platform line-ending conversion, described below. These directories are disposable local evidence, not release branches or tags in the real repository.

Environment: Windows `10.0.26300`, Node `v24.14.0`, Git `2.54.0.windows.1`, Intel Core i5-9300H at 2.40 GHz. The Windows system Git setting is `core.autocrlf=true`. File sizes below are summed logical file lengths, not filesystem allocated space or network transfer bytes. Timing is a single local observation.

## Fresh default full remote clone

The command was an ordinary remote clone with no shallow, single-branch, filter, reference, local-object, or alternate-object options:

```text
git clone https://github.com/owler-tavern/context-image-generation.git <artifact-root>/v3-validation/release/verified/full-remote-clone
git checkout v3
```

The clone initially checked out main at the pinned main commit. `checkout v3` created its local tracking branch and resolved to the exact pinned v3 commit. `--is-shallow-repository` returned `false`; `.git/objects/info/alternates` was absent. Clone duration was 1.22 seconds. This exercises the default full-clone installation shape requested for comparison with SillyTavern; it does not execute a particular installed host's installer or establish its current flags/ref handling.

| Measurement | Files | Logical bytes |
| --- | ---: | ---: |
| Fresh clone `.git`, initial main checkout | 28 | 12,142,702 |
| Fresh main checkout, excluding `.git` | 29 | 145,756 |
| `.git` after `checkout v3`, before local simulation | 30 | 12,169,667 |
| v3 checkout, excluding `.git` | 287 | 3,228,115 |
| Clean committed-byte ZIP, compressed | 129 files plus 13 directory entries | 1,525,511 |
| ZIP file payload, uncompressed | 129 | 2,232,531 |

`git count-objects -v` reported 3,284 packed objects in one pack, `size-pack: 11814` KiB, with zero loose objects or garbage before the local simulation. No shallow comparison is presented as equivalent to this full clone.

## Candidate archive and runtime closure

The final ZIP is generated directly from the clean pinned commit, with command-local line-ending conversion disabled:

```text
git -c core.autocrlf=false archive --format=zip --output=<artifact-root>/v3-validation/release/verified/candidate-560afbf.zip 560afbfb63e38d28e0d2fc995c732b1ac24dea05
```

SHA-256: `edf54b8eb780c219a52dd2b50904942cb79980e7cd0132c2aba6e407933b2ae8`.

The helper enumerated all 142 ZIP entries, decompressed every file, checked decompressed lengths, rejected duplicate/traversal paths, and verified **every file's Git blob hash equals its path's blob at 560afbf**. It verified the transitive static literal JavaScript import/export closure from manifest `index.js`: 78 modules present. It separately followed stylesheet `url()` imports: `style.css` and five imported UI stylesheets, all present. `manifest.json`, `settings.html`, and the entrypoint's settings fetch were checked. Eleven out-of-extension host imports are recorded as external dependencies, not expected ZIP members; they are host script/extensions/utils/constants/power-user/openai/popup/group-chat and slash-command modules. No dynamic imports were found in the runtime source inventory. This is dependency/payload verification, not runtime execution or native compatibility acceptance.

Archive assertions exclude `test/`, `tests/`, `.git`, `.github`, `node_modules`, AGENTS, package manifests/lockfile, Playwright configuration, and Git configuration files. The candidate's existing export-ignore rules exclude its historical developer fixtures. The helper also rejects common secret-bearing filenames and scans text files for private-key blocks and high-confidence AWS/GitHub/OpenAI-style credentials; none matched. This bounded scan is not a universal credential audit. ZIP contents are from the committed baseline and contain none of the current uncommitted validation work.

The first archive used the ordinary Windows system configuration and measured 1,526,790 compressed / 2,247,403 uncompressed bytes. A later exact-blob check failed on `DEVELOPER_GUIDE.md`: 9,803 committed bytes versus 9,866 ZIP bytes. This identified Git's platform text conversion under `core.autocrlf=true`, rather than a changed commit tree. The final passing archive uses `-c core.autocrlf=false`; all 129 files then match committed blobs exactly. Both observations remain available as evidence, and only the committed-byte ZIP is the canonical candidate artifact.

## Local candidate tag and ancestry simulation

All tag/branch mutations below occurred only in `release/verified/full-remote-clone`. Per-command Git identity uses `V3 validation dry run <v3-validation@example.invalid>`; real Git configuration was not edited.

1. Annotate local-only tag `v3-validation-candidate-560afbf-local` at exact baseline 560afbf. The tag message explicitly identifies scratch mechanics and says it is not a product release.
2. Create `dryrun-copy-v3` at 560afbf and run `git merge --no-ff -s ours 23d82eca5b175c19efc013ab1ccae6153701a50e`. This records main ancestry while retaining v3's complete tree. It does not combine individual file changes from main.
3. Verify merge parents are exactly baseline v3 followed by baseline main, and its tree hash exactly equals the v3 tree.
4. Create `dryrun-copy-main` at baseline main; run `git merge --ff-only dryrun-copy-v3`; verify the resulting commit and tree equal the simulated merge and baseline v3 tree respectively. An empty `git diff --exit-code 560afbf HEAD` confirms no tree difference.

| Result | Exact value |
| --- | --- |
| Baseline v3 tree, before simulation | `c5f29fb77b5a69bd10e861a7535c9c2286cfb18e` |
| Local simulated merge | `cefa39cd969c0d718ffdc979c18f760da298484d` |
| Tree after ours merge | `c5f29fb77b5a69bd10e861a7535c9c2286cfb18e` |
| Tree after copy-main fast-forward | `c5f29fb77b5a69bd10e861a7535c9c2286cfb18e` |
| Original clone main, before/after | `23d82eca5b175c19efc013ab1ccae6153701a50e` |
| Original repository main, before/after | `23d82eca5b175c19efc013ab1ccae6153701a50e` |
| Original repository HEAD, before/after | `560afbfb63e38d28e0d2fc995c732b1ac24dea05` |

The local tag still resolves to the clean baseline; the original clone `v3` branch still points at that baseline. Only the scratch simulation branches point at the new merge. No root ref was added or changed, no remote tag was created, and no production main merge was performed. The merge commit hash includes local simulation metadata and is not a release candidate revision to publish.

## Historical asset cost and remaining release gates

The default full clone still contains twelve reachable documentation image blobs totaling **11,398,223 raw bytes**: six old PNGs total **10,171,172 bytes**, plus six current JPEG previews total **1,227,051 bytes**. The PNGs remain reachable through existing public history even though the v3 checkout and candidate ZIP carry the compressed JPEGs. Those raw sizes are not additive predictions of compressed pack transfer size. Neither export-ignore nor checkout compression removes historical objects.

The candidate ZIP therefore remains documentation-asset-bearing, not asset-free. No assets were relocated, remote refs deleted, garbage collection used to obscure reachable history, or published history rewritten. Full clone size/asset-history disposition remains a release decision. Manifest 3.0.0/release naming, native-host installation/rollback, live quality/paid route acceptance, and an approved real publication/main operation remain outside this dry run. The local mechanics passing does not close those gates.

To repeat, pass a **new** directory under the assigned release artifact root (existing clones are refused):

```powershell
node test/helpers/v3-release-dry-run.mjs C:/Users/sarat/.codex/visualizations/2026/12/08/01a256ad-2fcd-7d42-97b3-af0e60b0d105/v3-validation/release/repeat-1
```

The helper passed end-to-end in the canonical `verified` run. Its syntax check and whitespace checks for both new assigned files passed. No commits or pushes were performed in the original repository.
