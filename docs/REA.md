# Using REA (morluto/rea) in this project

REA = "Reverse Engineer Anything", rea-agents 7.0.0. It is installed as a CLI on a portable Node 24.23
(`~/tools/node-v24.23.0-win-x64`), because the system Node (24.15) is too old for REA. Call it only through the wrapper:

```bash
bash devtools/rea.sh <command> [args]        # from the project root
bash devtools/rea.sh <command> --help        # exact flags; add --llms for the LLM-readable manifest
```

## Web workflow (tested 2026-12-01 against backcom.io)
1. Start a Chromium with a CDP port. Pick a unique port per agent, 9330 + ticket number:
   `node devtools/rea-browser.cjs 9334 https://backcom.io/vi/tools/position-size-calculator &`
   (run from `devtools/`; wait for the "CDP ready" line).
2. Get the target id: `bash devtools/rea.sh list-browser-targets http://127.0.0.1:9334 --json` → `normalized_result.targets[].target_id`.
3. Analyse the page bundle (scripts, endpoints, inferred routes):
   `bash devtools/rea.sh analyze-web-bundle http://127.0.0.1:9334 <targetId> --observation-ms 3000 --detail summary --evidence_output docs/research/<ticket>/<page>-bundle.json`
   (the evidence file must not already exist). Example finding: the account checker calls `/api/account-check`.
4. Other useful commands:
   - `inspect-web-page`: passive DOM/runtime inspection of one page.
   - `capture-browser-scenario` + `validate-browser-scenario`: scripted user flow (click, type), recorded as Evidence, with network.
   - `observe-web-session`: record network and navigation while you drive the page yourself.
   - `inspect-web-event-listeners`: find the handler source behind a CSS selector (e.g. a calculator button).
   - `export-web-scripts`, then `recover-javascript-sources` / `trace-javascript-semantics`: get readable modules for one feature.
   - `compare-static-and-observed-endpoints`: static endpoints vs a HAR, to confirm which API calls really happen.
   - `capture-web-screenshot` + `compare-web-screenshots`: evidence-backed visual comparison between source and local pages.
   - `build-reconstruction-obligation-ledger`: produce the list of behaviours a rebuild must satisfy, each backed by Evidence.
     Use it as the checklist for "logic 100%".
5. Kill your browser when done. Only kill the process you started (match `rea-browser.cjs <your port>`), because other agents are running too.

Keep Evidence bundles under `docs/research/<ticket>/`. Cite their evidence ids in NOTES.md for every reconstructed behaviour.
