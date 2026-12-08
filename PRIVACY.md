# Privacy Policy — Docu Blend Studio and shared Studio account services

**Effective date:** 8 December 2026  
**Version:** 2026-12-08-v2  
**Public operator attribution:** K210209 Studios  
**Privacy contact:** k210209.studios@gmail.com

This notice describes the intended and source-visible data flows for Docu Blend Studio and the shared Studio account/cloud-library features. K2-X also has its own service-specific notice in its repository. The live hosting configuration must be checked before this notice is relied on as a complete description.

## 1. Operator and contact

The service is published under the project attribution **K210209 Studios** and is described by the operator as an independently run project, not a registered company. The public handle is not a substitute for any natural-person or business identity disclosure required by law. Contact **k210209.studios@gmail.com** for privacy requests and questions.

## 2. Information processed

Depending on which features you use, the service may process:
- account email address, verified Studio account ID, authentication/session tokens and account status;
- Terms version, account identifier, acceptance timestamp and acceptance source;
- cloud-file name, type, size, application, account owner, object path, upload/expiry times and folder;
- files you choose to upload to the cloud library;
- folder names, ownership and creation metadata;
- quota/usage and limited administrator records;
- technical and security information such as IP address, request time, URL path, browser/device information, response status and diagnostic events;
- information you choose to send to support.

The service does not need an operator to read your password. Supabase Auth manages sign-in credentials. Do not send passwords, recovery codes, API keys or payment credentials in support messages.

## 3. Authentication, metadata and cloud-file contents

Studio accounts are authenticated through Supabase Auth. Supabase database records are used for account-linked cloud-file metadata, folders and Terms acceptance. The source code's cloud API checks the authenticated account ID and stores cloud objects under account-specific Backblaze B2 object paths.

**Important storage correction:** cloud-file contents are stored in **Backblaze B2**, not Supabase Storage. The application uses Supabase for authentication and related metadata. The source contains account-path checks and server-side Backblaze credentials, but the live bucket's privacy setting, key scope, region, backup and retention configuration have not been independently verified. Do not treat this notice as a guarantee that production configuration has been audited.

Cloud files are currently described by the application as expiring seven days after upload. The application has a default per-account allocation of 50 MiB and a per-file maximum of 50 MiB; the actual displayed quota may change. Folders do not automatically expire. Expired/deleted objects and metadata may not be recoverable. Download important files and keep independent backups.

## 4. Local browser storage and processing

The application may use local storage, IndexedDB, browser cache, workers and device memory for sessions, editing, previews, OCR and recovery. Information saved to a browser profile may be accessible to anyone who can use that unlocked browser/device. Sign out on shared devices and avoid storing sensitive records on devices you do not control.

Many editing operations run locally in the browser. This is not an offline or zero-network promise. Browser requests may retrieve code libraries, fonts, OCR language packs, models or other assets from third-party hosts. If you use external asset URLs or online retrieval features, those requests may disclose the requested URL and ordinary network metadata to the relevant host.

## 5. AI, OCR and research providers

Docu Blend Studio includes OCR and document tools that may fetch model/language assets from third-party hosts, including Tesseract, AccuScan, PaddleOCR, ONNX and CDN/model hosts listed in the repository's third-party asset register.

K2-X supports browser-local WebLLM inference and optional server-side AI connections. When you select a cloud AI connection or use a legacy server-side AI endpoint, prompts, instructions, attached/extracted document text and relevant context may be sent to the configured AI provider (which may include Cloudflare Workers AI, Gemini or Groq, depending on deployment configuration and feature). In browser-local mode, the model inference is designed to run on your device, but model files must still be downloaded from a model host and optional research queries are sent to remote public-search/research services. Do not submit confidential or sensitive content to a cloud AI provider unless you are authorised and have reviewed that provider's terms and privacy practices.

## 6. Hosting and other service providers

Source and deployment documentation identifies or references:
- Render for application hosting;
- Supabase for authentication and Studio metadata;
- Backblaze B2 for Docu Blend Studio cloud-file contents;
- Neon PostgreSQL for K2-X document records;
- Cloudflare Workers AI, and optional/legacy Gemini or Groq integrations, depending on configuration and connection choice;
- GitHub when a user connects or imports repository content;
- third-party fonts, CDNs, OCR/model hosts and public research/search sources.

Provider configuration can change. Providers may process request metadata, account identifiers, file contents or prompts as necessary for the feature requested. Processing may occur outside Mauritius. Exact regions, contractual safeguards and retention periods must be confirmed from the live provider accounts and contracts; this repository does not establish them.

## 7. Purposes and legal basis

Information is used to authenticate accounts, provide editing and cloud features, store and retrieve files, apply quotas/expiry, save Terms acceptance, carry out AI/OCR/research features requested by the user, maintain security, prevent abuse, diagnose failures and answer support or legal requests. The operator must determine and document the lawful basis for each purpose under the laws that apply. This notice is not a substitute for that assessment.

## 8. Sharing and administrator access

The cloud library is designed to be accessible to the signed-in owner through the Studio applications. Limited administrator features can process account identifiers, storage usage, account status and security records to maintain the service. We do not state that administrator access is technically impossible. Information may also be disclosed where legally required or reasonably necessary to protect users, the service or legal rights.

## 9. Retention and deletion

Docu Blend cloud files are intended to expire seven days after upload, subject to actual scheduled-cleanup operation. Folder records and account records may remain until deleted or no longer needed. Administrator audit entries may retain the acting administrator email, action, target account identifier, timestamp and limited non-content metadata after account deletion for security and accountability. The operator must set and apply a documented retention period; no fixed period is currently promised. Provider logs, backups and diagnostic records may have separate provider-controlled retention periods.

Users can delete individual cloud files and folders using the account interface. For account closure, correction, access or deletion requests, email **k210209.studios@gmail.com** from the registered account address where possible. The operator will verify the request and explain any information that must be retained. Account-wide deletion across Supabase, Backblaze, Neon, logs and backups must be tested and coordinated; this policy does not promise that one button currently erases every system copy instantly.

## 10. Security

The source includes account authentication, per-account object-path checks, private/no-store cloud downloads and basic proxy protections. No service can promise perfect security. Production controls, including bucket privacy, database policies, secrets, rate limiting, backups, deletion and incident response, must be verified independently. Keep your own backups and use a strong, unique password.

## 11. Rights and complaints

Depending on the applicable law, you may have rights to request access, correction, deletion, objection, restriction or other remedies, and to complain to the relevant data-protection authority. Contact **k210209.studios@gmail.com**. The operator may need to verify account ownership before acting.

## 12. Children and young users

The service does not override age, parental permission or contract-capacity rules that may apply in a user's country. Younger users should obtain parent/guardian permission and follow local law. The operator must obtain advice on any additional requirements before opening the service to children.

## 13. Updates

This notice may be revised when the features, providers, data flows or legal requirements change. Material changes should be highlighted and, where needed, users should be asked to review the new version before continuing to use account features.

**Privacy contact:** k210209.studios@gmail.com  
**Public operator attribution:** K210209 Studios  
**Version:** 2026-12-08-v2

This notice is a description of intended/source-visible practices, not a legal opinion or proof of live configuration. The operator should obtain Mauritius data-protection advice and update this notice after verifying production settings.
