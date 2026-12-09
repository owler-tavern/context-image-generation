# Host Gemini developer tools: trust and backups

The verifier executes functions extracted from the supplied SillyTavern source in `node:vm`. Node's VM is not a security boundary. Only run it on host source you trust with the same privileges as your user account. The verifier requires an explicit acknowledgment before it reads or executes that source:

```sh
node scripts/verify-sillytavern-gemini.mjs --host-root <SillyTavern-root> --trust-host-source
```

The harness replaces its expected `fetch` with a recorder, but stubbed provider calls do not make untrusted JavaScript safe or guarantee that it cannot access the environment or perform other I/O. No ownership or authenticity check is performed.

The separate patch tool reads a recognized host handler and, only with `--apply`, writes a backup before modifying it. Each application creates a unique `cig-host-backup-` directory directly under the system temporary directory using `mkdtemp` and reports the full backup path. To roll back, stop the host and restore the reported backup over the patched host file, after confirming both paths. The tool checks whether the host file changed after its initial read, but concurrent changes remain possible. Keep backups as long as needed.

Fixture tests verify refusal without acknowledgment, unique backups and exact rollback. They do not execute an installed host or make provider requests.
