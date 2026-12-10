# M8 candidate packaging evidence

Preparation only, 2026-12-10. Six readable 1536×1024 JPEG concept previews total 1,227,051 bytes versus 10,171,172 bytes for the original PNGs. Decode/contact-sheet/full-image review passed. All current Markdown concept links point to JPEGs; the originals remain in the pinned M7 Git revision and existing reachable history.

The candidate keeps the six compressed review previews in its source ZIP so relative documentation links work. It therefore does not meet the earlier asset-free ZIP target. Externally hosted originals are not published; no remote branch was removed and no Git history was rewritten. Default full clones can still download the old blobs. These limits are explicit release gates, not a claim that current-tree compression solves history size.

A simulated working-tree ZIP initially measured 1,513,597 bytes compressed / 2,210,355 uncompressed / 123 files before final preparation docs/helper. Its integrity and manifest entrypoints passed. That measurement is not the final git archive. The exact committed archive, import closure and isolated no-local single-branch clone are measured into task artifacts and the preparation PR after commit; a clone through the actual host installer flags remains unverified.

Historical-loader fixtures and tests are excluded by the existing `/test/ export-ignore`. They do not resurrect retired appearance/story modules in runtime. The production delta is the explicit avatar compatibility writer; the manifest remains 2.5.0. Actual live installation and rollback use an isolated profile and still require the acceptance record.
