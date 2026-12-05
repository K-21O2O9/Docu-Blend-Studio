# PageCraft Legal Release Checklist

**Release status: NOT CLEARED FOR COMMERCIAL OR PUBLIC PRODUCTION RELEASE.**  
This checklist is a practical work plan, not a legal certification.

## A. Identity and ownership — must complete

- [ ] K210209 is currently only the creator's public project handle; confirm with an adult/guardian and qualified Mauritius counsel how the natural person's legal identity and responsibilities must be represented before launch.
- [ ] Confirm who owns each original source file, design, logo, text and graphic.
- [ ] Obtain written assignments or contributor agreements where needed.
- [ ] Confirm all legal documents contain accurate identity/contact disclosures and no unresolved placeholders.
- [x] Public contact email supplied: k210209.studios@gmail.com. Confirm that it is monitored and determine whether a postal/contact address must also be published.
- [ ] Keep private evidence of authorship, assignments and asset purchases.
- [ ] Conduct trademark clearance for PageCraft in every intended market. Similar product names exist; do not assume the name is available.

## B. Software licensing — must complete

- [ ] Decide whether the original PageCraft code is proprietary or open source. Current LICENSE is a custom proprietary all-rights-reserved draft, not an OSI-approved licence.
- [ ] Confirm the rights holder has authority to impose that licence.
- [x] Reconciled Fabric fallback: public/index.html now uses 5.3.0 to match package.json.
- [ ] Commit package-lock.json; it was not present in the reviewed repository.
- [ ] Generate a complete transitive SBOM for the exact production build.
- [ ] Inspect exact package licence files, notices and bundled assets.
- [ ] Verify Font Awesome icon, font and code licensing separately.
- [ ] Verify OCR language-pack and ONNX model licences separately.
- [ ] Include third-party licence texts and attributions in the distributed product where required.
- [ ] Add a process to repeat the licence audit for every dependency update.

## C. Privacy and Mauritius data protection — must complete

- [ ] Map every production request, endpoint, cookie, local-storage/IndexedDB use and browser cache.
- [ ] Identify hosting, CDN, font, OCR, email, analytics, error-reporting and other service providers.
- [ ] Confirm which request fields are logged and the retention period for each provider.
- [ ] Confirm whether any documents, extracted text, thumbnails or OCR results ever leave the browser.
- [ ] Identify all international transfers and applicable safeguards.
- [ ] Confirm controller/processor status and registration obligations with the Mauritius Data Protection Office. Do not assume being 17 or not having a registered company creates an exemption.
- [ ] Confirm whether a Data Protection Officer or other statutory appointment is required; arrange adult/guardian assistance before processing public users' personal data.
- [ ] Establish processes for access, correction, deletion, objection and complaints.
- [ ] Establish a breach response and notification procedure.
- [ ] Have a Mauritius-qualified lawyer or data-protection professional review the Privacy Policy.

## D. Consumer terms and product claims — must complete

- [ ] Confirm the final Terms reflect the live application and business model.
- [ ] Add clear price, renewal, cancellation and refund terms before introducing paid plans.
- [ ] Ensure local-first, stays on your device, offline and similar claims match actual network behaviour.
- [ ] Ensure format compatibility and export claims are accurate.
- [ ] Provide visible links to Terms, Privacy Policy and Third-Party Notices in the deployed app.
- [ ] Implement an appropriate acceptance/notice mechanism where legally required.
- [ ] Provide a copyright complaint and legal-notice process.

## E. Security and operations — must complete

- [ ] Fix DNS-rebinding/SSRF exposure in the asset proxy; hostname syntax checks alone are not enough.
- [ ] Configure a strict asset-host allowlist.
- [ ] Add rate limits and abuse controls.
- [ ] Review CORS, CSP, HTTPS and security headers.
- [ ] Review hosting logs, backups, access controls and secrets.
- [ ] Maintain a vulnerability contact and incident response plan.
- [ ] Test deletion and retention procedures in the real hosting environment.

## F. Final sign-off

- [ ] All placeholders removed and details verified.
- [ ] Third-party audit completed for the exact release artefacts.
- [ ] Production privacy/data-flow review completed.
- [ ] Legal review completed by qualified counsel in relevant markets.
- [ ] Release version, date and approvals recorded.

**Do not mark this checklist complete merely because the documents exist in GitHub.**
