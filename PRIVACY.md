# PageCraft — Privacy Policy

**Draft for legal review. Proposed publication date: 5 December 2026.**  
**Data controller / operator:** K210209 (individual creator operating under a public project handle; not a registered business)  
**Privacy contact:** k210209.studios@gmail.com  
**Service:** PageCraft web application and related tools.

> This draft is based on the repository files reviewed, not on a live production traffic audit. Do not publish until the legal operator, hosting/CDN providers, retention periods, cookies, logs, deployment configuration and all external services have been verified. This is not legal advice.

## 1. Who is responsible

The controller responsible for personal data processed through the Service is K210209 (individual creator using a public project handle; not a registered company), of Not supplied for this public draft; disclose an address if required by applicable law., email k210209.studios@gmail.com ("we", "us" or "our").

K210209 is the public project handle, not a registered legal entity or necessarily the creator's full legal name. Where the law requires the controller's legal identity, this public alias alone may not be sufficient. The creator is an individual and has stated that no business is registered. Before collecting personal data from the public, obtain adult/guardian support and confirm registration and officer requirements directly with the Mauritius Data Protection Office.

## 2. What PageCraft does

The repository describes PageCraft as a browser-based, local-first document editor. It includes a local Node.js server and API handlers for external assets and OCR language data. The reviewed source does not document a user-account system or a cloud document-storage feature. This description must be rechecked against the production deployment before publication.

## 3. Information that may be processed

Depending on how you use the Service and how it is hosted, the following information may be processed:

### A. Documents and files you select

Document text, images, PDFs, spreadsheets, presentations, scans and other file contents are generally processed by browser-side code for the editing, OCR or export function you choose. The reviewed API routes are for external asset retrieval and OCR language-data retrieval; they do not themselves implement a document-upload or document-storage API.

Do not upload or process confidential, sensitive or regulated information unless you have assessed the actual data flow and are satisfied it is appropriate.

### B. Technical and request information

When your browser requests the website or API, the hosting provider and infrastructure may process technical data such as IP address, date and time, requested path, query string, browser/user-agent information, response status, security events and diagnostic logs. The exact fields and retention periods depend on the hosting provider and configuration and must be confirmed before publication.

The asset proxy receives a target URL in a query parameter and requests that external resource. This may expose the target URL and ordinary request metadata to the PageCraft host and upstream asset host.

### C. OCR language data

The repository's OCR endpoint retrieves compressed language data from tessdata.projectnaptha.com. The endpoint uses a language identifier to request the language pack. The language identifier is not the content of the document being OCR-processed.

### D. Fonts and fallback libraries

The main application references Google Fonts through the asset proxy and includes fallback CDN URLs for certain browser libraries. If those requests are used, the relevant infrastructure providers may receive request metadata. Check the production network trace to establish which requests actually occur.

### E. Support messages

If you contact the operator, the operator will receive the information you choose to include in your message, such as your email address, name, issue description, attachments and correspondence.

## 4. Purposes and legal bases

Subject to the actual facts and applicable law, personal data may be processed to deliver the website and requested editing, scanning, OCR and export features; retrieve application assets and OCR language data; maintain security, prevent abuse and diagnose failures; respond to support, legal and privacy requests; and comply with legal obligations or establish or defend legal claims.

The operator must document the applicable lawful basis for each processing purpose under the Mauritius Data Protection Act 2017 and, where applicable, other laws such as the GDPR. Do not publish a generic lawful-basis statement without mapping it to actual processing.

## 5. Whether information is shared

The reviewed source identifies or references the hosting provider that serves the PageCraft application and API routes; upstream asset hosts requested through the asset proxy, including Google Fonts and CDN resources; tessdata.projectnaptha.com for OCR language packs; and any browser, device or network provider involved in the user's own environment.

The production operator must add the actual hosting company, CDN, monitoring, email, analytics, payment or other provider names if they are used. Do not list a provider as a processor unless its role and contract have been verified.

We do not sell document contents as a product. Do not make broader claims about advertising, analytics or data sale until all production services and provider contracts have been checked.

## 6. International transfers

External font, CDN, OCR and hosting services may process request information in countries outside Mauritius. Before launch, the operator must identify the relevant countries and providers and implement any transfer safeguards required by applicable law.

## 7. Storage and retention

The reviewed application source does not document a server-side document library or account-based cloud storage feature. This does not establish that no personal data is retained by the hosting provider, CDN, security systems or upstream services.

The operator must publish verified retention periods for web server and edge/CDN logs; security and abuse-prevention logs; support correspondence; backups or diagnostic records; and any future account or cloud-storage data.

Do not promise immediate or automatic deletion unless the deployed infrastructure actually supports it. Users should save their own documents and clear local browser data using their browser's controls where appropriate.

## 8. Cookies and local browser storage

The repository review did not establish a complete inventory of cookies, local storage, IndexedDB, browser caches or service-worker data. Before publication, test the live application in a clean browser profile and document every storage mechanism, its purpose and lifetime. Obtain consent where required by applicable law.

## 9. Security

The repository includes URL validation, redirect checks, content-type restrictions and size limits in its asset proxy, and a size-limited OCR language-data endpoint. These are technical controls, not a guarantee of security. The operator should maintain patching, access control, rate limiting, monitoring, incident response and secure hosting practices.

No internet service can be guaranteed completely secure. If a personal-data breach occurs, the operator will assess and make notifications required by applicable law.

## 10. Your rights

Depending on applicable law, individuals may have rights to be informed, access personal data, correct inaccurate data, request erasure, object to or restrict processing, withdraw consent where consent is the legal basis, and complain to the relevant supervisory authority.

To exercise a right, contact k210209.studios@gmail.com. We may need to verify your identity and may be legally permitted or required to retain certain information. The Mauritius Data Protection Office is the relevant local authority for Mauritius data-protection matters.

## 11. Children

The operator must determine the intended audience and apply age-related notices, consent and safeguards required by applicable law. Do not collect children's personal data without the required legal basis and safeguards.

## 12. Changes

We will update this Policy when data practices or applicable law change. The latest revision date will appear at the top. Where required, users will be notified or asked for consent.

## 13. Contact

Controller: **K210209 (individual creator using a public project handle; not a registered company)**  
Address: **Not supplied in this public draft; disclose an address if required by applicable law.**  
Privacy email: **k210209.studios@gmail.com**  
Website: **Not yet supplied; insert the actual production URL before launch.**

Before publication, confirm controller/processor registration obligations with the Mauritius Data Protection Office and obtain legal review.
