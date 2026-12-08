# Public-release legal, privacy, licensing and security checklist

**Release decision on 8 December 2026: NOT CLEARED for unrestricted public production use.**

This is a release control list, not a legal opinion or certification. It applies to a free service too. A zero-price model, no advertising and no subscription reduce payment-related issues but do not remove privacy, copyright, security, consumer or regulatory obligations.

## A. Operator identity and legal capacity — outstanding

- [ ] With a parent/guardian and qualified Mauritius counsel, confirm who is legally responsible for operating the service and who has authority to enter provider, contributor and user agreements.
- [ ] Confirm which natural-person identity, business identity, address and contact disclosures are required.
- [ ] Do not describe K210209 Studios as an incorporated company unless it is registered.
- [ ] Confirm actual ownership of every original source file, logo, visual asset, text and design.
- [ ] Obtain written contributor assignments or licences where any work was contributed by another person.
- [ ] Keep private evidence of authorship, permissions, asset purchases, assignments and commit history.
- [ ] Carry out trademark clearance for Docu Blend Studio, K2-X, K210209 Studios and logos in Mauritius and intended markets.
- [ ] Publish only contact information the operator is authorised and comfortable to disclose; confirm whether additional identity/address details are mandatory.

## B. Third-party licences and permissions — outstanding

- [ ] Run `npm ci --no-audit --no-fund`, `npm run licenses:verify`, `npm run build` and `npm run licenses:release-check` on the exact release commit.
- [ ] Confirm the generated proof manifest package-instance count exactly matches the committed lockfile.
- [ ] Confirm custom SheetJS tarball integrity is verified from its exact lockfile URL, not incorrectly reported as an npm registry lookup failure.
- [x] Record SHA-256 hashes for the six Tesseract language-pack mirror responses and the pinned AccuScan ONNX model (`licenses/runtime-asset-hashes.json`).
- [x] Compare all six Tesseract 4.0.0 gzip mirror files byte-for-byte with the immutable `naptha/tessdata` source commit `806cd9adc8c6e8abc11c782db1818c990576bebc`; all six SHA-256 comparisons match.
- [x] Record the exact versioned jsDelivr +esm entry-response SHA-256 for PaddleOCR.js 0.4.2 (`licenses/runtime-asset-hashes.json`).
- [x] Capture and hash the complete five-module jsDelivr +esm graph for PaddleOCR.js 0.4.2; record Apache-2.0, BSL-1.0 and MIT licence texts for all four transitive packages, plus ONNX Runtime third-party notices.
- [x] Verify the resolved transitive packages' licence declarations and retain all required copyright, licence and bundled third-party notices.
- [ ] Replace the jsDelivr `+esm` runtime delivery with locally vendored or end-to-end integrity-verified modules; versioned URLs alone are not immutable content pins, and response hashes varied between captures.
- [x] Record SHA-256 hashes and byte sizes for the four versioned PP-OCRv6 tiny/small detection and recognition archives (`licenses/runtime-asset-hashes.json`).
- [x] Extract and hash the non-empty files inside all four Paddle model archives; record per-archive member counts and aggregate file-manifest hashes (`licenses/runtime-asset-hashes.json`).
- [x] Extract and retain each archive's exact `inference.yml` metadata and SHA-256.
- [ ] Verify the PP-OCRv6 training provenance and confirm the applicable licence/NOTICE covers each exact model archive.
- [x] Replace embedded PDF Editor CDN library tags with local vendor files matching the current package-lock versions.
- [ ] Review generated licence texts, package versions, registry integrity, SPDX expressions and all bundled/transitive packages.
- [ ] Review the non-npm asset register against every file actually shipped or fetched at runtime: Font Awesome, fonts, Tesseract data, AccuScan model, PaddleOCR package/models, ONNX runtime and embedded tools.
- [ ] Verify Font Awesome icon attribution appears where required; preserve font OFL notices and Apache notices for any included Apache-licensed code.
- [ ] Do not infer a model or asset licence from the licence of the JavaScript loader.
- [ ] Obtain written permission from the actual rights holder for any asset that is not covered by an adequate licence.
- [ ] Confirm K2-X's separate notice set and remove or resolve `png-js@1.1.0` before distributing that dependency if an authoritative licence cannot be established.
- [ ] Re-run the audit whenever a package, model, font, CDN URL or vendored asset changes.

## C. Mauritius data protection — outstanding

- [x] Create an initial technical data-flow and transfer register from verified repository and account metadata (`DATA_FLOW_REGISTER.md`).
- [ ] Complete the detailed inventory of every endpoint, cookie, local-storage/IndexedDB value, log, backup and external request; confirm active provider settings and exact retention/transfer terms.
- [ ] Confirm controller/processor status and registration obligations with the Mauritius Data Protection Office. Section 14 of the Data Protection Act 2017 is subject to section 44; do not assume a free service or small operation is exempt.
- [ ] Confirm whether the project needs registration as a controller, processor or both, and which person/entity must apply.
- [ ] Ask the DPO about the Data Protection (Designation, Tasks and Position of Data Protection Officers) Regulations 2026, which come into operation on 1 January 2027, and any case-specific arrangements for an individual/sole operator.
- [ ] Identify all providers and their locations, including Render, Supabase, Backblaze B2, Neon, Cloudflare, configured AI providers, GitHub, fonts/CDNs and OCR/model hosts.
- [ ] Confirm whether user documents, extracted text, prompts, research queries, OCR output and file metadata leave Mauritius or are accessible to providers elsewhere.
- [ ] Confirm lawful basis, privacy notices, data-subject rights handling, retention schedule, deletion, processor contracts and safeguards for international transfers.
- [ ] Assess whether a Data Protection Impact Assessment or prior consultation is needed for the actual processing.
- [ ] Have a Mauritius-qualified lawyer or data-protection professional review the final data map, public notices and registration details.

## D. User-facing terms and free-service claims — outstanding

- [ ] Confirm the deployed public Terms and Privacy pages exactly match the documents in this repository.
- [ ] Keep the no-fee/no-ad/no-subscription statement accurate. Do not promise permanent operation or unlimited storage.
- [ ] Confirm cloud file expiry, quotas, account access, AI provider choices, account closure and deletion behaviours in production.
- [ ] Ensure terms acceptance is saved against a verified account and material policy changes trigger the intended re-acceptance process.
- [ ] Ensure users can contact the operator for privacy, copyright and support requests.
- [ ] Do not imply that output is guaranteed accurate or professionally verified.

## E. Security and operations — outstanding

- [ ] Configure the exact-host proxy allowlist and provider-level rate limits/WAF.
- [ ] Perform a production SSRF assessment. The current exact-host allowlist does not prove protection against DNS rebinding because DNS answers are not pinned to the socket.
- [ ] Verify private Backblaze bucket settings, bucket-restricted application key, scheduled expiry and object deletion.
- [x] Inspect Supabase public-table RLS, owner policies, private bucket state, storage-object policies and Edge Function authentication paths (8 Dec 2026); see SUPABASE_AUDIT.md.
- [x] Remove excessive anon privileges from studio_files, preserve authenticated SELECT/INSERT/DELETE and folder-only UPDATE, and verify the grants.
- [x] Update the signup Terms trigger to accept both v1 and v2; verify the deployed function definition.
- [ ] Enable Supabase leaked-password protection; the security advisor currently reports it disabled.
- [x] Reconcile Supabase migration history by re-applying the idempotent folders/Terms migration as 20261208161753_reconcile_studio_folders_terms_v2; see SUPABASE_AUDIT.md. The original 20261208101500 timestamp remains absent, but its schema/policy state is now captured in the recorded reconciliation migration.
- [ ] Reconcile the live studio-admin Edge Function source with GitHub while preserving legacy Supabase Storage cleanup; verify the deployed version after deployment.
- [ ] Verify Supabase Auth MFA/email settings, service-role key handling and end-to-end account deletion.
- [ ] Verify Neon network/role permissions, backups, retention and owner-scoped document access.
- [ ] Review Render logs, environment variables, deployment settings and transport security.
- [ ] Verify K2-X AI-provider routing and ensure users receive a clear notice before sending document content to cloud AI.
- [ ] Complete independent penetration/security testing and document findings/remediation.

## F. Final release sign-off — outstanding

- [ ] Legal identity and capacity confirmed.
- [ ] Ownership and contribution records confirmed.
- [ ] Trademark search completed.
- [ ] All third-party licences/permissions cleared for the exact build.
- [ ] DPO classification, registration and officer requirements confirmed with the Mauritius DPO.
- [ ] Production data map, provider contracts and international transfers reviewed.
- [ ] Production security testing passed and remediation verified.
- [ ] Privacy, terms, retention, deletion and notices tested in production.
- [ ] Record release tag, commit SHA, approver and date.

**Do not mark this checklist complete solely because the files exist or CI passes.**
