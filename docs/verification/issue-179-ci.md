# API #179 Web companion CI record

The proportional certificate display remains unchanged. Paired browser/thumbnail evidence is recorded in the awards loading plan and API PR245.

- Exact implementation 141a27e48ae394262aad1666e3a41ee442e922c7: [PR CI48449851192](https://github.com/gduf-community/ai-data-competitions-ui/actions/runs/48449851192) and [explicit API c07ed37 pairing CI48469376675](https://github.com/gduf-community/ai-data-competitions-ui/actions/runs/48469376675) succeeded.
- The older push run48449677161 failed its security baseline lookup after this task rewrote its own evidence commit. The PR and explicit-pair runs did not reproduce a source or security-control failure. That failed run is retained, not relabeled as success.
- This follow-up documentation commit retains the failure explanation and gives the PR a normal reachable push comparison. No code, workflow, baseline, or security exception changes.

These are CI/local synthetic results. Real OSS, historical image backfill, true-device and production resource acceptance remain outside this delivery.
The first follow-up documentation head (66ef18a) failed the documentation reachability check because this page was not linked from the index. The current commit adds that index link and runs the existing checker; no check is disabled.
