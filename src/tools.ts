/**
 * MCP tool schemas — v1 tools stay 1:1 with public API v1 endpoints.
 *
 * Context/evidence (v2) tools live in CONTEXT_TOOLS so the v1 ENDPOINT_TOOLS
 * coverage guard in `tools.test.js` stays exact. ListTools serves ALL_TOOLS.
 */

import { WEBCITE_GUIDE_TOOL } from './guide.js';
import { withAnnotations, type ToolAnnotations } from './tool-annotations.js';
import { OUTPUT_SCHEMAS } from './output-schemas.js';

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  /** Shape of structuredContent (result or error); see output-schemas.ts. */
  outputSchema?: Record<string, unknown>;
  title?: string;
  annotations?: ToolAnnotations;
}

const assetRefProperties = {
  asset_id: {
    type: 'string',
    description: 'An uploaded asset ID from upload_file. Provide this OR asset_url.',
  },
  asset_url: {
    type: 'string',
    description:
      'A direct URL to the file (e.g. your own signed storage URL), so the file need not be uploaded to Webcite. Provide this OR asset_id.',
  },
};

const sourceFiltersInput = {
  type: 'object',
  additionalProperties: false,
  description: 'Optional source constraints. A source whose required metadata is unknown does not match.',
  properties: {
    source_type: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20, description: 'Allowed source types (1 to 20), e.g. "Government Document", "Dataset", "Journal", "Report".' },
    is_primary_source: { type: 'boolean', description: 'true: primary sources only; false: non-primary only.' },
    official_country: { type: 'string', pattern: '^[a-z]{2}$', description: 'Two-letter lower-case country code, e.g. "us", for official sources of that country.' },
    publication_year: { type: 'object', additionalProperties: false, description: 'Inclusive publication-year range.', properties: { from: { type: 'integer', description: 'Earliest year (4 digits).' }, to: { type: 'integer', description: 'Latest year (4 digits), not before from.' } } },
    domain: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20, description: 'Only these domains and their subdomains (1 to 20).' },
    exclude_domain: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20, description: 'Never these domains, their subdomains or redirects into them (1 to 20).' },
  },
};

/* tools/list is held under a byte budget (test/tool-list-size.test.js), so only verify_claim carries the sentence. */
const reasonInput = { type: 'string', maxLength: 200 };
const reasonInputDescribed = { ...reasonInput, description: 'Why this call is made.' };

export const TOOLS: ToolDefinition[] = [
  {
    name: 'verify_claim',
    description: `Fact-check one claim against web sources: returns citations, a stance for each source (supports/contradicts/neutral) and a verdict.

Use this when you need to:
- Fact-check one specific claim (whole-document review is a separate tool, review_document)
- Find sources that support or contradict a statement
- Check whether a statement is true, with a confidence score

Related: verify_claim_stream adds the intermediate stream events; verify_batch matches quotes to sources you supply, with no verdict; verify_numeric_claim covers arithmetic on retained figures; search_sources skips stance and verdict.

Credits: 2-4 depending on options (search: 2, +stance: 1, +verdict: 1)`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        idempotency_key: { type: 'string', description: 'Reuse the same key and arguments for a JSON verify retry. Changed arguments are rejected. If settlement is unresolved, the API returns an error and does not charge again.' },
        claim: {
          type: 'string',
          description: 'The factual claim to verify (e.g., "The Eiffel Tower is 330 meters tall")',
        },
        source_urls: { type: 'array', items: { type: 'string', format: 'uri' }, maxItems: 5, description: 'Up to five public HTTPS source URLs, including readable PDFs, to read directly. Pass user-provided official reports here rather than relying on search.' },
        filters: sourceFiltersInput,
        reason: reasonInputDescribed,
        thread_id: {
          type: 'string',
          description:
            'Thread ID to group related verifications in a session. Pass the same thread_id to continue a conversation.',
        },
        include_stance: {
          type: 'boolean',
          description:
            'Include stance analysis (supports/contradicts) for each source. Adds 1 credit. Default: true',
          default: true,
        },
        include_verdict: {
          type: 'boolean',
          description:
            'Generate an overall verdict with confidence score. Adds 1 credit. Default: true',
          default: true,
        },
        decompose_claim: {
          type: 'boolean',
          description:
            'Break complex claims into sub-claims and verify each independently. Useful for multi-part claims.',
          default: false,
        },
      },
      required: ['claim'],
    },
  },
  {
    name: 'verify_claim_stream',
    description: `Fact-check one claim through the streaming endpoint: returns the same citations, stances and verdict as verify_claim plus the intermediate stream events. The events (sub-claim decomposition progress, per-sub-claim results) are collected while the request runs and returned with the final result as stream_events; they are not pushed to the client as live progress.

Suited to:
- Complex or multi-part claims that may take a long time to verify
- Cases that need the intermediate data (sub-claim decomposition, per-sub-claim results)
- Long-running verifications where a single HTTP request could time out

Related: verify_claim gives the same result without the event log and accepts an idempotency_key for safe retries; verify_batch checks quotes against sources you supply.

Output format and credits match verify_claim (2-4 credits).`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        claim: {
          type: 'string',
          description: 'The factual claim to verify (e.g., "Japan\'s population fell below 120 million in 2025")',
        },
        source_urls: { type: 'array', items: { type: 'string', format: 'uri' }, maxItems: 5, description: 'Up to five public HTTPS source URLs, including readable PDFs, to read directly. Pass user-provided official reports here rather than relying on search.' },
        filters: sourceFiltersInput,
        reason: reasonInput,
        thread_id: {
          type: 'string',
          description:
            'Thread ID to group related verifications in a session. Pass the same thread_id to continue a conversation.',
        },
        include_stance: {
          type: 'boolean',
          description: 'Include stance analysis (supports/contradicts) for each source. Adds 1 credit. Default: true',
          default: true,
        },
        include_verdict: {
          type: 'boolean',
          description: 'Generate an overall verdict with confidence score. Adds 1 credit. Default: true',
          default: true,
        },
        decompose_claim: {
          type: 'boolean',
          description: 'Break complex claims into sub-claims and verify each independently; the sub-claim results appear in stream_events.',
          default: false,
        },
      },
      required: ['claim'],
    },
  },
  {
    name: 'search_sources',
    description: `Search the web for sources on a query and return citations, without stance or verdict.

Use this when you need to:
- Find sources or references to cite on a topic quickly
- Find official or primary sources, using filters for country, domain and year
- Trace an original report from a screenshot or slide using its distinctive values, units and years; returns candidate URLs
- Get raw search results for further analysis
- Save credits by skipping analysis

Related: verify_claim also searches but judges each source and returns a verdict on the claim; get_source_preview opens one known source at its quoted passage.

Credits: 2 (search only)`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        query: {
          type: 'string',
          description: 'Search query or claim to find sources for. For source tracing, include the exact values, units and years.',
        },
        filters: sourceFiltersInput,
        reason: reasonInput,
        limit: {
          type: 'number',
          description: 'Maximum number of sources to return (1-20)',
          default: 10,
          minimum: 1,
          maximum: 20,
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'list_citations',
    description: `List your past claim verifications, with each record's ID, prompt and date. Paginated; filter by thread_id to continue one session.

Related: get_citation returns the full saved result (sources, stances, verdict) for one ID from this list; get_document_review reads saved whole-document reviews, which are not listed here.

Credits: 1`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        page: {
          type: 'number',
          description: 'Page number (starts at 1)',
          default: 1,
          minimum: 1,
        },
        limit: {
          type: 'number',
          description: 'Results per page (max 50)',
          default: 10,
          minimum: 1,
          maximum: 50,
        },
        thread_id: {
          type: 'string',
          description: 'Filter by thread ID to get citations from a specific session',
        },
      },
    },
  },
  {
    name: 'get_citation',
    description: `Get one saved claim verification by its citation ID, with its prompt, sources, stances and verdict. Reads the stored result; nothing is re-verified.

Related: list_citations finds the IDs; get_source_preview opens a cited source at its quoted passage.

Credits: 1`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        citation_id: {
          type: 'string',
          description: 'The citation ID to retrieve, as returned by list_citations or a verification result.',
        },
      },
      required: ['citation_id'],
    },
  },
  {
    name: 'upload_file',
    description: `Upload a PDF, scan, image, spreadsheet or office file to Webcite and get an asset_id for extraction or review.

Use this when you need to:
- Verify claims against a specific document
- Provide additional context for fact-checking
- Upload research papers or reports for analysis

Returns a file ID you can pass as asset_id to get_source_preview, extract_document, extract_figures, classify_document and analyze_document.

Related: upload_url fetches a file from a public HTTPS link instead of a local path; extract_document, extract_figures and classify_document can also read a file directly from asset_url without an upload.

Credits: 0`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        file_path: {
          type: 'string',
          description: 'Path to a local file to upload (PDF, image, spreadsheet, docx, pptx, html or txt). It must be inside WEBCITE_UPLOAD_ROOT (default: the server working directory) and at most 100 MB.',
        },
      },
      required: ['file_path'],
    },
  },
  {
    name: 'get_source_preview',
    description: `Open a citation at its quoted passage in the source, to show the evidence.

Use this when you need to:
- Show the exact passage a citation came from (not just the URL)
- Get a deep link that scrolls to the quote (web) or opens the cited PDF page
- Verify a quote is actually present in its source before relying on it

Works for two source types:
- **Web** (pass \`url\`): returns a text-fragment deep link (url#:~:text=quote).
- **Document** (pass \`asset_id\` from upload_file): returns the cited page's extracted text and an asset_url#page=N link. Spreadsheets return the sheet grid.

Every preview reports **bindBack**: whether the quote was found in the source (grounded) and how it matched (exact / normalized / unbound). A quote that cannot be bound back is never reported as grounded.

Related: verify_batch checks many quotes at once and returns a verification band per item; read_source_unit reads a stored source unit by its IDs rather than by URL, page or quote; get_citation returns a saved verification record, not the source passage.

Credits: 1`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        url: {
          type: 'string',
          description: 'Web source URL to preview, as cited (provide this OR asset_id).',
        },
        asset_id: {
          type: 'string',
          description:
            'Uploaded asset ID from upload_file (provide this OR url). Also accepts an "asset://<id>" citation url.',
        },
        page: {
          type: 'number',
          description: '1-based page (PDF) or sheet index (spreadsheet), for an asset_id source. Default: 1',
        },
        quote: {
          type: 'string',
          description: 'The cited quote to bind back against the source and highlight. Without it the preview shows the page but cannot report the quote as grounded.',
        },
      },
    },
  },
  {
    name: 'verify_batch',
    description: `Check that quotes appear in the sources you provide (text, URL or uploaded file), many at once. Each item is a quote plus its source: inline text, a URL, or an uploaded asset.

Per item you get back whether the quote is grounded, how it matched (exact / normalized / fuzzy / unbound), the best-matching passage and score even when unbound, a verification band, and a feedback_token.

A fuzzy match is capped at needs_review and never reported as verified.

Use this when you need to:
- Check every citation in a document at once
- Confirm quotes you (or another model) produced actually appear in their sources
- Get feedback tokens so a human can accept or reject each result

Related: verify_claim returns a verdict from web search; get_source_preview shows one quote in place with a deep link; verify_feedback records a human verdict on one of these results.

Deterministic — no model calls. Credits: 1 per item — the work is per item, so a 200-claim batch costs 200. Max 200 items per call.`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        items: {
          type: 'array',
          description: 'The quotes to check, each against its own source (1-200 items).',
          minItems: 1,
          maxItems: 200,
          items: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                description: 'Your own id, echoed back on the result so you can map it.',
              },
              quote: { type: 'string', description: 'The claim or quote to check.' },
              source_text: {
                type: 'string',
                description: 'The source text to check the quote against. Provide this, or url, or asset_id.',
              },
              url: { type: 'string', description: 'A web source URL to resolve and check against. Provide this, or source_text, or asset_id.' },
              asset_id: {
                type: 'string',
                description: 'An uploaded asset ID (from upload_file or upload_url) to check against. Provide this, or source_text, or url.',
              },
              page: { type: 'number', description: '1-based page, for an asset source. Omit to search the whole asset.' },
            },
            required: ['quote'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'verify_feedback',
    description: `Record a human verdict on a verify_batch result. Pass the feedback_token from that result plus your verdict; the token carries the result summary, so token + verdict is enough.

Feedback is stored, so corrections accumulate over time.

Related: verify_batch produces the feedback_token. A result from verify_claim or review_document carries no feedback_token.

Credits: 1`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        token: {
          type: 'string',
          description: 'The feedback_token returned by verify_batch for the result being judged.',
        },
        verdict: {
          type: 'string',
          enum: ['correct', 'incorrect', 'unsure'],
          description: 'The verdict on that result.',
        },
        note: {
          type: 'string',
          description: 'Optional note or correction explaining the verdict.',
        },
      },
      required: ['token', 'verdict'],
    },
  },
  {
    name: 'analyze_conflicts',
    description: `Recompute totals and flag figures that conflict across the figures you supply. Input: figures already extracted (the extract_figures output format, or your own pipeline). The engine:

- **recomputes** every derivable metric from its primitives (gross margin from revenue and COGS, growth from two periods) and flags where the stated value does not match the computed one;
- **detects cross-document conflicts** — figures for the same metric/entity/period that disagree beyond the metric's tolerance;
- **flags semantic conflicts** — values that are each plausible alone but jointly impossible;
- returns a **review** flag with the concrete reasons a human should look.

Deterministic, with no model calls, so a conflict either exists or it does not. Works on supplied figures only.

Related: analyze_document takes a file instead of figures; extract_figures produces input in this format.

Credits: 1.`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        figures: {
          type: 'array',
          description: 'Figures extracted across one or more documents, in the extract_figures output format.',
          items: {
            type: 'object',
            properties: {
              metric: {
                type: 'string',
                description: 'Metric dictionary key, e.g. "gross_margin".',
              },
              value: {
                type: 'number',
                description: "Value normalized to the metric's canonical unit.",
              },
              unit: {
                type: 'string',
                enum: ['percent', 'multiple', 'currency', 'ratio', 'count', 'months'],
                description: 'Canonical unit.',
              },
              entity: { type: 'string', description: 'Entity scope, e.g. "subscription".' },
              period: { type: 'string', description: 'Period, e.g. "FY2024".' },
              provenance: {
                type: 'object',
                description: 'Where the value came from.',
                properties: {
                  assetId: { type: 'string', description: 'Asset ID of the source document.' },
                  documentName: { type: 'string', description: 'Display name of the source document.' },
                  page: { type: 'number', description: '1-based page.' },
                  sheet: { type: 'string', description: 'Sheet name, for a spreadsheet.' },
                  cell: { type: 'string', description: 'Cell reference, e.g. B4.' },
                  method: {
                    type: 'string',
                    enum: ['rule', 'model'],
                    description: 'How the value was extracted: rule (deterministic) or model (OCR or model read).',
                  },
                },
                required: ['assetId', 'documentName', 'method'],
              },
            },
            required: ['metric', 'value', 'unit', 'provenance'],
          },
        },
      },
      required: ['figures'],
    },
  },
  {
    name: 'analyze_document',
    description: `Analyze figures in an uploaded PDF, spreadsheet or JPEG/PNG/WebP image. Image figures are OCR/model reads that need source review; an absent or ambiguous figure is not a verified zero. Returns figures, conflicts, recomputations, a review flag and category. Checks internal numeric consistency only; external fact-checking of every claim is done by review_document.

- **Spreadsheets** (xlsx/xls/csv): extracted deterministically with exact cell provenance. No model calls.
- **PDFs**: the page image is read for the printed figures (it never computes); those are image reads, capped at needs_review. Requires image reading to be configured on the server.
- **JPEG/PNG/WebP**: OCR reads the image, then source-grounded finance analysis checks recognized figures. Incompatible or missing arithmetic scope remains unresolved.

Related: extract_figures returns the figures without conflict checks; analyze_conflicts checks figures you supply; ask_document answers one numeric question over supplied text; review_document fact-checks claims against external sources.

Credits: 3. The document is downloaded and parsed. PDFs and images may require vision reads. Rate-limited more strictly than compute-only endpoints.`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        asset_id: {
          type: 'string',
          description: 'The uploaded PDF, spreadsheet or JPEG/PNG/WebP asset ID from upload_file.',
        },
      },
      required: ['asset_id'],
    },
  },
  {
    name: 'classify_document',
    description: `Classify a document into a coarse **category** plus the fine multi-type **covers** it holds (a bundled workbook covers several). Deterministic and model-free — works with no model configured.

Use this when you need to:
- File an uploaded document into a data-room category
- Know what a workbook actually contains before reading it
- Produce the \`category\` and \`covers\` values that document_gaps accepts as input

Related: document_gaps lists the documents usually expected in a category; extract_document returns the text itself.

Credits: 1`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        ...assetRefProperties,
        taxonomy: {
          type: 'string',
          enum: ['vc', 'ma'],
          description: 'Taxonomy preset: "vc" (venture data-room) or "ma" (M&A). Default: vc',
          default: 'vc',
        },
      },
    },
  },
  {
    name: 'document_gaps',
    description: `The "usually also here" checklist for a category. Given the documents already filed in it, returns each expected document type flagged present or absent. An item counts as present when any document matches it by filename, category, or covered type.

Advisory — nothing blocks. Pure and deterministic, no I/O and no model calls.

Related: classify_document produces the category and covers for one file.

Credits: 1`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        category: {
          type: 'string',
          description: 'The category whose expected-documents checklist to compute.',
        },
        docs: {
          type: 'array',
          description: 'The documents currently filed in that category.',
          items: {
            type: 'object',
            properties: {
              filename: { type: 'string', description: 'File name, matched against expected document types.' },
              label: { type: 'string', description: 'Optional display label.' },
              category: { type: 'string', description: 'Category this document was filed under.' },
              covers: {
                type: 'array',
                items: { type: 'string' },
                description: 'Fine types this document covers, e.g. from classify_document.',
              },
            },
          },
        },
        taxonomy: {
          type: 'string',
          enum: ['vc', 'ma'],
          description: 'Taxonomy preset. Default: vc',
          default: 'vc',
        },
        stage: {
          type: 'string',
          enum: ['early', 'growth'],
          description: 'Company stage, to tailor the checklist.',
        },
      },
      required: ['category'],
    },
  },
  {
    name: 'extract_document',
    description: `Parse a PDF, scan, spreadsheet or office file to Markdown page by page (OCR included), with the page or sheet each part came from. Returns normalized text with provenance: whole-doc markdown, per-page/sheet units carrying their page or sheet, and (for spreadsheets) sheet names.

Handles PDF, spreadsheets, docx, pptx, html, txt and JPEG/PNG/WebP images. Deterministic-first; scanned PDFs and images fall back to vision OCR. Check the returned read status and issue: empty text is not proof that a document has no data.

Only the text display is truncated. Some MCP clients omit structuredContent. Keep source_version_id from upload_file; get_latest_representation and read_source_unit retrieve saved units by ID. If the IDs are unavailable, extract_pages costs 1 credit. Do not treat a truncated display as full coverage.

Extraction does not fact-check claims; whole-document or whole-slide external fact-checking is done by review_document, which reads the stored source itself.

Related: extract_pages returns chunks for RAG indexing instead of whole-document Markdown; extract_figures returns financial metrics only; analyze_document checks figures for internal conflicts.

Optional visual_rendition: true creates model-generated layout evidence for an owned JPEG/PNG and exact source_version_id. Supply an explicit idempotency_key and preserve it on uncertain recovery. Returns a partial representation and source_units IDs for read_source_unit without replacing the selected source. The dedicated visual endpoint refuses on an unsupported server; never fall back to ordinary extraction. Default extraction is unchanged. Inspect operation receipts for provider usage; a layout role is not certification.

Credits: 1`,
    inputSchema: {
      type: 'object' as const,
      properties: { ...assetRefProperties,
        mode: { type: 'string', enum: ['standard', 'lite'], description: 'lite or standard. When mode is omitted, accounts created on or after 20 November 2026 (04:00 UTC) read in lite and older accounts read in standard. lite is the faster, lower-cost read (balance estimate 0.12 credits a page); standard is the higher-accuracy read (0.75 credits a page), better on complex tables, handwriting and scans. Either can always be sent explicitly.' },
        visual_rendition: { type: 'boolean', description: 'Explicit JPEG/PNG layout evidence; requires owned asset_id, source_version_id and idempotency_key.' },
        source_version_id: { type: 'string', minLength: 1, maxLength: 191, description: 'Exact immutable owned source version, only with visual_rendition:true.' },
        idempotency_key: { type: 'string', pattern: '^[!-~]{1,128}$', description: 'Explicit operation identity for visual rendition. Preserve this key; never automatically redispatch under a new key.' },
      },
    },
  },
  {
    name: 'extract_figures',
    description: `Extract financial figures from a document with units, periods and source locations. Returns recognized financial metrics as tagged, source-grounded figures: the value normalized to its canonical unit, what it means (\`metric\`), \`unit\`, optional \`entity\`/\`period\`, a confidence \`band\`, whether it was confirmed against the cited cell (\`bound\`), and full \`provenance\` (asset, sheet, cell, page). This is not a complete inventory of every number.

This is deterministic financial-model reading: header scale ("$M" / "'000"), accounting negatives, period columns (FY2023 vs FY2024) and unit declarations are all honoured, so a percentage is never mis-read as a currency.

Reads spreadsheets (cell-level), PDFs with a text layer (grounded and cited by page), and other text formats deterministically. Scanned pages and images go through vision OCR first, then grounding, and are marked as model reads.

The output is in the figures format analyze_conflicts accepts.

Related: analyze_document reads the figures and also checks them for conflicts and recomputations; extract_document returns all text, not only metrics.

Credits: 2`,
    inputSchema: {
      type: 'object' as const,
      properties: { ...assetRefProperties },
    },
  },
  {
    name: 'accuracy_report',
    description: `The numeric engine's measured accuracy against its gold-set corpus: conflict detection rate and precision, and recompute correctness. Reproducible and checked on every build.

Returns measured figures for stating how accurate the verification is. Takes no input.

Related: these figures describe the engine behind analyze_conflicts and analyze_document; they are not a result for any of your documents.

Credits: 1`,
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
];

const claimScopeProperties = {
  entityId: { type: 'string', description: 'Entity scope id, or omit/null when unknown.' },
  metric: { type: 'string', description: 'Metric key, e.g. revenue.' },
  period: { type: 'string', description: 'Period label, e.g. FY2024.' },
  unit: { type: 'string', description: 'Unit when known.' },
  currency: { type: 'string', description: 'ISO currency when known.' },
  scale: { type: 'string', description: 'Scale declaration when known.' },
  basis: {
    type: 'string',
    enum: ['actual', 'forecast', 'assumption', 'unknown'],
    description: 'Claim basis.',
  },
  definition: { type: 'string', description: 'Definition text when known.' },
};

/** Stable public API workflows missing from the original v1 tool catalog. */
export const PUBLIC_EXTRA_TOOLS: ToolDefinition[] = [
  {
    name: 'upload_url',
    description: `Upload a file from a public HTTPS URL to Webcite and get an asset_id for extraction or review. Stores the original file bytes, including through hosted MCP. No caller credentials or headers are forwarded. Private addresses, unsafe redirects, unsupported formats, empty files and files over 100 MB are refused. This does not access a local file or a private chat attachment. Save asset_id, asset_url and source_version_id; use the owned asset_id for review and extraction. An uncertain failure does not prove that no upload charge occurred; preserve the receipt rather than automatically repeating it.

Related: upload_file takes a local file instead of a link.

Credits: 0`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        url: { type: 'string', maxLength: 8192, description: 'Public HTTPS URL of the original file, up to 8,192 characters; at most 100 MB.' },
        filename: { type: 'string', minLength: 1, maxLength: 255, description: 'Optional display filename, 1 to 255 characters, whose extension matches the fetched format (for example report.pdf).' },
      },
      required: ['url'],
    },
  },
  {
    name: 'get_credit_balance',
    description: 'Read the authenticated account credit balance for an explicit balance question or an unresolved credit refusal. A routine document review does not require this call; use inline credit_usage from normal responses. Costs 0 credits. Returns how many credits are left (remaining), used and total; no billing change is made. Related: webcite_guide with workflow=billing explains plan allocations and prices rather than this account\'s balance.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_document_review',
    description: 'Read a document review: claims, verdicts, citations and passages not covered. Reads the saved review by review_id without new analysis or credits. Page claims, uncovered passages, rejected candidates and explicit reviewer dispositions independently. The API key must own the review; an unknown review or one you do not own returns not_found. Related: get_document_review_job reports job status and progress, not results; review_document starts a review; get_citation reads a single-claim verification.',
    inputSchema: { type: 'object', properties: {
      review_id: { type: 'string', minLength: 1, description: 'Saved review ID, as returned by review_document or get_document_review_job.' },
      offset: { type: 'integer', minimum: 0, description: 'Claim offset, 0 or more. Default 0.' },
      limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Claims per page, 1 to 100 (default 50). Continue with next_offset until all claims are read.' },
      gap_offset: { type: 'integer', minimum: 0, description: 'Uncovered-passage offset, 0 or more. Default 0.' },
      gap_limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Uncovered passages per page, 1 to 100 (default 20). Continue with next_gap_offset.' },
      rejected_offset: { type: 'integer', minimum: 0, description: 'Rejected-candidate offset, 0 or more. Default 0.' },
      rejected_limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Rejected claim candidates per page, 1 to 100 (default 20). Continue with next_rejected_offset.' },
      disposition_offset: { type: 'integer', minimum: 0, description: 'Nonclaim-disposition offset, 0 or more. Default 0.' },
      disposition_limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Explicit nonclaim dispositions per page, 1 to 100 (default 20). Continue with next_disposition_offset.' },
    }, required: ['review_id'] },
  },
  {
    name: 'get_review_source_span',
    description: 'Read the exact text of one owned saved uncovered source passage for review, including an inactive failed residual review. A role may be unknown; this read does not establish structural or nonclaim proof. asset_id, start and end must exactly match one uncovered_source_spans entry that get_document_review lists for that review. Offsets are 0-based character positions (UTF-16) into the review\'s stored source, end exclusive, at most 16,000 apart. A span that is not a saved gap, or an asset outside that review, returns api_error 400; a running review or changed source returns api_error 409; an unknown review or one you do not own returns not_found. Related: get_document_review lists the uncovered passages and their offsets; record_review_nonclaim records a nonclaim assessment for the passage. Costs 0 credits.',
    inputSchema: { type: 'object', properties: {
      review_id: { type: 'string', minLength: 1, description: 'Saved review ID that holds the uncovered passage.' },
      asset_id: { type: 'string', format: 'uuid', description: 'Asset ID (UUID) of the reviewed source, as listed with the uncovered passage.' },
      start: { type: 'integer', minimum: 0, description: 'Start character offset of the saved uncovered passage, exactly as listed.' },
      end: { type: 'integer', minimum: 1, description: 'End character offset (exclusive), exactly as listed; the passage is at most 16,000 characters.' },
    }, required: ['review_id', 'asset_id', 'start', 'end'] },
  },
  {
    name: 'revise_document_claim_analysis',
    description: 'Re-evaluate one owned, settled saved claim using retained snippets and the current evidence policy, without new research, model calls or credits. The review must be inactive. Requires original_result_hash, as returned for the claim by get_document_review. Idempotent for the original result and policy version. Preserves the original result and credit receipt; missing scope assessment remains inconclusive. claim_id must be a claim of review_id: a claim outside the review returns api_error 409 Saved claim analysis not found, a different hash 409 Original analysis changed, an active review 409, and an unknown review or one you do not own not_found. Related: review_document with retry_failed resumes unfinished claims with new research; verify_claim checks a claim afresh.',
    inputSchema: { type: 'object', properties: {
      review_id: { type: 'string', minLength: 1, description: 'Saved review ID; the review must be inactive.' },
      claim_id: { type: 'string', minLength: 1, description: 'Saved claim ID within that review, as returned by get_document_review.' },
      original_result_hash: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'The claim\'s original_result_hash from get_document_review: 64 lower-case hex characters.' },
    }, required: ['review_id', 'claim_id', 'original_result_hash'] },
  },
  {
    name: 'record_review_nonclaim',
    description: 'Record an explicit assessment that an exact source-attested heading, table title or navigation passage contains no factual assertion. The assessment must cover the full passage text (get_review_source_span returns it); a structural role alone never proves nonclaim. Optional visual_evidence references stored model layout for the same immutable source; the server rechecks literal offsets and geometry. An isolated page footer can qualify, factual/numeric headings cannot. Agent actions are not analyst approval. Failed residual-only reviews may reconcile retained complete extraction responses without new generation; missing evidence refuses. Leave assertion-bearing passages uncovered and source partial. Records rationale and authenticated reviewer identity. review_id, asset_id, start and end must match one saved uncovered span exactly, as for get_review_source_span; otherwise api_error 400. Related: get_review_source_span reads the passage without recording anything. Costs 0 credits.',
    inputSchema: { type: 'object', properties: {
      review_id: { type: 'string', minLength: 1, description: 'Saved review ID that holds the uncovered passage.' },
      asset_id: { type: 'string', format: 'uuid', description: 'Asset ID (UUID) of the reviewed source.' },
      start: { type: 'integer', minimum: 0, description: 'Start character offset of the saved uncovered passage, exactly as listed.' },
      end: { type: 'integer', minimum: 1, description: 'End character offset (exclusive), exactly as listed.' },
      source_quote: { type: 'string', minLength: 1, maxLength: 16000, description: 'The full passage text exactly as get_review_source_span returned it; its length must equal end minus start (at most 16,000 characters).' },
      rationale: { type: 'string', minLength: 10, maxLength: 1000, description: 'Why the whole passage contains no factual assertion, 10 to 1,000 characters.' },
      visual_evidence: { type: 'object', additionalProperties: false, description: 'Optional reference to stored visual layout evidence for the same source; only these two fields are accepted.', properties: {
        representation_id: { type: 'string', minLength: 1, maxLength: 191, description: 'Visual representation ID returned by extract_document with visual_rendition, up to 191 characters.' },
        unit_key: { type: 'string', maxLength: 191, pattern: '^visual-page:[0-9]+:element:[0-9]+$', description: 'Visual unit key in the form visual-page:<n>:element:<n>.' },
      }, required: ['representation_id', 'unit_key'] },
    }, required: ['review_id', 'asset_id', 'start', 'end', 'source_quote', 'rationale'] },
  },
  {
    name: 'get_document_review_job',
    description: 'Check progress of a document review job. Reads the durable job by job_id at zero credits. Queued, running, waiting_parse and waiting_review are nonterminal. Terminal statuses are complete, partial_coverage, credits_exhausted and failed. Returns the job status, progress and review_id; saved claims and uncovered source spans are read by review_id with get_document_review. Related: review_document starts or resumes the job; get_ask_result reports an ask_document job, not a review.',
    inputSchema: { type: 'object', properties: {
      job_id: { type: 'string', minLength: 36, description: 'Review job ID returned by review_document: a 36-character UUID or 64 hex characters.' },
    }, required: ['job_id'] },
  },
  {
    name: 'review_document',
    description: 'Fact-check every material claim in an uploaded document and report coverage; starts a job and returns a job_id. Fits requests such as "audit this document" or "check every figure on this slide". Input: the existing asset_id(s), a prompt and a stable thread_id. The server parses the stored source itself, so no separate extraction step is needed. Unlike separate single-claim checks, it covers every claim and saves progress. Starts a durable full review and immediately returns a job_id; job status comes from get_document_review_job and saved result pages from get_document_review. Repeating the same input reuses its job without a new charge. A failed or credit-exhausted review resumes on the same thread and exact inputs with retry_failed: true and the returned retry_idempotency_key (or the original key); completed claims and the failed job receipt are preserved. Full coverage is reported only when coverage_complete is true. Related: verify_claim covers a single claim; extract_document only parses; analyze_document stays within the numbers of the file.',
    inputSchema: { type: 'object', properties: {
      prompt: { type: 'string', minLength: 1, description: 'What to verify in the uploaded document.' },
      asset_ids: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 }, description: 'One or more distinct uploaded asset IDs (from upload_file or upload_url) to review together.' },
      thread_id: { type: 'string', minLength: 1, description: 'Stable ID for this review. Reuse the same value and exact inputs to resume.' },
      review_scope: { type: 'string', enum: ['full'], description: 'Whole-document scope. This tool always requests full coverage; keep this value in resume_input.' },
      source_urls: { type: 'array', items: { type: 'string', format: 'uri' }, description: 'Official HTTPS reports supplied by the user or found with search_sources, including PDFs, that each claim must be checked against.' },
      filters: sourceFiltersInput,
      include_stance: { type: 'boolean', default: true, description: 'Analyze source stance; adds 1 credit per claim.' },
      include_verdict: { type: 'boolean', default: true, description: 'Generate a verdict; adds 1 credit per claim.' },
      max_account_credits: { type: 'integer', minimum: 1, maximum: 2147483647, description: 'Optional cap on new account-credit charges and outstanding holds for this execution, including a retry execution. Completed results replay without charge. Immutable for the same job/idempotency key; changing or omitting an existing cap conflicts. Does not cap provider cost or calls. Omission requests no execution cap.' },
      retry_failed: { type: 'boolean', default: false, description: 'Explicitly resume a diagnosed failed review on the same thread and inputs. Preserve the original idempotency key, or use the returned retry_idempotency_key. Completed claims and extraction responses are reused; the failed job receipt is retained.' },
      idempotency_key: { type: 'string', minLength: 1, maxLength: 128, description: 'Omit on first start. For retry_failed: true, reuse the original key or the returned retry_idempotency_key with exactly the same inputs.' },
    }, required: ['prompt', 'asset_ids', 'thread_id'] },
  },
  {
    name: 'register_source',
    description: 'Register original text or CSV bytes for an uploaded, owned asset. Returns a retained sourceVersionId and the assetId for source representation and numeric verification. The bytes are not compared with the asset\'s existing content: they become a new retained version and the asset\'s selected version, and identical bytes return the earlier version. An asset you do not own returns unauthorized (Source access denied). Related: upload_file and upload_url create the asset; publish_text_representation turns the registered version into readable units.',
    inputSchema: { type: 'object', properties: {
      asset_id: { type: 'string', minLength: 1, description: 'Owned asset ID to attach the original bytes to.' },
      filename: { type: 'string', minLength: 1, description: 'File name with an extension matching the bytes (for example data.csv), up to 255 characters.' },
      file_base64: { type: 'string', minLength: 4, description: 'Base64-encoded original file bytes, 1 byte to 20 MB decoded.' },
    }, required: ['asset_id', 'filename', 'file_base64'] },
  },
  {
    name: 'read_source_unit',
    description: 'Read one owned immutable source unit by the IDs returned from a source representation. All three IDs must come from one chain: source_version_id from upload_file, upload_url or register_source, and representation_id and source_unit_id from the same get_latest_representation or publish_text_representation result (or a visual rendition). If the unit does not belong to that representation, or the representation belongs to another version, the result is not_found (anchor_unresolved). A missing, unavailable or other account\'s source version returns not_found (Source version unavailable); an asset you do not own returns unauthorized (Source access denied). Returns its text and numeric content, which identify the figure_index values for numeric verification. Related: get_latest_representation lists the unit IDs; get_source_preview opens a page or URL by quote instead of by unit ID.',
    inputSchema: { type: 'object', properties: {
      source_version_id: { type: 'string', minLength: 1, description: 'Owned source version ID.' },
      representation_id: { type: 'string', minLength: 1, description: 'Representation ID from get_latest_representation, publish_text_representation or a visual rendition.' },
      source_unit_id: { type: 'string', minLength: 1, description: 'Source unit ID within that representation.' },
    }, required: ['source_version_id', 'representation_id', 'source_unit_id'] },
  },
  {
    name: 'publish_text_representation',
    description: 'Publish a deterministic text or CSV representation of an owned retained source. Returns representation and source unit IDs for verify_numeric_claim, shaped like the get_latest_representation result. Accepts plain or CSV sources of at most 1 MiB of UTF-8; form feeds split pages, at most 2,000 units; other sources return api_error 400. Repeating the call returns the same representation. A missing, unavailable or other account\'s source version returns not_found (Source version unavailable); an asset you do not own returns unauthorized (Source access denied). Related: get_latest_representation looks up an existing representation without creating one. No model call.',
    inputSchema: { type: 'object', properties: {
      source_version_id: { type: 'string', minLength: 1, description: 'Owned retained source version ID, as returned by register_source.' },
    }, required: ['source_version_id'] },
  },
  {
    name: 'get_latest_representation',
    description: 'Locate the latest representation and source unit IDs of an owned retained source. These IDs address source units for evidence reads and numeric verification. ID chain: upload_file, upload_url or register_source returns source_version_id; it returns its representationId and each unit\'s sourceUnitId, locator and state (units sorted by unit key, so page:10 precedes page:2; at most 2,000; no content). "Latest" does not mean "newest": it succeeds only when the version has exactly one representation (or one selected analysis); with two or more it returns api_error 409 Representation selection required, and with none not_found. A missing, unavailable or other account\'s source version returns not_found (Source version unavailable); an asset you do not own returns unauthorized (Source access denied). Returns IDs only; read_source_unit returns a unit\'s text, and get_source_preview shows a cited passage. Related: publish_text_representation creates a representation when none exists.',
    inputSchema: { type: 'object', properties: {
      source_version_id: { type: 'string', minLength: 1, description: 'Owned retained source version ID, as returned by upload_file, upload_url or register_source.' },
    }, required: ['source_version_id'] },
  },
  {
    name: 'ask_document',
    description: 'Answer one numeric question from document text you supply, with each number checked against that text. Starts a job and returns a job ID; the result is read with get_ask_result. It does not search for external source URLs or identify the original publisher. Costs 5 credits. Unverified numbers remain null. Related: verify_claim checks a claim against web sources; analyze_document checks figures in an uploaded file; extract_figures lists recognized metrics.',
    inputSchema: { type: 'object', properties: {
      question: { type: 'string', minLength: 1, maxLength: 2000, description: 'The numeric question to answer from the document, 1 to 2,000 characters.' },
      documentText: { type: 'string', minLength: 1, maxLength: 2000000, description: 'The document text to answer from (for example extract_document Markdown), up to 2,000,000 characters.' },
      documentName: { type: 'string', maxLength: 300, description: 'Optional label for the document, up to 300 characters.' },
      hasTextLayer: { type: 'boolean', description: 'Set false when the source is a scan with no text layer, so an empty read is reported as needing OCR.' },
      topK: { type: 'integer', minimum: 1, maximum: 20, description: 'Retrieved passages used to draft the answer, 1 to 20 (server default 8).' },
    }, required: ['question', 'documentText'] },
  },
  {
    name: 'get_ask_result',
    description: 'Read the status and answer of an ask_document job by its job ID. Returns queued, running, done or failed status and the checked result when ready; a failed job carries an error code and message. An unknown job or one you do not own returns not_found. Costs 0 credits. Related: get_document_review_job reports document review jobs, not ask_document jobs.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', minLength: 1, description: 'Job ID returned by ask_document.' } }, required: ['id'] },
  },
  {
    name: 'extract_pages',
    description: 'Split an uploaded document into citation-ready chunks with page, sheet or section anchors, for RAG indexing. Returns the chunks, plus extraction state and reason even when no chunks exist. An asset you do not own returns not_found (Asset not found). Related: extract_document returns whole-document Markdown with per-page units for reading; extract_figures returns financial metrics. Costs 1 credit.',
    inputSchema: { type: 'object', properties: { ...assetRefProperties,
      mode: { type: 'string', enum: ['standard', 'lite'], description: 'lite or standard. When mode is omitted, accounts created on or after 20 November 2026 (04:00 UTC) read in lite and older accounts read in standard. lite is the faster, lower-cost read (balance estimate 0.12 credits a page); standard is the higher-accuracy read (0.75 credits a page), better on complex tables, handwriting and scans. Either can always be sent explicitly.' }, } },
  },
  {
    name: 'prepare_ocr_rescue',
    description: 'Prepare judged OCR rescue for an owned OCR source representation before previewing unresolved citations. A new successful preparation costs 5 credits; retained replays cost 0 credits. Requires the backend OCR feature; return unavailable states honestly. representation_id must be a representation of source_version_id (from get_latest_representation), otherwise not_found. Returns either attempted false with code disabled or not_ocr, or prepared, calibrationKey, candidateCount and decidedAt. Related: get_source_preview previews citations; extract_document is the ordinary extraction, with OCR fallback.',
    inputSchema: { type: 'object', properties: {
      source_version_id: { type: 'string', minLength: 1, description: 'Owned source version ID.' },
      representation_id: { type: 'string', minLength: 1, description: 'ID of the OCR source representation to prepare.' },
    }, required: ['source_version_id', 'representation_id'] },
  },
  {
    name: 'verify_numeric_claim',
    description: 'Assess arithmetic against one or two retained figures from owned source units. This is arithmetic scope, not full semantic verification. Each operand\'s three IDs must belong together as for read_source_unit, or the result is not_found; figure_index is 0-based over the values within the unit\'s first 20,000 characters (CSV year columns skipped); an out-of-range or ambiguous index returns api_error 400. Returns outcome supported, contradicted, escalate or not_applicable, with scope arithmetic_only. Related: verify_claim checks a claim against web sources; analyze_conflicts recomputes metrics across many supplied figures.',
    inputSchema: { type: 'object', properties: {
      claim: { type: 'string', minLength: 1, maxLength: 10000, description: 'The sentence whose arithmetic to check, 1 to 10,000 characters.' },
      operands: { type: 'array', minItems: 1, maxItems: 2, description: 'One or two retained figures the claim relies on.', items: { type: 'object',
        properties: {
          source_version_id: { type: 'string', description: 'Owned source version ID.' },
          representation_id: { type: 'string', description: 'Representation ID holding the unit.' },
          source_unit_id: { type: 'string', description: 'Source unit ID holding the figure.' },
          figure_index: { type: 'integer', minimum: 0, maximum: 10000, description: '0-based index of the figure within that unit\'s numeric content, as read with read_source_unit.' },
        }, required: ['source_version_id', 'representation_id', 'source_unit_id', 'figure_index'],
      } },
    }, required: ['claim', 'operands'] },
  },
];

export const PUBLIC_EXTRA_ENDPOINT_TOOLS: Record<string, string> = {
  'POST /api/v1/upload/url': 'upload_url',
  'GET /api/v1/payment/credits/balance': 'get_credit_balance',
  'GET /api/v1/playground/chat/document-reviews/:reviewId': 'get_document_review',
  'POST /api/v1/playground/chat/document-reviews/:reviewId/claims/:claimId/analysis-revisions': 'revise_document_claim_analysis',
  'GET /api/v1/playground/chat/document-reviews/:reviewId/source-span': 'get_review_source_span',
  'POST /api/v1/playground/chat/document-reviews/:reviewId/nonclaim-dispositions': 'record_review_nonclaim',
  'GET /api/v1/playground/chat/document-review-jobs/:jobId': 'get_document_review_job',
  'POST /api/v1/playground/chat/document-review-jobs': 'review_document',
  'POST /api/v2/sources': 'register_source',
  'GET /api/v2/sources/:versionId/representations/:representationId/units/:unitId': 'read_source_unit',
  'POST /api/v2/sources/:versionId/representations/text': 'publish_text_representation',
  'GET /api/v2/sources/:versionId/representations/latest': 'get_latest_representation',
  'POST /api/v1/ask': 'ask_document',
  'GET /api/v1/ask/:id': 'get_ask_result',
  'POST /api/v1/extract/pages': 'extract_pages',
  'POST /api/v2/sources/:versionId/representations/:representationId/prepare-ocr-rescue': 'prepare_ocr_rescue',
  'POST /api/v2/verify/numeric': 'verify_numeric_claim',
};

/**
 * W1 context/evidence tools: map to Webcite HTTP v2 routes.
 * Scope always comes from the authenticated API key, never from MCP annotations.
 */
export const CONTEXT_TOOLS: ToolDefinition[] = [
  {
    name: 'repair_folder_generation',
    description: 'Repair failed quoted claims in a complete retained native folder generation. Optional claim_orders selects unique existing orders for explicit source-backed wording or heading correction, preserving all unselected claims, order and layout; it cannot be combined with reuse_proof. For retained_reply_id completion, repeat the exact parent claim_orders and max_tokens; changed selection refuses. Scope comes from the authenticated API key, never MCP annotations. Requires current write permission, unchanged original offered source bytes and an explicit idempotency key. Optional retained_reply_id completes only failed proof from that exact completed paid reply with the same max_tokens, preserving its valid repairs. Model repair uses one separate five-credit operation, no new query, retrieval or first draft. Optional reuse_proof names a published donor generation and unique claim_orders, without retained_reply_id: exact matching claim text and current literal physical proof are unioned with existing quotes, preserving other claims/layout and paid lineage, at zero credits and zero model attempts. Quote/number guards apply; semantic entailment remains not_checked. Preserve failed replies and inspect receipts before another intent. Available in the full profile.',
    inputSchema: { type: 'object', properties: {
      folder_id: { type: 'string', minLength: 1, maxLength: 200 },
      generation_id: { type: 'string', format: 'uuid' },
      idempotency_key: { type: 'string', pattern: '^[!-~]{1,128}$' },
      max_tokens: { type: 'integer', minimum: 256, maximum: 8192, default: 4096 },
      claim_orders: { type: 'array', minItems: 1, maxItems: 100, uniqueItems: true,
        items: { type: 'integer', minimum: 0, maximum: 99 } },
      claim_constraints: { type: 'array', maxItems: 100, items: { type: 'object',
        additionalProperties: false, required: ['order', 'source_literal'], properties: {
          order: { type: 'integer', minimum: 0, maximum: 99 }, source_literal: { type: 'boolean' },
        } }, description: 'Only with retained_reply_id and explicit claim_orders. Unique selected orders; true requires an exact whole-source quotation, false permits prose. Absent preserves legacy mode; [] selects typed completion. Cannot be combined with reuse_proof.' },
      original_instruction: { type: 'string', minLength: 1, maxLength: 8000, description: 'Exact retained original task. Server verifies its instructionHash before reservation; request intent, never source evidence.' },
      retained_reply_id: { type: 'string', format: 'uuid' },
      reuse_proof: { type: 'object', additionalProperties: false, properties: {
        generation_id: { type: 'string', format: 'uuid' },
        claim_orders: { type: 'array', minItems: 1, maxItems: 100, uniqueItems: true,
          items: { type: 'integer', minimum: 0, maximum: 99 } },
      }, required: ['generation_id', 'claim_orders'] },
    }, required: ['folder_id', 'generation_id', 'idempotency_key'] },
  },
  {
    name: 'get_answer',
    description: `Resolve an immutable answer revision by ID. Returns the sealed answer text, packet identities, justifications, spans and presentation numbers.

Does not regenerate evidence or call a model — retrieval only. Unknown or unauthorized IDs fail explicitly. Blank/whitespace/surrounding-padded revision_id → incomplete_answer_revision_identity (W3 #264/#279 pad honesty — never trim-launder into a certified sealed answer).

Credits: 1. HTTP: GET /api/v2/answers/:revisionId`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        revision_id: {
          type: 'string',
          description:
            'Non-blank unpadded immutable answer revision ID. Blank/whitespace/surrounding-padded → incomplete_answer_revision_identity (never trim-launder).',
        },
      },
      required: ['revision_id'],
    },
  },
  {
    name: 'get_evidence_packet',
    description: `Resolve a sealed evidence packet by ID. Returns the frozen packet, refs and presentation numbers without re-running extraction or support checks. Blank/whitespace/surrounding-padded packet_id → incomplete_packet_identity (W3 #264/#279 pad honesty — never trim-launder into a certified sealed packet).

Credits: 1. HTTP: GET /api/v2/evidence-packets/:id`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        packet_id: {
          type: 'string',
          description:
            'Non-blank unpadded sealed evidence packet ID. Blank/whitespace/surrounding-padded → incomplete_packet_identity (never trim-launder).',
        },
      },
      required: ['packet_id'],
    },
  },
  {
    name: 'query_context',
    description: `Query persisted context for numbers or passages. A successful no-match (status refuse / empty refs) is not a tool failure — it means nothing matched under current authorization. Blank/whitespace/surrounding-padded ClaimScope filters fail closed (padded_lookup_filter; backend #307 — equal pads never bind lookup_number).

Blank/whitespace or surrounding-padded query text fails closed as padded_select_text (backend #314 selectPassage) — equal pads never certify a lexical select and must not trim-launder into seeds.

Blank/whitespace or surrounding-padded source_texts → padded_source_text; blank/whitespace/surrounding-padded source_version_ids → incomplete_source_version_identity — equal pads never materialize or pin a query source and must not trim-launder (#264/#279 / #314 honesty).

Blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified query-context replay; same honesty as settle/compare_assertions #92/#105).

Never supply tenant/scope fields; the API derives scope from the API key.

Credits: 1. HTTP: POST /api/v2/context/query`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        text: {
          type: 'string',
          description:
            'Natural-language query (e.g. "What was revenue in FY2024?"). Non-blank unpadded; blank/whitespace/surrounding-padded → padded_select_text (#314).',
        },
        source_texts: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Optional inline source texts to materialize. Blank/whitespace/surrounding-padded entries → padded_source_text (never trim-launder).',
        },
        source_version_ids: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Optional persisted source version IDs aligned with source_texts. Blank/whitespace/surrounding-padded → incomplete_source_version_identity (never trim-launder).',
        },
        filters: {
          type: 'object',
          description:
            'Optional claim-scope filters (metric, period, entityId, …). Blank/whitespace/surrounding-padded values → padded_lookup_filter (#307; never trim-launder into a certified bind).',
          properties: claimScopeProperties,
        },
        max_hops: {
          type: 'number',
          enum: [0, 1, 2],
          description: 'Authorized expansion hops. Default: 1',
          default: 1,
        },
        limit: {
          type: 'number',
          description: 'Max passage refs to return. Default: 10',
          default: 10,
          minimum: 1,
          maximum: 50,
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a query-context replay pin).',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'compare_assertions',
    description: `Compare two claim scopes. Returns same, different, or unknown — unknown is never treated as contradiction. Blank/whitespace/surrounding-padded ClaimScope string fields on left/right fail closed (padded_compare_filter; same honesty as resolve_seeds #311 / query_context #307 — equal pads never certify same/different and must not trim-launder). Blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified compare-assertions replay; same honesty as settle/compare_evaluations #92/#101).

Credits: 1. HTTP: POST /api/v2/context/compare-assertions`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        left: {
          type: 'object',
          description:
            'Left claim scope. Blank/whitespace/surrounding-padded string fields → padded_compare_filter (never trim-launder).',
          properties: claimScopeProperties,
        },
        right: {
          type: 'object',
          description:
            'Right claim scope. Blank/whitespace/surrounding-padded string fields → padded_compare_filter (never trim-launder).',
          properties: claimScopeProperties,
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a compare-assertions replay pin).',
        },
      },
      required: ['left', 'right'],
    },
  },
  {
    name: 'resolve_fragment_uses',
    description: `A_SELECT_USES: resolve authorized fragment uses for a selector. Returns matchKind (exact/contains/contained/overlap); semanticSupport is always false — overlap never implies support. Successful refuse is not a tool failure. Prefer packet_id or answer_revision_id for a sealed server catalog; client fragments/groups/links are refused when either sealed id is set. Blank/whitespace/surrounding-padded selector.representationId → incomplete_representation_identity; blank/whitespace/surrounding-padded packet_id → incomplete_packet_identity; blank/whitespace/surrounding-padded answer_revision_id → incomplete_answer_revision_identity (W3 #264/#279 — never trim-launder into a certified sealed catalog hit). Blank/whitespace/surrounding-padded allowed_fragment_ids → incomplete_allowed_fragment_identity (expand_seeds #68 allow-list honesty — never trim-launder into a certified authorization pin). Blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified resolve-uses replay; same honesty as settle/compare_assertions #92/#105).

Credits: 1. HTTP: POST /api/v2/context/fragments/resolve-uses`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        selector: {
          type: 'object',
          description:
            'FragmentSelector with kind (tokens|image) and non-blank unpadded representationId. Blank/whitespace/surrounding-padded representationId → incomplete_representation_identity (never trim-launder). Unsupported kinds refuse.',
        },
        packet_id: {
          type: 'string',
          description:
            'Non-blank unpadded sealed evidence packet id — catalog loaded server-side. Mutually exclusive with answer_revision_id; omit client catalog rows. Blank/whitespace/surrounding-padded → incomplete_packet_identity (never trim-launder).',
        },
        answer_revision_id: {
          type: 'string',
          description:
            'Non-blank unpadded sealed answer revision id — evidence catalog loaded server-side. Mutually exclusive with packet_id; omit client catalog rows. Blank/whitespace/surrounding-padded → incomplete_answer_revision_identity (never trim-launder).',
        },
        fragments: {
          type: 'array',
          description:
            'Optional authorized SourceFragment catalog (empty → no matches). Forbidden when packet_id or answer_revision_id is set.',
          items: { type: 'object' },
        },
        groups: {
          type: 'array',
          description:
            'Optional EvidenceGroup rows for groupIds on matches. Forbidden when a sealed id is set.',
          items: { type: 'object' },
        },
        links: {
          type: 'array',
          description:
            'Optional EvidenceLink rows for linkIds on matches. Forbidden when a sealed id is set.',
          items: { type: 'object' },
        },
        consumers: {
          type: 'array',
          description:
            'Optional consumer rows (fragment_id/consumer_id/use_age). Forbidden when a sealed id is set.',
          items: { type: 'object' },
        },
        allowed_fragment_ids: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Optional authorization allow-list (non-blank unpadded ids); fragments outside are ignored. Blank/whitespace/surrounding-padded → incomplete_allowed_fragment_identity (never trim-launder). Forbidden when a sealed id is set.',
        },
        cursor: {
          type: 'string',
          description: 'Pagination cursor from a prior nextCursor.',
        },
        limit: {
          type: 'number',
          description: 'Max matches to return. Default: 50',
          default: 50,
          minimum: 1,
          maximum: 200,
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a resolve-fragment-uses replay pin).',
        },
      },
      required: ['selector'],
    },
  },
  {
    name: 'get_change_impact',
    description: `Inspect freshness and/or packet change impact (W3). Pass answer_revision_id for sealed-answer freshness, and/or changed_ids (+ optional links/packet_id/window) for packet dependency impact. Blank/whitespace/padded answer_revision_id → incomplete_answer_revision_identity; blank/whitespace/padded packet_id → incomplete_packet_identity (never trim-launder into a certified hit; W3 #264/#279 pad honesty). Blank/whitespace/padded changed_ids → incomplete_changed_ids; blank/whitespace/padded link endpoints → incomplete_dependency_graph; source_id === consumer_id → self_loop_dependency; incomplete sealed-packet or dependency graphs fail closed as change_impact_incomplete — never silent empty "no impact". Historical answer content stays sealed. Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified change-impact replay pin; same honesty as settle/assess_support #92/#102).

Credits: 1. HTTP: POST /api/v2/context/change-impact`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        answer_revision_id: {
          type: 'string',
          description:
            'Non-blank unpadded answer revision for freshness. Blank/whitespace/surrounding-padded → incomplete_answer_revision_identity (never trim-launder).',
        },
        packet_id: {
          type: 'string',
          description:
            'Optional non-blank unpadded sealed packet id. Blank/whitespace/surrounding-padded → incomplete_packet_identity. When set with changed_ids, missing packets fail closed (change_impact_incomplete).',
        },
        changed_ids: {
          type: 'array',
          description:
            'Changed source/node ids for packet dependency impact. Blank/whitespace/padded entries → incomplete_changed_ids (never stripped into certified empty impact).',
          items: {
            type: 'string',
            description: 'Non-blank unpadded root id; blank/whitespace/padded → incomplete_changed_ids.',
          },
        },
        links: {
          type: 'array',
          description:
            'Dependency links (source_id → consumer_id). Blank/whitespace/padded endpoints → incomplete_dependency_graph; source_id === consumer_id → self_loop_dependency (never certified empty no-downstream). Omit → missing_dependency_graph.',
          items: {
            type: 'object',
            properties: {
              source_id: {
                type: 'string',
                description:
                  'Non-blank unpadded source id distinct from consumer_id; blank/whitespace/padded → incomplete_dependency_graph; equal to consumer_id → self_loop_dependency.',
              },
              consumer_id: {
                type: 'string',
                description:
                  'Non-blank unpadded consumer id distinct from source_id; blank/whitespace/padded → incomplete_dependency_graph; equal to source_id → self_loop_dependency.',
              },
            },
            required: ['source_id', 'consumer_id'],
          },
        },
        observed_at_ms: {
          type: ['number', 'null'],
          description: 'Observation time for optional impact window (null is unresolved).',
        },
        window: {
          type: 'object',
          description: 'Half-open observation window { start_ms, end_ms }.',
          properties: {
            start_ms: { type: 'number' },
            end_ms: { type: 'number' },
          },
          required: ['start_ms', 'end_ms'],
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a change-impact replay pin).',
        },
      },
    },
  },
  {
    name: 'create_evidence_packet',
    description: `Create a sealed evidence packet from authorized source bindings. The server builds and seals the packet — clients cannot supply a certified payload. Blank/whitespace or surrounding-padded claim_text → padded_claim_text (same honesty as selectPassage #314 / resolve_seeds text — never trim-launder into a certified sealed claim). Optional operator_class blank/padded → padded_operator_class (never trim-launder into a sealed class label). Blank/whitespace/surrounding-padded binding ids (source_version_id / source_unit_id / representation_id) → incomplete_binding_identity (W3 #264/#279 pad honesty — never trim-launder into a certified sealed packet). Optional binding snippet blank/padded → padded_binding_snippet; optional binding seed blank/padded → incomplete_binding_seed_identity (never trim-launder into a sealed packet). Optional idempotency_key blank/padded → incomplete_operation_idempotency_identity (never trim-launder into a sealed packet replay; same honesty as settle/link #92/#94).

Scope comes from the authenticated API. Pass a non-blank unpadded idempotency_key to settle once under retries.

Credits: 2. HTTP: POST /api/v2/context/evidence-packets`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        claim_text: {
          type: 'string',
          description:
            'Non-blank unpadded claim text frozen into the packet assertions. Blank/whitespace/surrounding-padded → padded_claim_text (never trim-launder).',
        },
        operator_class: {
          type: 'string',
          description:
            'Optional non-blank unpadded operator class label (default select_passage). Blank/whitespace/surrounding-padded → padded_operator_class (never trim-launder).',
        },
        bindings: {
          type: 'array',
          description:
            'Authorized source unit bindings to seal. Blank/whitespace/surrounding-padded source_version_id / source_unit_id / representation_id → incomplete_binding_identity; blank/padded optional snippet → padded_binding_snippet; blank/padded optional seed → incomplete_binding_seed_identity (never trim-launder).',
          items: {
            type: 'object',
            properties: {
              source_version_id: {
                type: 'string',
                description:
                  'Non-blank unpadded source version id. Blank/whitespace/surrounding-padded → incomplete_binding_identity.',
              },
              source_unit_id: {
                type: 'string',
                description:
                  'Non-blank unpadded source unit id. Blank/whitespace/surrounding-padded → incomplete_binding_identity.',
              },
              representation_id: {
                type: 'string',
                description:
                  'Non-blank unpadded representation id. Blank/whitespace/surrounding-padded → incomplete_binding_identity.',
              },
              snippet: {
                type: 'string',
                description:
                  'Optional non-blank unpadded quote snippet. Blank/whitespace/surrounding-padded → padded_binding_snippet (never trim-launder).',
              },
              seed: {
                type: 'string',
                description:
                  'Optional non-blank unpadded seed id. Blank/whitespace/surrounding-padded → incomplete_binding_seed_identity (never trim-launder).',
              },
            },
            required: ['source_version_id', 'source_unit_id', 'representation_id'],
          },
          minItems: 1,
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional non-blank unpadded idempotency key so retries settle once. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
      },
      required: ['claim_text', 'bindings'],
    },
  },
  {
    name: 'assess_support',
    description: `Assess evidence support for a claim revision. Exact binding alone never invents support; tier ceilings cap machine judgments (I3). Blank/whitespace/surrounding-padded claim_revision_id → incomplete_claim_revision_identity; blank/whitespace/surrounding-padded claim_hash → incomplete_claim_hash_identity; blank/whitespace/surrounding-padded evidence_group_revision_id → incomplete_evidence_group_identity; blank/whitespace/surrounding-padded alternative_fragment_id → incomplete_alternative_fragment_identity (backend assessSupportBodySchema evidenceId — never trim-launder into a certified assessment). Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified assess-support replay pin; same honesty as settle/packet #92/#98).

Scope comes from the authenticated API.

Credits: 1. HTTP: POST /api/v2/context/assess-support`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        claim_revision_id: {
          type: 'string',
          description:
            'Non-blank unpadded claim revision under assessment. Blank/whitespace/surrounding-padded → incomplete_claim_revision_identity (never trim-launder).',
        },
        claim_hash: {
          type: 'string',
          description:
            'Non-blank unpadded hash of the claim text checked against the evidence group. Blank/whitespace/surrounding-padded → incomplete_claim_hash_identity (never trim-launder).',
        },
        evidence_group_revision_id: {
          type: 'string',
          description:
            'Non-blank unpadded evidence group revision. Blank/whitespace/surrounding-padded → incomplete_evidence_group_identity (never trim-launder).',
        },
        alternative_fragment_id: {
          type: 'string',
          description:
            'Optional competing fragment id. Blank/whitespace/surrounding-padded → incomplete_alternative_fragment_identity (never trim-launder); null omits.',
        },
        tier: {
          type: 'integer',
          enum: [1, 2, 3],
          description: 'Claim structure tier ceiling (default 3).',
        },
        proposed: {
          type: 'string',
          description: 'Optional proposed machine support before the tier ceiling.',
        },
        binding: {
          type: 'string',
          description: 'Optional binding state (exact/normalized/fuzzy/ambiguous/unresolved).',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into an assess-support replay pin).',
        },
      },
      required: ['claim_revision_id', 'claim_hash', 'evidence_group_revision_id'],
    },
  },
  {
    name: 'assess_meaning',
    description: `Assess meaning / authority / false-claim facets independently (C5). Never collapses into one badge. Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified assess-meaning replay pin; same honesty as assess_support #102 / settle #92).

Credits: 1. HTTP: POST /api/v2/context/assess-meaning`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        assessment: {
          type: 'object',
          description: 'MeaningAssessment payload (ids, semanticReview, operationId, …).',
        },
        known_false_claim: {
          type: 'boolean',
          description: 'When true, evaluate false-claim support facet.',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into an assess-meaning replay pin).',
        },
      },
      required: ['assessment'],
    },
  },
  {
    name: 'number_inventory',
    description: `W2 A_WORKBENCH_COUNTS: count numeric occurrences by recognition state (read/uncertain/unreadable). Dedupes by occurrence id only — same magnitude at two locations stays two rows. Incomplete identity (blank/whitespace or surrounding-padded id or fragment_id)/blank or surrounding-padded raw/non-null blank or surrounding-padded normalized_decimal/invalid missing or surrounding-padded method/interpretation/recognition, or unreadable rows that claim a normalized decimal, fail closed as number_inventory_incomplete (never silently repaired; never invent method=native; never trim-launder padded labels). Coverage complete means certified counts; unknown must not be treated as a certified inventory. Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified number-inventory replay pin; same honesty as settle/formal_eligibility #92/#107). Lean formal_check source trailing newlines are out of scope for this tool.

Credits: 1. HTTP: POST /api/v2/context/numbers/inventory`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        occurrences: {
          type: 'array',
          description:
            'NumericOccurrence rows. recognition_state + non-blank unpadded raw + valid unpadded method required for complete coverage (method is never defaulted to native). Non-blank unpadded id + fragment_id required (whitespace/padded → missing_occurrence_identity). Blank/padded raw → missing_occurrence_raw. Padded method/interpretation/recognition → invalid_occurrence_method|interpretation|recognition_state.',
          items: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                description:
                  'Occurrence identity; blank/whitespace/padded (id !== trim) → missing_occurrence_identity.',
              },
              raw: {
                type: 'string',
                description:
                  'Non-blank unpadded glyph text; blank/whitespace or surrounding-padded (raw !== trim) → missing_occurrence_raw.',
              },
              fragment_id: {
                type: 'string',
                description:
                  'Fragment identity; blank/whitespace/padded → missing_occurrence_identity.',
              },
              fragmentId: {
                type: 'string',
                description:
                  'Alias of fragment_id; blank/whitespace/padded → missing_occurrence_identity.',
              },
              normalized_decimal: {
                type: ['string', 'null'],
                description:
                  'Optional magnitude; non-null blank/whitespace or surrounding-padded → blank_normalized_decimal. null allowed.',
              },
              normalizedDecimal: {
                type: ['string', 'null'],
                description:
                  'Alias of normalized_decimal; non-null blank/padded → blank_normalized_decimal.',
              },
              interpretation: {
                type: 'string',
                enum: [
                  'measure',
                  'date',
                  'identifier',
                  'ordinal',
                  'range',
                  'formula',
                  'unknown',
                ],
                description:
                  'Label; surrounding-padded (value !== trim) → invalid_occurrence_interpretation (#300).',
              },
              method: {
                type: 'string',
                enum: ['native', 'ocr', 'asr', 'human', 'chart_estimate'],
                description:
                  'Capture method. Omit/blank/invalid/padded → invalid_occurrence_method (HTTP never invents native; never trim-launder).',
              },
              recognition_state: {
                type: 'string',
                enum: ['read', 'uncertain', 'unreadable'],
                description:
                  'Recognition; surrounding-padded → invalid_recognition_state (#300).',
              },
              recognitionState: {
                type: 'string',
                enum: ['read', 'uncertain', 'unreadable'],
                description:
                  'Alias of recognition_state; surrounding-padded → invalid_recognition_state.',
              },
            },
          },
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a number-inventory replay pin).',
        },
      },
      required: ['occurrences'],
    },
  },
  {
    name: 'find_contradictions',
    description: `Find pairwise contradiction candidates over interval-valued claims (W3). Unknown/open/blank/padded bounds never invent a contradiction. Blank/whitespace/surrounding-padded interval endpoints and missing/blank/padded decimals on conflicting or unknown pairs fail closed as contradiction_scan_incomplete (unknown_interval_bounds / missing_decimal_value; backend #289) — never trim-launder pads into certified known bounds or magnitudes, and never treat an empty pair list as a certified all-clear. Coverage complete means a certified scan. Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified contradiction-scan replay pin; same honesty as settle/compare/assess #92/#99/#101/#102).

Credits: 1. HTTP: POST /api/v2/context/contradictions`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        claims: {
          type: 'array',
          minItems: 2,
          description:
            'Interval-valued claims. Blank/whitespace/surrounding-padded from/to → unknown bounds (#289); missing/blank/padded decimal_value on overlapping/unknown pairs → missing_decimal_value (HTTP refuses; never trim-launder).',
          items: {
            type: 'object',
            properties: {
              interval: {
                type: 'object',
                properties: {
                  from: {
                    type: ['string', 'null'],
                    description:
                      'Inclusive start; blank/whitespace/surrounding-padded is unknown (#289; never invents or trim-launders a bound).',
                  },
                  to: {
                    type: ['string', 'null'],
                    description:
                      'Exclusive end; blank/whitespace/surrounding-padded is unknown (#289; never invents or trim-launders a bound).',
                  },
                },
                required: ['from', 'to'],
              },
              decimal_value: {
                type: ['string', 'null'],
                description:
                  'Exact decimal text. Null/blank/surrounding-padded on conflicting or unknown-bound pairs → contradiction_scan_incomplete: missing_decimal_value (#289; never trim-launder " 10 " into 10).',
              },
            },
            required: ['interval', 'decimal_value'],
          },
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a contradiction-scan replay pin).',
        },
      },
      required: ['claims'],
    },
  },
  {
    name: 'formal_eligibility',
    description: `Check exact-proof obligation eligibility (P1). Uncertain recognition never promotes. Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified formal-eligibility replay pin; same honesty as settle/assess_support #92/#102). Lean formal_check source trailing newlines are out of scope for this tool.

Credits: 1. HTTP: POST /api/v2/context/formal/eligibility`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        decimal: { type: ['string', 'null'] },
        unit: { type: ['string', 'null'] },
        scale: { type: ['string', 'null'] },
        basis_reviewed: { type: 'boolean' },
        recognition: { type: 'string', enum: ['native', 'reviewed', 'uncertain'] },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a formal-eligibility replay pin).',
        },
      },
      required: ['basis_reviewed', 'recognition'],
    },
  },
  {
    name: 'formal_check',
    description: `Check a bounded Lean certificate (P2). Static gates always run; Lean exec is optional. Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified formal-check replay pin; same honesty as settle/formal_eligibility #92/#107). Lean source is passed through unchanged — trailing newlines must not be trim-laundered.

Credits: 1. HTTP: POST /api/v2/context/formal/check`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        source: {
          type: 'string',
          description:
            'Lean source text to check (template subset only). Passed through unchanged; trailing newlines are preserved.',
        },
        toolchain_version: { type: 'string', description: 'Approved pin, e.g. v4.33.1' },
        checker_digest: { type: 'string' },
        require_lean: { type: 'boolean' },
        timeout_ms: { type: 'number' },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a formal-check replay pin).',
        },
      },
      required: ['source'],
    },
  },
  {
    name: 'create_claim_relation',
    description: `Persist a formalized claim relation (C1). Unrecognised predicates are refused. Blank/whitespace/surrounding-padded predicate → incomplete_claim_predicate_identity; blank/whitespace/surrounding-padded argument_ids → incomplete_claim_argument_identity; blank/whitespace/surrounding-padded claim_revision_id → incomplete_claim_revision_identity (never trim-launder into a certified catalog relation). Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified claim-relation replay pin; same honesty as settle/formal_check #92/#110). Lean formal_check source trailing newlines are out of scope for this tool.

Credits: 1. HTTP: POST /api/v2/context/claim-relations`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        predicate: {
          type: 'string',
          description:
            'Non-blank unpadded predicate. Blank/whitespace/surrounding-padded → incomplete_claim_predicate_identity (never trim-launder).',
        },
        argument_ids: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          description:
            'Non-blank unpadded argument ids. Blank/whitespace/surrounding-padded → incomplete_claim_argument_identity (never trim-launder).',
        },
        arguments_resolved: { type: 'boolean' },
        claim_revision_id: {
          type: ['string', 'null'],
          description:
            'Optional non-blank unpadded claim revision id. Blank/whitespace/surrounding-padded → incomplete_claim_revision_identity (never trim-launder).',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a claim-relation replay pin).',
        },
      },
      required: ['predicate', 'argument_ids', 'arguments_resolved'],
    },
  },
  {
    name: 'list_claim_relations',
    description: `List persisted claim relations for the authenticated tenant (C1). Blank/whitespace/surrounding-padded predicate → incomplete_claim_predicate_identity; blank/whitespace/surrounding-padded claim_revision_id → incomplete_claim_revision_identity (never trim-launder into a certified catalog filter).

Credits: 1. HTTP: GET /api/v2/context/claim-relations`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        predicate: {
          type: 'string',
          description:
            'Optional non-blank unpadded predicate filter. Blank/whitespace/surrounding-padded → incomplete_claim_predicate_identity (never trim-launder).',
        },
        claim_revision_id: {
          type: 'string',
          description:
            'Optional non-blank unpadded claim revision id filter. Blank/whitespace/surrounding-padded → incomplete_claim_revision_identity (never trim-launder).',
        },
      },
    },
  },
  {
    name: 'create_metric_definition',
    description: `Persist an immutable metric definition revision (C1c). Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified metric-definition create/replay pin; same honesty as settle/number_inventory #92/#112). Lean formal_check source trailing newlines are out of scope for this tool.

Credits: 1. HTTP: POST /api/v2/context/metric-definitions`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        definition: { type: 'object', description: 'MetricDefinition payload' },
        idempotency_key: { type: 'string' },
      },
      required: ['definition'],
    },
  },
  {
    name: 'list_metric_definitions',
    description: `List persisted metric definition revisions (C1c).

Credits: 1. HTTP: GET /api/v2/context/metric-definitions`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        metric: { type: 'string' },
      },
    },
  },
  {
    name: 'claim_structure_tier',
    description: `Compute the claim tier ceiling from assertion structure and definition resolution (C1b). Does not persist. Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified claim-structure-tier replay pin; same honesty as settle/number_inventory/resolve_seeds/create_claim_relation/expand_seeds/create_metric_definition #92/#112/#114/#115/#116/#117/#117). Lean formal_check source trailing newlines are out of scope for this tool.

Credits: 1. HTTP: POST /api/v2/context/claim-structure/tier`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        assertion: { type: 'object', description: 'TieredAssertion payload' },
        definition: {
          type: ['object', 'null'],
          description: 'Resolved MetricDefinition, if any',
        },
        ambiguity: {
          type: ['object', 'null'],
          description: 'Ambiguity with candidates when definition is unresolved',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When set: non-blank unpadded. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a certified claim-structure-tier replay).',
        },
      },
      required: ['assertion'],
    },
  },
  {
    name: 'claim_structure_resolve_definition',
    description: `Resolve an attributed metric definition or surface ambiguity (C1c). Does not persist. Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified claim-structure resolve-definition replay pin; same honesty as settle/create_claim_relation #92/#115). Lean formal_check source trailing newlines are out of scope for this tool.

Credits: 1. HTTP: POST /api/v2/context/claim-structure/resolve-definition`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        metric: { type: 'string' },
        knowledge_as_of: { type: 'string' },
        effective_at: { type: 'string' },
        catalog: {
          type: 'array',
          items: { type: 'object' },
          description: 'Candidate MetricDefinition revisions',
        },
        decision: {
          type: ['object', 'null'],
          description: 'Optional InterpretationDecision to disambiguate',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a claim-structure resolve-definition replay pin).',
        },
      },
      required: ['metric', 'knowledge_as_of', 'effective_at', 'catalog'],
    },
  },
  {
    name: 'formalize_claim_relation',
    description: `Dry-run formalize a claim relation without persisting (C1). Unrecognised predicates or unresolved args return formalized:false. Blank/whitespace/surrounding-padded predicate → incomplete_claim_predicate_identity; blank/whitespace/surrounding-padded argument_ids → incomplete_claim_argument_identity (never trim-launder into a certified formalize).

Credits: 1. HTTP: POST /api/v2/context/claim-relations/formalize`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        predicate: {
          type: 'string',
          description:
            'Non-blank unpadded predicate. Blank/whitespace/surrounding-padded → incomplete_claim_predicate_identity (never trim-launder).',
        },
        argument_ids: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          description:
            'Non-blank unpadded argument ids. Blank/whitespace/surrounding-padded → incomplete_claim_argument_identity (never trim-launder).',
        },
        arguments_resolved: { type: 'boolean' },
        idempotency_key: { type: 'string' },
      },
      required: ['predicate', 'argument_ids', 'arguments_resolved'],
    },
  },
  {
    name: 'create_research_run',
    description: `Create a durable research run checkpoint (C3). Scope comes from the API key. Omitting root_operation_id auto-opens a shared root budget. Blank/whitespace/surrounding-padded objective → padded_research_objective (never trim-launder into a certified run purpose). Blank/whitespace/surrounding-padded snapshot_id / workflow_version / deal_id / session_id / root_operation_id fail closed (incomplete_create_research_identity; evidenceId / ResearchScope id-pad honesty #281/#297 — never trim-launder). Blank/whitespace/padded open_requirement_ids fail closed (incomplete_loop_requirement_identity; backend #304 — pads never certify a loop stop). Blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified create/replay). Gated by CONTEXT_GRAPH_RESEARCH (default off) — flag-off refuses fail-closed; do not invent a run.

Credits: 1. HTTP: POST /api/v2/context/research-runs`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        objective: {
          type: 'string',
          description:
            'Non-blank unpadded research objective. Blank/whitespace/surrounding-padded → padded_research_objective (never trim-launder).',
        },
        snapshot_id: {
          type: 'string',
          description:
            'Non-blank unpadded snapshot id (evidenceId). Blank/whitespace/padded → incomplete_create_research_identity; never trim-launder.',
        },
        workflow_version: {
          type: 'string',
          description:
            'Non-blank unpadded workflow version (evidenceId). Blank/whitespace/padded → incomplete_create_research_identity; never trim-launder.',
        },
        deal_id: {
          type: 'string',
          description:
            'Optional ResearchScope deal id — non-blank unpadded when set (#297 id-pad).',
        },
        session_id: {
          type: 'string',
          description:
            'Optional ResearchScope session id — non-blank unpadded when set (#297 id-pad).',
        },
        budget: {
          type: 'object',
          properties: {
            max_credits: { type: 'number' },
            max_tokens: { type: 'number' },
            deadline_ms: { type: 'number' },
          },
          required: ['max_credits', 'max_tokens', 'deadline_ms'],
        },
        root_operation_id: { type: ['string', 'null'] },
        root_idempotency_key: {
          type: 'string',
          description: 'Idempotency key when auto-opening a root budget',
        },
        open_requirement_ids: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Non-blank unpadded requirement ids (backend #304). Blank/whitespace/padded → incomplete_loop_requirement_identity; never trim-launder into a certified loop stop.',
        },
        max_steps: { type: 'number' },
        idempotency_key: {
          type: 'string',
          description:
            'Optional non-blank unpadded create-once replay key. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
      },
      required: ['objective', 'snapshot_id', 'workflow_version', 'budget'],
    },
  },
  {
    name: 'get_research_run',
    description: `Load a research run by id (C3). Blank/whitespace/surrounding-padded run_id → incomplete_research_run_identity (never trim-launder into a certified run lookup). Surfaced notes with blank/padded note id or ResearchScope fields fail closed (incomplete_eligible_note_identity; backend #297 — equal pads never certify eligible memory). Surfaced progress with blank/padded openRequirementIds/failedRequirementIds fail closed (incomplete_loop_requirement_identity; backend #304 — pads never certify a loop stop). Gated by CONTEXT_GRAPH_RESEARCH (default off) — flag-off refuses fail-closed; do not invent a run.

Credits: 1. HTTP: GET /api/v2/context/research-runs/:runId`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        run_id: {
          type: 'string',
          description:
            'Non-blank unpadded research run id. Blank/whitespace/surrounding-padded → incomplete_research_run_identity (never trim-launder).',
        },
      },
      required: ['run_id'],
    },
  },
  {
    name: 'list_research_runs',
    description: `List durable research runs for the authenticated tenant only (C3). Tenant comes from the API key — never supply tenant/tenant_id/tenantId (blank or surrounding-padded overrides → incomplete_list_tenant_identity; pads must not trim-launder into a certified list). Never invents foreign-tenant rows; empty when none. Listed rows with blank/padded scope.tenantId fail closed. Surfaced notes with padded note/scope ids fail closed (incomplete_eligible_note_identity; #297). Gated by CONTEXT_GRAPH_RESEARCH (default off) — flag-off refuses fail-closed; do not invent a list.

Credits: 1. HTTP: GET /api/v2/context/research-runs`,
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'checkpoint_research_run',
    description: `Compare-and-swap a research-run checkpoint (C3). Blank/whitespace/surrounding-padded run_id → incomplete_research_run_identity (never trim-launder into a certified checkpoint target). Stale revisions conflict. When run.wait is set, subjectId and subjectRevisionId must be non-blank/unpadded (whitespace/pad → incomplete_wake_subject_identity) and scope.tenantId must be non-blank/unpadded (whitespace/pad → incomplete_wake_tenant_identity; equal blanks/pads never wake). When run.notes is non-empty, each note id and ResearchScope (tenantId/userId/dealId/sessionId) on the note and run.scope must be non-blank/unpadded (whitespace/pad → incomplete_eligible_note_identity; backend #297 — equal pads never certify eligible memory). When run.progress is set, openRequirementIds/failedRequirementIds must be non-blank/unpadded (whitespace/pad → incomplete_loop_requirement_identity; backend #304 — pads never certify a loop stop). Blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified checkpoint/replay). Gated by CONTEXT_GRAPH_RESEARCH (default off) — flag-off refuses fail-closed; do not invent a checkpoint.

Credits: 1. HTTP: POST /api/v2/context/research-runs/:runId/checkpoints`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        run_id: {
          type: 'string',
          description:
            'Non-blank unpadded research run id. Blank/whitespace/surrounding-padded → incomplete_research_run_identity (never trim-launder).',
        },
        expected_revision: { type: 'number' },
        run: {
          type: 'object',
          description:
            'Full ResearchRun payload. Optional wait requires non-blank unpadded subjectId + subjectRevisionId (blank/whitespace/padded → incomplete_wake_subject_identity) and non-blank unpadded scope.tenantId (blank/whitespace/padded → incomplete_wake_tenant_identity). Non-empty notes require non-blank unpadded note id + ResearchScope fields on note and run.scope (blank/whitespace/padded → incomplete_eligible_note_identity; #297). Optional progress requires non-blank unpadded openRequirementIds/failedRequirementIds (blank/whitespace/padded → incomplete_loop_requirement_identity; #304).',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional non-blank unpadded checkpoint-once replay key. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
      },
      required: ['run_id', 'expected_revision', 'run'],
    },
  },
  {
    name: 'resolve_seeds',
    description: `Resolve entry-point seeds from ClaimScope vocabulary (C2). No embedding fallback. Omit index to use the SQL metric-definition catalog. Blank/whitespace/surrounding-padded text fails closed as padded_resolve_text (#311/#314 surface — never trim-launder into certified seeds). Blank/whitespace or surrounding-padded ClaimScope filters fail closed as padded_resolve_filter (backend #311) — equal pads never pin a scope_tuple and must not fall through to bare_term; never trim-launder filters. Blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified resolve-seeds replay; same honesty as settle/compare_assertions #92/#105).

Credits: 1. HTTP: POST /api/v2/context/resolve-seeds`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        text: {
          type: 'string',
          description:
            'Natural-language resolve text. Non-blank unpadded; blank/whitespace/surrounding-padded → padded_resolve_text (never trim-launder).',
        },
        filters: {
          type: 'object',
          description:
            'Optional ClaimScope filters (metric, period, entityId, …). Blank/whitespace or surrounding-padded values → padded_resolve_filter (never stripped into a certified pin).',
        },
        index: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              scope: { type: 'object' },
              terms: { type: 'array', items: { type: 'string' } },
            },
            required: ['id', 'scope', 'terms'],
          },
          description: 'Inline vocabulary. Omit to load from the SQL catalog.',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a resolve-seeds replay pin).',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'expand_seeds',
    description: `Bounded authorized seed expansion (C2). Unauthorized intermediates cannot be traversed; hops are capped at 2. Blank/whitespace/surrounding-padded seeds, edge from/to, or allowed ids fail closed (incomplete_expand_seed_identity — equal pads never trim-launder into a certified authorized expansion; same honesty as resolve_seeds #311 / W3 #264/#279). Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified expand-seeds replay pin; same honesty as settle/resolve_seeds #92/#114).

Credits: 1. HTTP: POST /api/v2/context/expand-seeds`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        seeds: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          description:
            'Seed node ids. Blank/whitespace/surrounding-padded → incomplete_expand_seed_identity (never trim-launder).',
        },
        edges: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              from: { type: 'string' },
              to: { type: 'string' },
            },
            required: ['from', 'to'],
          },
          description:
            'Authorized edges. Blank/whitespace/surrounding-padded from/to → incomplete_expand_seed_identity (never trim-launder).',
        },
        allowed: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Allowed node ids. Blank/whitespace/surrounding-padded → incomplete_expand_seed_identity (never trim-launder).',
        },
        hops: { type: 'number', description: 'Requested hops; kernel caps at 2' },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into an expand-seeds replay pin).',
        },
      },
      required: ['seeds', 'edges', 'allowed'],
    },
  },
  {
    name: 'learning_judge',
    description: `E2 judge control: hard failures reject; uncertain may request evidence once.

Credits: 1. HTTP: POST /api/v2/context/learning/judge`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        hard_failures: { type: 'array', items: { type: 'string' } },
        verdict: { type: 'string', enum: ['pass', 'fail', 'uncertain', 'error'] },
        attempts: { type: 'number' },
        idempotency_key: { type: 'string' },
      },
      required: ['verdict', 'attempts'],
    },
  },
  {
    name: 'learning_apply',
    description: `Apply a learning proposal only when an explicit policy gate allows it (E2).

Credits: 1. HTTP: POST /api/v2/context/learning/apply`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        proposal: { type: 'object' },
        gate: {
          type: ['object', 'null'],
          properties: {
            gateId: { type: 'string' },
            allowed: { type: 'boolean' },
            reason: { type: 'string' },
          },
        },
        idempotency_key: { type: 'string' },
      },
      required: ['proposal'],
    },
  },
  {
    name: 'learning_placeholder',
    description: `Return a non-authoritative placeholder calibration checkpoint (E2).

Credits: 1. HTTP: GET /api/v2/context/learning/placeholder`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        criterion: { type: 'string' },
      },
    },
  },
  {
    name: 'format_certify',
    description: `Certify planted spreadsheet/office/text/image/container/media inventory coverage (F1–F4). Fails closed. Media requires decode_finished.

Credits: 1. HTTP: POST /api/v2/context/format/certify`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        kind: {
          type: 'string',
          enum: ['spreadsheet', 'office', 'text', 'image', 'container', 'media'],
        },
        expected: { type: 'array' },
        found: { type: 'array' },
        decode_finished: { type: 'boolean' },
        alignments: { type: 'array' },
        require_precise_timing: { type: 'boolean' },
        idempotency_key: { type: 'string' },
      },
      required: ['kind', 'expected', 'found'],
    },
  },
  {
    name: 'reserve_research_budget',
    description: `Reserve credits under a research run's root operation (I4/C3). Blank/whitespace/surrounding-padded run_id → incomplete_research_run_identity (never trim-launder into a certified reserve). Blank/whitespace/surrounding-padded idempotency_key → incomplete_operation_idempotency_identity; blank/whitespace/surrounding-padded kind → incomplete_operation_kind_identity (same honesty as open_operation_root #83 — never trim-launder into a certified reserve/replay). Missing root refuses. Gated by CONTEXT_GRAPH_RESEARCH (default off) — flag-off refuses fail-closed.

Credits: 1. HTTP: POST /api/v2/context/research-runs/:runId/reserve`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        run_id: {
          type: 'string',
          description:
            'Non-blank unpadded research run id. Blank/whitespace/surrounding-padded → incomplete_research_run_identity (never trim-launder).',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Non-blank unpadded idempotency key (replay identity). Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
        kind: {
          type: 'string',
          description:
            'Non-blank unpadded operation kind. Blank/whitespace/surrounding-padded → incomplete_operation_kind_identity (never trim-launder).',
        },
        credits: { type: 'number' },
        tokens: { type: 'number' },
      },
      required: ['run_id', 'idempotency_key', 'kind', 'credits'],
    },
  },
  {
    name: 'open_operation_root',
    description: `Open the run-level root EvidenceOperation whose budget every child shares (I4). Same idempotency key replays the existing root. Blank/whitespace/surrounding-padded idempotency_key → incomplete_operation_idempotency_identity; blank/whitespace/surrounding-padded kind → incomplete_operation_kind_identity (C3/I4 #264/#279 — never trim-launder into a certified root open/replay).

Credits: 1. HTTP: POST /api/v2/context/operations/open-root`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        idempotency_key: {
          type: 'string',
          description:
            'Non-blank unpadded idempotency key (replay identity). Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
        kind: {
          type: 'string',
          description:
            'Non-blank unpadded operation kind. Blank/whitespace/surrounding-padded → incomplete_operation_kind_identity (never trim-launder).',
        },
        max_credits: { type: 'number' },
        max_tokens: { type: 'number' },
        deadline_ms: { type: 'number' },
      },
      required: [
        'idempotency_key',
        'kind',
        'max_credits',
        'max_tokens',
        'deadline_ms',
      ],
    },
  },
  {
    name: 'reserve_operation',
    description: `Reserve credits for one logical EvidenceOperation call (I4). Optional root_operation_id holds against a shared root budget without requiring a research run. Blank/whitespace/surrounding-padded idempotency_key → incomplete_operation_idempotency_identity; blank/whitespace/surrounding-padded kind → incomplete_operation_kind_identity (C3/I4 sibling of open_operation_root #83 — never trim-launder into a certified reserve/replay). Blank/whitespace/surrounding-padded root_operation_id → incomplete_operation_identity (never trim-launder into a certified shared root).

Credits: 1. HTTP: POST /api/v2/context/operations/reserve`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        idempotency_key: {
          type: 'string',
          description:
            'Non-blank unpadded idempotency key (replay identity). Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
        kind: {
          type: 'string',
          description:
            'Non-blank unpadded operation kind. Blank/whitespace/surrounding-padded → incomplete_operation_kind_identity (never trim-launder).',
        },
        credits: { type: 'number' },
        tokens: { type: 'number' },
        root_operation_id: {
          type: 'string',
          description:
            'Optional non-blank unpadded root EvidenceOperation id. Blank/whitespace/surrounding-padded → incomplete_operation_identity (never trim-launder).',
        },
      },
      required: ['idempotency_key', 'kind', 'credits'],
    },
  },
  {
    name: 'get_operation',
    description: `Read one EvidenceOperation the caller owns (I4), including settlement fields. Blank/whitespace/surrounding-padded operation_id → incomplete_operation_identity (never trim-launder into a certified operation lookup).

Credits: 1. HTTP: GET /api/v2/context/operations/:operationId`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        operation_id: {
          type: 'string',
          description:
            'Non-blank unpadded EvidenceOperation id. Blank/whitespace/surrounding-padded → incomplete_operation_identity (never trim-launder).',
        },
      },
      required: ['operation_id'],
    },
  },
  {
    name: 'get_operation_availability',
    description: `Read root budget availability as the ledger sees it (I4). Clients must not re-derive this weakly. Blank/whitespace/surrounding-padded operation_id → incomplete_operation_identity (never trim-launder).

Credits: 1. HTTP: GET /api/v2/context/operations/:operationId/availability`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        operation_id: {
          type: 'string',
          description:
            'Non-blank unpadded EvidenceOperation id. Blank/whitespace/surrounding-padded → incomplete_operation_identity (never trim-launder).',
        },
      },
      required: ['operation_id'],
    },
  },
  {
    name: 'settle_operation',
    description: `Settle a reserved EvidenceOperation once (I4). Pass settled_credits null to mark reconciliation_required without inventing an amount. Blank/whitespace/surrounding-padded operation_id → incomplete_operation_identity; blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified settle/replay).

Credits: 1. HTTP: POST /api/v2/context/operations/:operationId/settle`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        operation_id: {
          type: 'string',
          description:
            'Non-blank unpadded EvidenceOperation id. Blank/whitespace/surrounding-padded → incomplete_operation_identity (never trim-launder).',
        },
        settled_credits: {
          type: ['number', 'null'],
          description: 'Credits to settle, or null for reconciliation_required',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional non-blank unpadded settle replay key. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
      },
      required: ['operation_id', 'settled_credits'],
    },
  },
  {
    name: 'release_operation',
    description: `Release an undispatched reservation and return credits to the account (I4). Dispatched operations cannot be released. Blank/whitespace/surrounding-padded operation_id → incomplete_operation_identity (never trim-launder).

Credits: 1. HTTP: POST /api/v2/context/operations/:operationId/release`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        operation_id: {
          type: 'string',
          description:
            'Non-blank unpadded EvidenceOperation id. Blank/whitespace/surrounding-padded → incomplete_operation_identity (never trim-launder).',
        },
      },
      required: ['operation_id'],
    },
  },
  {
    name: 'record_operation_attempt',
    description: `Persist an EvidenceAttempt BEFORE dispatch so a lost outcome stays attributable (I4). Blank/whitespace/surrounding-padded operation_id → incomplete_operation_identity; blank/whitespace/surrounding-padded provider → incomplete_attempt_provider_identity; blank/padded string model → incomplete_attempt_model_identity; blank/padded string provider_idempotency_key → incomplete_attempt_provider_idempotency_identity; blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder attribution, provider replay pins, or attempt-record replay pins).

Credits: 1. HTTP: POST /api/v2/context/operations/:operationId/attempts`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        operation_id: {
          type: 'string',
          description:
            'Non-blank unpadded EvidenceOperation id. Blank/whitespace/surrounding-padded → incomplete_operation_identity (never trim-launder).',
        },
        provider: {
          type: 'string',
          description:
            'Non-blank unpadded provider. Blank/whitespace/surrounding-padded → incomplete_attempt_provider_identity (never trim-launder).',
        },
        model: {
          type: ['string', 'null'],
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_attempt_model_identity. null allowed.',
        },
        provider_idempotency_key: {
          type: ['string', 'null'],
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_attempt_provider_idempotency_identity. null allowed.',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into an attempt-record replay pin; same honesty as settle/link #92/#94).',
        },
      },
      required: ['operation_id', 'provider'],
    },
  },
  {
    name: 'resolve_operation_attempt',
    description: `Resolve one attempt outcome (I4). Missing price stays unknown, never zero. Blank/whitespace/surrounding-padded attempt_id → incomplete_attempt_identity; blank/padded string failure_class → incomplete_attempt_failure_class_identity; blank/padded price.amount/currency/priceRevision → incomplete_attempt_price_identity; blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified attempt resolve, outcome class, settlement pin, or resolve replay pin).

Credits: 1. HTTP: POST /api/v2/context/attempts/:attemptId/resolve`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        attempt_id: {
          type: 'string',
          description:
            'Non-blank unpadded EvidenceAttempt id. Blank/whitespace/surrounding-padded → incomplete_attempt_identity (never trim-launder).',
        },
        state: {
          type: 'string',
          enum: ['succeeded', 'failed', 'outcome_unknown'],
        },
        failure_class: {
          type: ['string', 'null'],
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_attempt_failure_class_identity. null allowed.',
        },
        measurements: { type: 'object' },
        price: {
          type: ['object', 'null'],
          description:
            'Optional. When object: non-blank unpadded amount/currency/priceRevision; blank/padded → incomplete_attempt_price_identity. null omits price (unknown; never invent zero).',
          properties: {
            amount: {
              type: 'string',
              description:
                'Non-blank unpadded. Blank/whitespace/surrounding-padded → incomplete_attempt_price_identity.',
            },
            currency: {
              type: 'string',
              description:
                'Non-blank unpadded. Blank/whitespace/surrounding-padded → incomplete_attempt_price_identity.',
            },
            priceRevision: {
              type: 'string',
              description:
                'Non-blank unpadded. Blank/whitespace/surrounding-padded → incomplete_attempt_price_identity.',
            },
          },
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into an attempt-resolve replay pin; same honesty as settle/link #92/#94).',
        },
      },
      required: ['attempt_id', 'state'],
    },
  },
  {
    name: 'link_operation_consumer',
    description: `Link a consumer to an operation without re-charging the provider (I4). Blank/whitespace/surrounding-padded operation_id → incomplete_operation_identity; blank/whitespace/surrounding-padded consumer_kind / consumer_id → incomplete_consumer_identity; blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified consumer link/replay).

Credits: 1. HTTP: POST /api/v2/context/operations/:operationId/consumers`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        operation_id: {
          type: 'string',
          description:
            'Non-blank unpadded EvidenceOperation id. Blank/whitespace/surrounding-padded → incomplete_operation_identity (never trim-launder).',
        },
        consumer_kind: {
          type: 'string',
          description:
            'Non-blank unpadded consumer kind. Blank/whitespace/surrounding-padded → incomplete_consumer_identity (never trim-launder).',
        },
        consumer_id: {
          type: 'string',
          description:
            'Non-blank unpadded consumer id. Blank/whitespace/surrounding-padded → incomplete_consumer_identity (never trim-launder).',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional non-blank unpadded consumer-link replay key. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
      },
      required: ['operation_id', 'consumer_kind', 'consumer_id'],
    },
  },
  {
    name: 'get_consumer_usage',
    description: `Customer-credit usage for everything one consumer consumed (I4). Blank/whitespace/surrounding-padded consumer_kind / consumer_id → incomplete_consumer_identity (never trim-launder into a certified usage hit).

Credits: 1. HTTP: GET /api/v2/context/usage/consumer`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        consumer_kind: {
          type: 'string',
          description:
            'Non-blank unpadded consumer kind. Blank/whitespace/surrounding-padded → incomplete_consumer_identity (never trim-launder).',
        },
        consumer_id: {
          type: 'string',
          description:
            'Non-blank unpadded consumer id. Blank/whitespace/surrounding-padded → incomplete_consumer_identity (never trim-launder).',
        },
      },
      required: ['consumer_kind', 'consumer_id'],
    },
  },
  {
    name: 'get_provider_cost',
    description: `Provider spend for operations, measured on attempts — never derived from customer credits (I4). Blank/whitespace/surrounding-padded operation_ids → incomplete_operation_identity; blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified provider-cost aggregate or replay pin).

Credits: 1. HTTP: POST /api/v2/context/usage/provider-cost`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        operation_ids: {
          type: 'array',
          items: {
            type: 'string',
            description:
              'Non-blank unpadded EvidenceOperation id. Blank/whitespace/surrounding-padded → incomplete_operation_identity.',
          },
          minItems: 1,
          description:
            'Non-blank unpadded operation ids. Blank/whitespace/surrounding-padded entries → incomplete_operation_identity (never trim-launder).',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a provider-cost replay pin).',
        },
      },
      required: ['operation_ids'],
    },
  },
  {
    name: 'formal_resolution_state',
    description: `Classify negative formal/search states without collapsing them (P4). Blank/padded string idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified formal-resolution-state replay pin; same honesty as settle/formal_eligibility #92/#107). Lean formal_check source trailing newlines are out of scope for this tool.

Credits: 1. HTTP: POST /api/v2/context/formal/resolution-state`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        missing_operands: { type: 'boolean' },
        undefined_definition: { type: 'boolean' },
        proof_search_failed: { type: 'boolean' },
        proof_timed_out: { type: 'boolean' },
        counterexample_found: { type: 'boolean' },
        checked_negation: { type: 'boolean' },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When string: non-blank unpadded; blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder into a formal-resolution-state replay pin).',
        },
      },
    },
  },
  {
    name: 'formal_revenue_bridge',
    description: `Discharge a revenue-bridge obligation over exact consistent scopes (P4).

Credits: 1. HTTP: POST /api/v2/context/formal/revenue-bridge`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        totalPoints: { type: 'string' },
        currency: { type: 'string' },
        period: { type: 'string' },
        entityId: { type: 'string' },
        scale: { type: 'string' },
        components: { type: 'array' },
        idempotency_key: { type: 'string' },
      },
      required: ['totalPoints', 'currency', 'period', 'entityId', 'scale', 'components'],
    },
  },
  {
    name: 'eval_catalog',
    description: `List the authorized evaluation suite catalog. Private gold remains denied to non-evaluator callers (private_gold_denied: true).

Credits: 1. HTTP: GET /api/v2/context/eval/catalog`,
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'certify_private_upload',
    description: `I1: Certify private evidence upload configuration for cutover/eval. Missing EVIDENCE_STORAGE_ROOT or EVIDENCE_BUCKET_NAME returns ok:false with not_run — never a pass.

Credits: 1. HTTP: GET /api/v2/context/private-upload/certify`,
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'certify_retrieve_flag',
    description: `C2: Report CONTEXT_GRAPH_RETRIEVE posture for cutover/eval. Default remains off; enabled:false is ok (default_off: true), not a misconfiguration.

Credits: 1. HTTP: GET /api/v2/context/retrieve/flag`,
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'proofs_applies',
    description: `Probe whether a proof receipt still binds under the current premise hash and approved toolchains (P3). Does not invent proved status.

Credits: 1. HTTP: GET /api/v2/context/proofs/applies`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        status: { type: 'string' },
        binding_hash: { type: 'string' },
        toolchain_version: { type: 'string' },
        current_binding_hash: { type: 'string' },
        approved_toolchains: { type: 'array', items: { type: 'string' } },
        checker_digest: { type: 'string' },
      },
      required: [
        'status',
        'binding_hash',
        'toolchain_version',
        'current_binding_hash',
      ],
    },
  },
  {
    name: 'publish_context_workflow',
    description: `Publish an immutable saved-context workflow revision. Returns the stored revision identity. Scope comes from the API key. Blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (W3 settle/link #92/#94 honesty — never trim-launder into a certified publish-once pin).

Credits: 1. HTTP: POST /api/v2/context/workflows`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        workflow: {
          type: 'object',
          description: 'SavedWorkflow payload (id, revision, kind, schemas, trigger, budget, reviewDestination).',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When set: non-blank unpadded publish-once key. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
      },
      required: ['workflow'],
    },
  },
  {
    name: 'get_context_workflow',
    description: `Read one immutable saved-context workflow revision. Blank/whitespace/surrounding-padded revision_id → incomplete_workflow_revision_identity (W3 #264/#279 pad honesty — never trim-launder into a certified workflow revision).

Credits: 1. HTTP: GET /api/v2/context/workflows/:revisionId`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        revision_id: {
          type: 'string',
          description:
            'Non-blank unpadded workflow revision ID. Blank/whitespace/surrounding-padded → incomplete_workflow_revision_identity (never trim-launder).',
        },
      },
      required: ['revision_id'],
    },
  },
  {
    name: 'run_saved_workflow',
    description: `Run a saved workflow in preview or propose mode. Preview keeps reviewItem and proposalId null and must not deliver notifications. Propose creates one typed review item. Idempotent on tenant/revision/mode/event_id/input. Blank/whitespace/surrounding-padded revision_id → incomplete_workflow_revision_identity; blank/whitespace/surrounding-padded event_id → incomplete_workflow_event_identity; blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (W3 #264/#279 / settle/link #92/#94 pad honesty — never trim-launder into a certified workflow run).

Credits: 2. HTTP: POST /api/v2/context/workflows/:revisionId/runs`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        revision_id: {
          type: 'string',
          description:
            'Non-blank unpadded workflow revision ID. Blank/whitespace/surrounding-padded → incomplete_workflow_revision_identity (never trim-launder).',
        },
        mode: { type: 'string', enum: ['preview', 'propose'] },
        event_id: {
          type: 'string',
          description:
            'Non-blank unpadded workflow event ID. Blank/whitespace/surrounding-padded → incomplete_workflow_event_identity (never trim-launder).',
        },
        input: { type: 'object', description: 'Validated workflow input object.' },
        idempotency_key: {
          type: 'string',
          description:
            'Optional. When set: non-blank unpadded run-once key. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
      },
      required: ['revision_id', 'mode', 'event_id', 'input'],
    },
  },
  {
    name: 'get_workflow_run',
    description: `Fetch an authorized workflow run artifact by run ID. Blank/whitespace/surrounding-padded run_id → incomplete_workflow_run_identity (W3 #264/#279 pad honesty — never trim-launder into a certified workflow run).

Credits: 1. HTTP: GET /api/v2/context/runs/:runId`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        run_id: {
          type: 'string',
          description:
            'Non-blank unpadded workflow run ID. Blank/whitespace/surrounding-padded → incomplete_workflow_run_identity (never trim-launder).',
        },
      },
      required: ['run_id'],
    },
  },
  {
    name: 'get_evaluation',
    description: `Describe an authorized evaluation run. Private gold stays denied. Blank/whitespace/surrounding-padded run_id → incomplete_evaluation_run_identity (W3 #264/#279 pad honesty — never trim-launder into a certified evaluation run).

Credits: 1. HTTP: GET /api/v2/context/evaluations/:runId`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        run_id: {
          type: 'string',
          description:
            'Non-blank unpadded evaluation run ID. Blank/whitespace/surrounding-padded → incomplete_evaluation_run_identity (never trim-launder).',
        },
      },
      required: ['run_id'],
    },
  },
  {
    name: 'compare_evaluations',
    description: `Compare two frozen evaluation runs via the E1 comparator (does not recompute grades). Blank/whitespace/surrounding-padded baseline_run_id / candidate_run_id → incomplete_evaluation_run_identity (W3 #264/#279 — never trim-launder into a certified compare). Blank/whitespace/surrounding-padded optional idempotency_key → incomplete_operation_idempotency_identity (never trim-launder into a certified compare replay).

Credits: 1. HTTP: POST /api/v2/context/evaluations/compare`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        baseline_run_id: {
          type: 'string',
          description:
            'Non-blank unpadded baseline evaluation run ID. Blank/whitespace/surrounding-padded → incomplete_evaluation_run_identity (never trim-launder).',
        },
        candidate_run_id: {
          type: 'string',
          description:
            'Non-blank unpadded candidate evaluation run ID. Blank/whitespace/surrounding-padded → incomplete_evaluation_run_identity (never trim-launder).',
        },
        idempotency_key: {
          type: 'string',
          description:
            'Optional non-blank unpadded replay key. Blank/whitespace/surrounding-padded → incomplete_operation_idempotency_identity (never trim-launder).',
        },
      },
      required: ['baseline_run_id', 'candidate_run_id'],
    },
  },
  {
    name: 'get_evaluation_case',
    description: `Open one evaluation case artifact from a stored run without synthesizing a winner. Blank/whitespace/surrounding-padded run_id → incomplete_evaluation_run_identity; blank/whitespace/surrounding-padded case_id → incomplete_evaluation_case_identity (W3 #264/#279 — never trim-launder into a certified case).

Credits: 1. HTTP: GET /api/v2/context/evaluations/:runId/cases/:caseId`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        run_id: {
          type: 'string',
          description:
            'Non-blank unpadded evaluation run ID. Blank/whitespace/surrounding-padded → incomplete_evaluation_run_identity (never trim-launder).',
        },
        case_id: {
          type: 'string',
          description:
            'Non-blank unpadded evaluation case ID. Blank/whitespace/surrounding-padded → incomplete_evaluation_case_identity (never trim-launder).',
        },
      },
      required: ['run_id', 'case_id'],
    },
  },
];

/** All tools advertised over ListTools (v1 + context v2). */
export const ALL_TOOLS: ToolDefinition[] = [
  WEBCITE_GUIDE_TOOL,
  ...TOOLS,
  ...PUBLIC_EXTRA_TOOLS,
  ...CONTEXT_TOOLS,
].map((tool) => withAnnotations(OUTPUT_SCHEMAS[tool.name] ? { ...tool, outputSchema: OUTPUT_SCHEMAS[tool.name] } : tool));

/** HTTP route each context tool maps to — used by tests and docs. */
export const CONTEXT_ENDPOINT_TOOLS: Record<string, string> = {
  'POST /api/v2/folders/:id/generations/:generationId/repair': 'repair_folder_generation',
  'GET /api/v2/answers/:revisionId': 'get_answer',
  'GET /api/v2/evidence-packets/:id': 'get_evidence_packet',
  'POST /api/v2/context/query': 'query_context',
  'POST /api/v2/context/compare-assertions': 'compare_assertions',
  'POST /api/v2/context/fragments/resolve-uses': 'resolve_fragment_uses',
  'POST /api/v2/context/change-impact': 'get_change_impact',
  'POST /api/v2/context/evidence-packets': 'create_evidence_packet',
  'POST /api/v2/context/assess-support': 'assess_support',
  'POST /api/v2/context/assess-meaning': 'assess_meaning',
  'POST /api/v2/context/numbers/inventory': 'number_inventory',
  'POST /api/v2/context/contradictions': 'find_contradictions',
  'POST /api/v2/context/formal/eligibility': 'formal_eligibility',
  'POST /api/v2/context/formal/check': 'formal_check',
  'POST /api/v2/context/claim-relations': 'create_claim_relation',
  'GET /api/v2/context/claim-relations': 'list_claim_relations',
  'POST /api/v2/context/claim-relations/formalize': 'formalize_claim_relation',
  'POST /api/v2/context/metric-definitions': 'create_metric_definition',
  'GET /api/v2/context/metric-definitions': 'list_metric_definitions',
  'POST /api/v2/context/claim-structure/tier': 'claim_structure_tier',
  'POST /api/v2/context/claim-structure/resolve-definition':
    'claim_structure_resolve_definition',
  'POST /api/v2/context/research-runs': 'create_research_run',
  'GET /api/v2/context/research-runs': 'list_research_runs',
  'GET /api/v2/context/research-runs/:runId': 'get_research_run',
  'POST /api/v2/context/research-runs/:runId/checkpoints': 'checkpoint_research_run',
  'POST /api/v2/context/resolve-seeds': 'resolve_seeds',
  'POST /api/v2/context/expand-seeds': 'expand_seeds',
  'POST /api/v2/context/learning/judge': 'learning_judge',
  'POST /api/v2/context/learning/apply': 'learning_apply',
  'GET /api/v2/context/learning/placeholder': 'learning_placeholder',
  'POST /api/v2/context/format/certify': 'format_certify',
  'POST /api/v2/context/research-runs/:runId/reserve': 'reserve_research_budget',
  'POST /api/v2/context/operations/open-root': 'open_operation_root',
  'POST /api/v2/context/operations/reserve': 'reserve_operation',
  'GET /api/v2/context/operations/:operationId': 'get_operation',
  'GET /api/v2/context/operations/:operationId/availability':
    'get_operation_availability',
  'POST /api/v2/context/operations/:operationId/settle': 'settle_operation',
  'POST /api/v2/context/operations/:operationId/release': 'release_operation',
  'POST /api/v2/context/operations/:operationId/attempts': 'record_operation_attempt',
  'POST /api/v2/context/attempts/:attemptId/resolve': 'resolve_operation_attempt',
  'POST /api/v2/context/operations/:operationId/consumers': 'link_operation_consumer',
  'GET /api/v2/context/usage/consumer': 'get_consumer_usage',
  'POST /api/v2/context/usage/provider-cost': 'get_provider_cost',
  'POST /api/v2/context/formal/resolution-state': 'formal_resolution_state',
  'POST /api/v2/context/formal/revenue-bridge': 'formal_revenue_bridge',
  'GET /api/v2/context/eval/catalog': 'eval_catalog',
  'GET /api/v2/context/private-upload/certify': 'certify_private_upload',
  'GET /api/v2/context/retrieve/flag': 'certify_retrieve_flag',
  'GET /api/v2/context/proofs/applies': 'proofs_applies',
  'POST /api/v2/context/workflows': 'publish_context_workflow',
  'GET /api/v2/context/workflows/:revisionId': 'get_context_workflow',
  'POST /api/v2/context/workflows/:revisionId/runs': 'run_saved_workflow',
  'GET /api/v2/context/runs/:runId': 'get_workflow_run',
  'GET /api/v2/context/evaluations/:runId': 'get_evaluation',
  'POST /api/v2/context/evaluations/compare': 'compare_evaluations',
  'GET /api/v2/context/evaluations/:runId/cases/:caseId': 'get_evaluation_case',
};
