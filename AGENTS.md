# Repository Guidelines

## Technology Stack

This repository is a Node.js application using Express 4 and body-parser. The server and browser code use JavaScript with CommonJS modules. The browser UI is plain HTML, CSS, and JavaScript. Application records are stored in a JSON file.

## Module Map

- `server.js` creates the Express app, serves `public/`, and mounts routers.
- `routes/` contains order, product, customer, and report APIs.
- `lib/` contains order, pricing, tax, coupon, inventory, ledger, invoice, date, report, and JSON store logic.
- `public/` contains `index.html`, `js/app.js`, and `css/style.css`.
- `config.js` contains port, shop, tax, inventory, and coupon settings.
- `data/db.json` stores products, orders, customers, settlements, and audit records. Treat it as protected operational data.
- `docs/` contains `shopledger-architecture.svg`.

## Project Commands

- `npm start` — runs `node server.js`; the app listens on port 3000 unless `PORT` is set.
- `npm test` — currently a placeholder that prints “Error: no test specified” and exits with status 1. The invoice tests use Node’s built-in runner and can be run with `node --test`.

## Mandatory Workshop Rules

- **Characterization tests first:** Before changing existing behaviour, inspect the current behaviour and write characterization tests that capture it. No test framework is installed; propose a minimal approach using Node.js built-in test/assert facilities without adding dependencies. Do not proceed with a behaviour change until the existing behaviour is captured.
- **One module only:** Change only the module the ticket is about. Do not bundle unrelated module changes into one task.
- **Tests must never touch `data/db.json`:** Tests must not edit, overwrite, delete, reset, regenerate, or otherwise write to this protected file. Preserve its existing contents during all work.
- **Add no dependencies:** Do not add any dependencies.

## Coding Conventions

Follow the existing JavaScript style: CommonJS (`require`/`module.exports`), two-space indentation, semicolons, and single-quoted strings. Keep HTTP handling in `routes/` and reusable business logic in `lib/`. Existing filenames are concise and lowercase. No formatter or linter is configured.

## Repository History

Recent commits use short, lowercase summaries, such as `invoice page for accountant` and `customer khata credit ledger and order cancellation`.
