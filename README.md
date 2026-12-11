# Zig Federal Litigation Suite

Local-first federal litigation workspace for Termux and Zig 0.17.1.

## Requirements
- Zig 0.17.1
- Termux on Android
- No libc
- No third-party packages

## Initial features
- Local web dashboard at 127.0.0.1:8787
- Case overview and party information
- Claims and legal theory register
- Evidence catalog with source/provenance notes
- Manual deadline tracker
- Document inventory
- Filing-readiness checklist
- Browser-local workspace storage
- JSON backup export
- Browser print-to-PDF snapshot

## Build
    zig build -Doptimize=ReleaseFast

## Run
    ./zig-out/bin/zig-litigation-suite

Then open:
    http://127.0.0.1:8787

## Data and privacy
The initial version stores case workspace entries in browser localStorage.
The Zig server binds only to 127.0.0.1 and does not expose the dashboard to
the LAN. Browser storage is not encrypted. Do not store full Social Security
numbers, passwords, or other secrets in this application.

Export JSON backups regularly and keep separate copies of original evidence.
A browser export is a workspace backup, not a verified evidence archive.

## Legal safeguards
The application is an organizational tool, not legal advice or an e-filing
system. It does not contact agencies or courts, calculate authoritative
deadlines, submit filings, or serve defendants. Verify all deadlines,
jurisdiction, venue, exhaustion, legal authorities, and factual allegations.
Distinguish allegations from facts supported by source evidence.
