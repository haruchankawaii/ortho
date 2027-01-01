# Ortho — Architectural Drafting, Live RAB, Linter & AI-Native CAD in Blood

## Architecture Invariants
- **Pure Sans-I/O Kernel (`caps: []`):** `ortho_core`, `ortho_geom`, `ortho_lint`, `ortho_rab`, `ortho_export`, and `ortho_wasm` declare zero OS capabilities and zero FFI imports.
- **Exact Integer Millimeters:** All world geometry coordinates use `PtMm { x: i64, y: i64 }` (`1000 = 1 m`) to eliminate floating-point snapping/closure drift.
- **Exact Money Math:** All RAB / BOQ Rupiah calculations use `decimal.Decimal` (`pkg/decimal`), never `f32`/`f64`.
- **Self-Verified PDF Output:** `ortho_export` generates pure-Blood PDF 1.7 vector blueprints compressed with `std.compress.deflate` and verifies every output in tests via `pkg/pdf.parse_doc`, `pdf.check_doc`, and `pdf.extract_all_text`.
- **Blood v0.0.30 Conventions:**
  - `pub` on exported items/fields, `priv` on hidden helpers/fields.
  - `let x = ...` (mutable by default; never `let mut`).
  - `needs { ... } fails { ... }` after `-> RetType`.
  - No `/* */` comments; use `//` or `///`.
  - Use `.Some(v)` / `.None` / `.Ok(v)` / `.Err(e)` in expressions.
  - Pattern shorthand `{ CONST }` always binds a local (`#7118`); write `{ CONST: CONST }` to match a const or unit variant.

## Commands
- `blood pkg lock` — lock Blood first-party packages (`math`, `graph`, `decimal`, `svg`, `image`, `pdf`, `mcp`, `mcp.stdio`, `verify`).
- `blood test` — run full incremental test suite.
- `blood check && blood lint` — full workspace verification gate.
- `blood build ortho_cli.main -o dist/ortho.exe` — native Windows CLI & MCP binary.
- `blood build ortho_wasm --target wasm32 --emit cdylib -o web/public/ortho.wasm` — WebAssembly engine for browser UI.
- `bun web/server.ts` — launch local Ortho Web UI.

## Git Workflow
- Remote `origin`: `git@github.com:haruchankawaii/ortho.git` (branch `main`).
- Commit and push every verified change cleanly after `blood check` and `blood test` pass.
