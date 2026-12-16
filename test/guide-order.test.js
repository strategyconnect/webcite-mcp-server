const test = require('node:test');
const assert = require('node:assert/strict');
const { renderWebciteGuide, resolveGuideWorkflow, WEBCITE_GUIDE_TOOL } = require('../dist/guide.js');

const NAMED = ['quick_verify', 'document_quote', 'document_review', 'source_trace', 'numeric'];
const words = (text) => text.split(/\s+/).filter(Boolean).length;
const BILLING_INTERNALS = [
  /Paid-plan renewal uses valid billing-period start and end dates/,
  /billed \$0\.04 for each settled credit/,
  /Dodo subscription price snapshots/,
  /per-minute request limit of the validated key/,
  /Internal agent checkpoints bind the owner and thread together/,
  /Account usage lists and totals no longer repeat the sub-prompt rows/,
  /token-usage projections serialize for the same authenticated owner/,
];

test('named workflows start with their steps and keep billing internals behind a pointer', () => {
  for (const workflow of NAMED) {
    const guide = renderWebciteGuide({ workflow });
    const lines = guide.split('\n');
    const heading = lines.indexOf(`## Workflow: ${workflow}`);
    const firstStep = lines.findIndex((line) => /^1\. /.test(line));
    assert.ok(heading > 0 && firstStep === heading + 1, `${workflow}: step 1 follows its heading`);
    assert.ok(words(lines.slice(0, firstStep).join(' ')) <= 150, `${workflow}: steps begin within 150 words`);
    assert.match(guide, /Free plan: \*\*100 credits\/month\*\*/);
    assert.ok(guide.indexOf('## Reference for this workflow') > firstStep, `${workflow}: reference follows steps`);
    assert.match(guide, /`\{ "workflow": "billing" \}`/);
    for (const internal of BILLING_INTERNALS) assert.doesNotMatch(guide, internal, `${workflow}: ${internal}`);
  }
});

test('billing workflow keeps every moved account and accounting sentence reachable', () => {
  const billing = renderWebciteGuide({ workflow: 'billing' });
  for (const internal of BILLING_INTERNALS) assert.match(billing, internal);
  assert.match(billing, /Email OTP login and resend-code requests return HTTP 503/);
  assert.match(billing, /Free credits renew every 30 days while credits remain\./);
  assert.match(billing, /A free account that uses all its credits is not renewed and must upgrade to a paid plan to continue\./);
  assert.doesNotMatch(billing, /free-plan renewal restores the full monthly allocation/);
  assert.match(billing, /A provider attempt is admitted only while its owned operation is reserved/);
  assert.match(billing, /WEBCITE_API_URL=https:\/\/api\.webcite\.co\/durable/);
  assert.match(billing, /Accounting preserves known saved conversion values/);
  assert.equal(resolveGuideWorkflow('billing'), 'billing');
  assert.ok(WEBCITE_GUIDE_TOOL.inputSchema.properties.workflow.enum.includes('billing'));
  assert.match(renderWebciteGuide({}), /`billing`/);
});

test('document review keeps its credit cost line directly after the numbered steps', () => {
  const guide = renderWebciteGuide({ workflow: 'document_review' });
  const credits = guide.indexOf('Credits: optional extraction costs 1; document review charges per claim.');
  assert.ok(credits > guide.indexOf('6. To apply the current evidence policy'));
  assert.ok(credits < guide.indexOf('### Extraction and evidence notes'));
  assert.match(guide, /never zero\. credit_usage describes this HTTP request; review_usage describes accumulated operation-ledger charges, not polling costs\. Balance and saved-review readback cost 0\./);
});

test('engine18 guidance preserves retained17 and scopes forward execution', () => {
  const guide = renderWebciteGuide({ workflow: 'numeric' });
  const note = guide.split('\n').find(line => line.includes('implementing selected-source-automatic/18'));
  assert.ok(note);
  assert.match(note, /read-only requests may reuse an intact engine17 result without rewriting its payload or usage/);
  assert.match(note, /exact engine17 manifest pin remains authoritative even when engine18 exists/);
  assert.match(note, /hosts should read retained results first and execute only missing or specifically affected work/);
  assert.match(note, /does not assert a production rollout/);
});

test('engine19 guidance preserves source uncertainty and historical results', () => {
  const guide = renderWebciteGuide({ workflow: 'numeric' });
  const note = guide.split('\n').find(line => line.includes('implementing selected-source-automatic/19'));
  assert.ok(note);
  assert.match(note, /including when a model proposes a label/);
  assert.match(note, /Unsupported readings remain retained observations or unavailable values/);
  assert.match(note, /New execution uses engine19/);
  assert.match(note, /reuse intact engine18 and engine17 results without rewriting payloads or usage/);
  assert.match(note, /exact historical manifest pins remain authoritative/);
  assert.match(note, /prefer engine19, then engine18, then engine17/);
  assert.match(note, /changed candidate input requires its own cache identity/);
  assert.match(note, /Clients must admit engine19 before deployment/);
  assert.match(note, /development rollout only/);
});


test('folder guide separates hinted core and ordinary budgets without promising complete coverage', () => {
  const guide = renderWebciteGuide({ workflow: 'folders' });
  assert.match(guide, /hinted units and their mandatory core context retain their separate 32,000-character allowance/);
  assert.match(guide, /Ordinary retrieval has an incremental 32,000 × N character allowance after the retained mandatory core/);
  assert.match(guide, /at most 32,000 \+ 32,000 × N retained-text characters in total/);
  assert.match(guide, /Without evidence references, retained text is bounded by 32,000 × N characters/);
  assert.match(guide, /Ordinary retrieval admits up to 16 × N anchors/);
  assert.match(guide, /at most 16 validated navigation queries are accepted/);
  assert.match(guide, /mandatory hint stage retains its original 48 plus three times the reference count physical-unit allowance/);
  assert.doesNotMatch(guide, /at most 64,000 retained-text characters in total/);
  assert.match(guide, /physical-unit budget is 48 × N plus three times the reference count/);
  assert.match(guide, /Each passage contributes at most 2,000 UTF-16 characters/);
  assert.match(guide, /do not guarantee exhaustive source or topic coverage/);
  assert.match(guide, /100 MiB \(104,857,600 bytes\) aggregate stored-inventory allowance/);
  assert.doesNotMatch(guide, /The retained-text budget is 32,000 characters and the physical-unit budget/);
  assert.doesNotMatch(guide, /ordinary retrieval, which retains its separate 16-anchor limit/);
  assert.match(guide, /Without navigation queries, N is 1, preserving the original text, anchor and physical-unit allowances/);
  assert.doesNotMatch(guide, /Without this field, ordinary retrieval retains its existing limits/);
});

test('source_trace documents the typed citation chat answer', () => {
  const guide = renderWebciteGuide({ workflow: 'source_trace' });
  assert.match(guide, /POST \/api\/v1\/citation\/chat/);
  assert.match(guide, /one id per entry and never a range/);
  assert.match(guide, /`answer_status` valid, `search_result_with_citations_mapping` is rendered from `answer`/);
});

test('source_trace says a null credibility score means no check ran, and invalid filters are refused', () => {
  const guide = renderWebciteGuide({ workflow: 'source_trace' });
  assert.match(guide, /`credibility_score` is null when `credibility_basis` is `unknown`: no check ran, which is not a low score/);
  assert.match(guide, /keeps a score only when the server analysed it itself, which needs `useCitationAnalyse: true`/);
  assert.match(guide, /Invalid `filters` fail with 400 `Invalid filters: \.\.\.` before any search runs/);
});

test('folder guide names each native_mode and the files it reads', () => {
  const guide = renderWebciteGuide({ workflow: 'folders' });
  assert.match(guide, /`physical_slides` reads a \.pptx original as physical slides/);
  assert.match(guide, /`transcript` reads \.txt, \.docx and \.pdf as speaker turns, one `turn:N` unit per turn; \.vtt and \.srt are always read as turns; a legacy \.doc is refused/);
  assert.match(guide, /`passages` adds one `row:` or `range:` unit per spreadsheet data row or headerless block, paired with its header/);
  assert.match(guide, /text-layer PDF pages become paragraph, heading, list-item, caption and table-row units with `bbox` and `headingPath`, and OCR pages carry `ocrConfidence`/);
  assert.match(guide, /A file the mode cannot read fails with 400 and the reason/);
  assert.match(guide, /The mode applies on the first analyze of a version/);
  assert.match(guide, /\.docx readings keep each line break and carriage return inside a paragraph as a newline in the unit's content/);
});

test('folder guide states the units page size and reading order', () => {
  const guide = renderWebciteGuide({ workflow: 'folders' });
  assert.match(guide, /`GET \.\.\.\/units` returns 20 units by default and at most 20, or up to 1,000 for an application imported from a product/);
  assert.match(guide, /400 `UNITS_PAGE_LIMIT_EXCEEDED`/);
  assert.match(guide, /Each unit carries `reviewOrdinal`, its reading-order number within its representation \(null for a unit with no text\)/);
});

test('folder guide lists the delegated products and their source limits', () => {
  const guide = renderWebciteGuide({ workflow: 'folders' });
  assert.match(guide, /Delegated products are `dd`, `diligence`, `marvin_vault` and `marvin_engops`/);
  assert.match(guide, /`dd`, `diligence` and `marvin_engops` read up to 200 sources per product read and hold up to 200 bindings per context path; other products get 50 and 100/);
});

test('document_quote names prepare_ocr_rescue before the preview, for an OCR page', () => {
  const text = renderWebciteGuide({ workflow: 'document_quote' });
  const rescue = text.indexOf('`prepare_ocr_rescue`');
  assert.ok(rescue > 0);
  assert.ok(rescue < text.indexOf('`get_source_preview` with the quote'));
});
