# UI concept asset relocation plan

Status: planned, not executed. The six approved full-size PNGs remain linked in this checkout. Total: 10,171,172 bytes. This gate must be completed before v3 merges to main.

1. Use GitHub release attachments for the six full-resolution reference images, outside the extension's Git tree. Create a documentation-only `v3-ui-concepts` release referencing an asset-free commit; do not add image blobs to its tag's commit tree. This is a separate asset publication, not the v3 product release.
2. Upload the six files below and verify each downloaded attachment against its SHA-256 and byte size. Update the six links in `docs/v3/README.md` and any other image references only after those URLs work. Optionally keep small compressed review thumbnails with a declared size budget; approved full-resolution originals remain available through the release attachments.
3. Remove the six PNGs from the active extension tree in one reviewed asset-only change. Confirm the source ZIP/install tree contains no full-size concept assets and every documentation link still resolves. Keep the originals in the task artifacts until the external copies are verified.
4. Measure a fresh clone using the actual host install flags/ref selection and inspect reachable objects before M8. Removing files or adding export-ignore does **not** remove old blobs from Git history. A squash into an asset-free main tree avoids adding them through the new main commit, but retained branches/tags may still make them reachable to a clone that fetches those refs. Record that evidence and select a release-history/ref cleanup strategy before claiming the clone-size requirement is met. This plan does not rewrite published history or remove branches.

| File under `docs/v3/assets/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `01-saved-setup.png` | 1,679,901 | `08bedd44dc07a64a219e11fd9def44ffc6ba8ef581a0e1d782b6fc539e44c4ad` |
| `02-scene-and-references.png` | 1,681,167 | `58ce079e261a804955366d6f3dd12dfe90bc4f95c0c37c76a2c268c515686650` |
| `03-progress-and-recovery.png` | 1,448,640 | `32730e3f6be6e21dbc608bf68b1b76dd89b3900735a6c25616cb877b585e7314` |
| `04-image-viewer.png` | 1,827,133 | `a99cb101b5aa49646cc7d948e375dbed84fa355c899401dc10e5f99d6ca11174` |
| `05-quick-correction.png` | 1,707,277 | `f6c4224c678d2bdc6ca45ce76672bd5b17527320caaaa770053ec7113d623d0f` |
| `06-image-details.png` | 1,827,054 | `ddb07f9c358e9a22a2f4ba611f3ffda9ee151cb58baaeb1b2934216a376394bc` |

Acceptance: verified external originals, working six concept links, asset-free runtime/source ZIP, and a measured fresh installation clone with the selected release refs. External upload, file removal and clone-history cleanup remain open; this document alone closes none of them.
