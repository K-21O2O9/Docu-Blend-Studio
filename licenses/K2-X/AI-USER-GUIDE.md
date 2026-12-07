# K2-X AI User Guide and Technical Overview

**Product:** K2-X AI  
**Maintained by:** K210209 Studios  
**Related application:** [Docu Blend Studio](https://github.com/K-21O2O9/Docu-Blend-Studio)  
**K2-X source:** [K2-X GitHub repository](https://github.com/K-21O2O9/K2-X)

## 1. What K2-X does

K2-X is a document-focused AI workspace. It is designed to create, edit, analyse, compare and export documents rather than act as a general-purpose chat service.

Typical workflows include:
- Create reports, essays, research summaries, proposals, study notes, manuals and other structured documents.
- Import supported text-based documents, then request proofreading, rewriting, expansion, simplification or section-specific edits.
- Compare document versions and review proposed changes.
- Retrieve relevant material from its connected knowledge library and indexed GitHub sources.
- Export supported document formats.

## 2. How the AI works

### Browser-local model engine

The primary document-generation and editing engine uses **WebLLM** with WebGPU. WebLLM loads a selected model in a dedicated browser worker and runs inference on the user's device. Model weights are fetched from the model distribution host when first activated; they are not stored in this Git repository or on the Render server.

The current model tiers documented by the source repository are:

| Tier | Model ID | Approx. catalogue GPU-memory estimate | Notes |
|---|---|---:|---|
| Lite | SmolLM2-360M-Instruct-q4f32_1-MLC | 580 MB | Lowest resource tier |
| Standard | SmolLM2-1.7B-Instruct-q4f16_1-MLC | 1.77 GB | Requires WebGPU shader-f16 |
| Pro | Llama-3.1-8B-Instruct-q4f16_1-MLC | 5.0 GB | High-resource devices only |

These are model catalogue estimates, **not** total RAM requirements. Browser, operating-system, GPU, WebGPU, shader and context overhead add to actual memory use. The device may be unable to run a tier even when its nominal RAM appears sufficient.

### Knowledge retrieval and online research

K2-X can retrieve information through its server-side research/knowledge pathways and provide selected source excerpts to the local model. The model itself does not autonomously browse the internet. Search and scholarly services can be rate-limited, incomplete or unavailable. Always open and check important source material yourself.

### Database and storage

The deployed application uses the configured Neon PostgreSQL database for hosted knowledge and document features. Saving to the hosted library sends document text to the K2-X service/database. Local inference is separate from hosted storage. Exporting a file downloads it to the user's device.

### Legacy provider endpoints

The source tree contains legacy Gemini/Groq server-provider code for backward compatibility. The current main browser-local document workflow is documented as not requiring those API keys. Do not assume those legacy endpoints are active in a deployment without checking its configuration.

## 3. Getting started

1. Open the K2-X workspace over HTTPS.
2. Check the browser's WebGPU support and available device resources.
3. Select the smallest model tier that meets the task.
4. Activate the model and allow its files to download. The first activation can take time.
5. Wait until the interface reports that the model is ready.
6. Create or import a document, then choose the intended document action.
7. Review the generated text, references, and factual claims before use.
8. Export the document or save it to the hosted library if desired.

## 4. Model caching and browser differences

Model files are cached using browser-managed, origin-scoped storage. On the same browser profile and same K2-X origin, later visits may reuse cached files. The browser can clear storage or deny persistent storage.

A device ID cannot make Chrome read Firefox's private cache, or make one browser profile read another profile's cache. Browsers intentionally isolate this data. Users should expect a separate download when changing browser/profile or clearing site data.

## 5. Requirements and compatibility

- HTTPS deployment.
- WebGPU-capable browser and GPU driver.
- Web Workers and WebAssembly.
- Enough free system and GPU memory for the selected model and context.
- Standard tier requires shader-f16; Pro should be treated as a high-resource option.

The user interface may load on browsers without WebGPU, but local model inference will not work there. Compatibility must be tested on real target devices and browser versions. No document can promise that every model tier runs on every device/browser.

## 6. Accuracy, privacy and responsible use

- AI output can be wrong, incomplete, biased or fabricated. Verify names, dates, statistics, quotations, legal citations and references.
- AI review is an editorial aid, not independent fact-checking.
- Do not upload confidential, personal, regulated or third-party material unless you have authority and understand the service's data handling.
- Do not use generated material to infringe copyright, privacy, publicity, database or other rights.
- The user is responsible for reviewing output and ensuring lawful, accurate and appropriate use.
- K2-X is not a substitute for a qualified lawyer, doctor, accountant, teacher or other regulated professional.

## 7. Known document limitations

The repository documentation describes PDF/DOCX import primarily as text extraction. It does not promise exact page-layout, typography, image, chart or table reconstruction. Scanned/image-only PDFs require OCR support; do not assume OCR is available unless the deployed version explicitly provides it.

## 8. License and model terms

K2-X depends on third-party packages and remotely downloaded model assets. The combined licence inventory is maintained in [K2-X-LICENSE-INVENTORY.json](./K2-X-LICENSE-INVENTORY.json), and the human-readable status is in [K2-X-LICENSE-STATUS.md](./K2-X-LICENSE-STATUS.md).

Important model terms:
- WebLLM: Apache License 2.0.
- SmolLM2 family: Apache License 2.0, subject to the exact upstream model distribution and notices.
- Llama 3.1: Meta Llama 3.1 Community License and Acceptable Use Policy. This is **not** Apache-2.0 or MIT. Review Meta's agreement and restrictions before enabling or redistributing the Pro model.

See [MODEL-LICENSES.md](./MODEL-LICENSES.md) and the official source links there. The presence of a licence file in this documentation does not replace accepting gated model terms where required.

## 9. Support and source

- [K2-X source repository](https://github.com/K-21O2O9/K2-X)
- [Docu Blend Studio source repository](https://github.com/K-21O2O9/Docu-Blend-Studio)
- [WebLLM documentation](https://webllm.mlc.ai/docs/)
