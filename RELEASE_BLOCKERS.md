# Release Blockers — Do Not Treat as Legally or Technically Cleared

**Current status: NO-GO for unrestricted public production.** Repository documentation has been improved, but several items cannot be completed through GitHub edits alone.

## Critical external actions

1. **Mauritius data-protection status:** The Data Protection Act 2017 section 14 states, subject to section 44, that a person must not act as a controller or processor unless registered. The Mauritius Data Protection Office's controller guidance says the scope includes organisations and sole traders that process personal data. The operator must obtain a written answer from the Office or qualified Mauritius counsel on controller/processor roles, any section 44 exception, registration, DPO designation and international transfers. Current official starting points:
   - [Data Protection Office — Registration/Renewal](https://dataprotection.govmu.org/Pages/Home%20-%20Pages/Take%20Action/RegistrationRenewal-of-ControllersProcessors.aspx)
   - [Controller application guide](https://dataprotection.govmu.org/Documents/Guides/Guide_for%20Controller_Application.pdf)
   - [Data Protection Act 2017](https://mitci.govmu.org/Documents/Legislations/Data%20Protection%20Act%202017.pdf)

2. **Age and legal capacity:** The creator is under 18. A parent/guardian and qualified Mauritius adviser must confirm who can operate the service, sign provider/data-processing agreements, submit DPO registration, accept liability and publish the necessary operator disclosures. A repository policy cannot confer legal capacity.

3. **Copyright ownership and permissions:** No automated tool can grant permission on behalf of an image/font/model/library author. Confirm actual ownership of each original work and obtain signed written permission wherever an asset's licence does not allow the intended use. Keep proof privately. A copyright notice cannot create ownership.

4. **Third-party licence evidence:** K2-X's lockfile has 141 package instances: 140 declare a licence field and one has a documented fallback for png-js@1.1.0. The latest CI generated a register for 131 unique installed package versions with zero manual licence-file reviews; seven npm tarballs omit their own licence text but have fallback texts and provenance. The png-js fallback matches the current upstream project's MIT text and an independent third-party 1.1.0 notice, but the exact 1.1.0 tarball or immutable tag was not retrieved, so it remains a legal review blocker. Compound licence declarations for JSZip and pako still need review. No unknown licence has been invented or silently marked cleared. K2-X model weights also require exact repository/conversion provenance checks.

5. **Backblaze key scope — high priority:** A live B2 health response showed the configured application key has account-level capabilities beyond file CRUD, including `deleteBuckets`, `writeKeys` and `bypassGovernance`. Replace it with a key restricted to the `Docu-Blend-Studio-Database` bucket and only `listFiles`, `readFiles`, `writeFiles` and `deleteFiles`. Update Render's `B2_KEY_ID` and `B2_APPLICATION_KEY`, rerun the B2 self-test, then revoke the old key. Do not paste either key into chat or GitHub.

6. **Production security and privacy:** GitHub access does not expose the Render, Supabase, Neon or Backblaze dashboards, secrets or private production policies. The owner must configure and test allowlists, rate limits, RLS, bucket policies, database ownership checks, cleanup schedules, retention/versioning, provider regions, secrets, CORS/CSP and account deletion in the actual services. The hourly Supabase expiry job's timeout was raised to 120 seconds and the manual normal cleanup test returned HTTP 200 with zero failures; the next scheduled run still needs verification.

## Code-level improvements in this branch

- Corrected legal and product documentation to use Docu Blend Studio instead of the legacy PageCraft name in primary documents.
- Clarified that the current product is free, with no subscriptions, paid features or advertisements.
- Documented actual provider categories identified in source: Supabase, Backblaze B2, Neon, Render, optional cloud AI providers, research services, fonts/CDNs and OCR/model downloads.
- Corrected cloud-storage wording: Backblaze B2 stores file objects; Supabase provides auth/metadata functions; K2-X uses Neon for its app data.
- Made the asset proxy fail closed without a configured exact-host allowlist, use HTTPS-only URLs, revalidate redirect destinations against the allowlist and omit wildcard CORS.
- Added release and production checks that must remain open until verified.

## No guarantee

These changes reduce known documentation and code risks. They do not provide immunity from lawsuits, prove all third-party rights, certify compliance, or confirm production configuration. Keep the release blocked until the external actions above are resolved and evidenced.


## Additional CI finding — dependency lockfile

The release branch's first clean-install workflow failed at `npm ci` before project checks could run. The committed `package-lock.json` root manifest does not match `package.json` for at least these direct dependencies:

- `fabric`: lock 5.3.0, manifest 7.4.0
- `mammoth`: lock 1.8.0, manifest 1.13.1
- `pdfjs-dist`: lock 3.11.174, manifest 4.8.69
- `xlsx`: lock 0.18.5, manifest points to the SheetJS 0.20.3 tarball

The workflow was changed back to `npm install` so the release-check pipeline is not falsely blocked by this pre-existing lockfile drift. This is a temporary compatibility measure, **not a completed lockfile repair**. Regenerate and review the lockfile against the exact manifest, run a clean `npm ci`, then rerun all project checks and production build before release.


## Additional cross-app account deletion blocker

The currently deployed Supabase studio-admin v10 function does not yet remove K2-X Neon documents/revisions/jobs or all Studio folders/quota/Terms metadata when deleting an account. The release branch stages the coordinated K2-X admin cleanup route and matching Supabase function changes, but these are not deployed. Do not use the current production admin Delete action as proof of complete cross-app deletion. Deployment order: merge/deploy K2-X, deploy the matching studio-admin Edge Function, deploy the updated account UI, then test with a disposable account. If the K2-X call fails, the new function stops before deleting the Auth identity; the preceding Backblaze cleanup may already have run. Follow ACCOUNT_DELETION_RUNBOOK.md.


## Audit-log retention decision

The admin account-deletion workflow intentionally retains administrator audit entries for security and accountability. These entries can include the acting administrator email, target account UUID, action and timestamp. Before launch, choose and document a proportionate retention period, implement a deletion/rotation job, and reflect it in the Privacy Policy. Do not claim account deletion erases audit logs or provider backups.
