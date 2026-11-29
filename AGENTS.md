# C2Tab engineering rules

| Rule | Enforcement |
| --- | --- |
| Read and write saved state through the site or settings store. Use `tests/browser/support/browser-state.mjs` to prepare browser test data. | `npm run lint` restricts IndexedDB to its app and test owners and rejects `localStorage` in both. |
