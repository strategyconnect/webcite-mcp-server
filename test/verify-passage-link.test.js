const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { createMcpServer } = require('../dist/index.js');
const { handlers } = require('../dist/handlers.js');

// A real POST /api/v1/verify response for one claim (10 web sources), saved on 8 December 2026
// with its IDs and credit balance replaced. It predates deep_link, so no citation carries one.
const saved = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/verify-claim-web-20261208.json'), 'utf8'));
const CLAIM = 'The Eiffel Tower is 330 metres tall.';
const bytes = (value) => Buffer.byteLength(JSON.stringify(value));
const verify = (api) => handlers.verify_claim({ claim: CLAIM }, { verifyClaim: async () => api });
const block = (text, index) => text.split(/\n(?=\d+\. \*\*)/)[index + 1];

test('each citation is returned once, with nothing else removed', async () => {
  const api = saved();
  const output = await verify(saved());
  const { citations, ...rest } = api;
  assert.deepEqual(output.structuredContent, rest);
  const grouped = output.structuredContent.claim_groups.flatMap((group) => group.citations);
  assert.equal(grouped.length, 10);
  for (const citation of citations) {
    const copies = grouped.filter((item) => item.id === citation.id && item.url === citation.url);
    assert.equal(copies.length, 1, citation.url);
    assert.deepEqual(copies[0], citation);
    for (const key of ['url', 'stance', 'stance_confidence', 'evidence']) assert.notEqual(copies[0][key], undefined, key);
  }
  assert.equal(grouped.filter((citation) => citation.passage?.text).length, 9);
});

test('the whole tool result is at least 40% smaller than before the change', async () => {
  const output = await verify(saved());
  const size = bytes({ result: { content: [{ type: 'text', text: output.text }], structuredContent: output.structuredContent }, jsonrpc: '2.0', id: 2 });
  assert.ok(size < 49800, `tool result is ${size} bytes; it was 83058`);
  assert.ok(Buffer.byteLength(output.text) < 9300, `text is ${Buffer.byteLength(output.text)} bytes; it was 18530`);
});

test('text shows stance, title, the full passage and the page URL when the API returns no deep_link', async () => {
  const api = saved();
  const { text } = await verify(saved());
  api.citations.forEach((citation, index) => {
    const shown = block(text, index);
    assert.ok(shown.includes(`**${citation.title}**`), citation.title);
    assert.ok(shown.includes(`Stance: `) && shown.includes(citation.stance), citation.stance);
    assert.ok(shown.includes(`   Link: ${citation.url}\n`), citation.url);
    assert.ok(shown.includes(citation.passage?.text || citation.snippet), 'passage or snippet in full');
    assert.ok(shown.includes(`Evidence: ${citation.evidence.state}`));
  });
  assert.equal(api.citations[3].passage.text.length, 469);
  assert.doesNotMatch(text, /receipt \{|contentHash|Page URL:/);
  assert.equal(text.match(/## Verdict:/g).length, 1);
  assert.match(text, /Credibility: 72\/100 \(basis: heuristic\)/);
});

test('a returned deep_link is the link to print, beside the page URL', async () => {
  const api = saved();
  const link = `${api.citations[1].url}#:~:text=The%20tower%20is%20330%20metres`;
  api.claim_groups[0].citations[1].deep_link = link;
  const output = await verify(api);
  const shown = block(output.text, 1);
  assert.ok(shown.includes(`   Link: ${link}\n`));
  assert.ok(shown.includes(`   Page URL: ${api.citations[1].url}\n`));
  assert.ok(shown.includes(`   Passage: ${api.citations[1].passage.text}\n`));
  assert.equal(output.structuredContent.claim_groups[0].citations[1].deep_link, link);
  assert.equal(output.text.split(link).length, 2);
  assert.ok(block(output.text, 0).includes(`   Link: ${api.citations[0].url}\n`));
  // The flat copy lacked the link, so it no longer repeats the grouped citation and is kept.
  assert.equal(output.structuredContent.citations.length, 10);
});

test('a deep_link that is not an http(s) URL is not printed and does not fail the call', async () => {
  for (const bad of [42, '', 'javascript:alert(1)', null, { href: 'https://example.org' }]) {
    const api = saved();
    api.claim_groups[0].citations[0].deep_link = bad;
    api.citations[0].deep_link = bad;
    const output = await verify(api);
    assert.ok(block(output.text, 0).includes(`   Link: ${api.citations[0].url}\n`));
    assert.doesNotMatch(output.text, /javascript:|Page URL:/);
    assert.deepEqual(output.structuredContent.claim_groups[0].citations[0].deep_link, bad);
  }
});

test('a snippet longer than 200 characters is shown whole when there is no passage', async () => {
  const snippet = `${'Long retrieved sentence. '.repeat(20)}END`;
  const output = await verify({ citations: [{ id: '1', title: 'Source', url: 'https://example.org/a', snippet, stance: 'supports' }] });
  assert.ok(output.text.includes(`Snippet (origin unknown): ${snippet}`));
  assert.deepEqual(output.structuredContent.citations[0].snippet, snippet);
});

test('a top-level citation that no claim group holds is kept', async () => {
  const api = saved();
  const extra = { ...api.citations[0], id: '99', url: 'https://example.org/only-flat' };
  api.citations.push(extra);
  const output = await verify(api);
  assert.deepEqual(output.structuredContent.citations, api.citations);
  assert.equal(output.structuredContent.claim_groups[0].citations.length, 10);
});

test('the stream tool returns each citation once and validates against its output schema', async () => {
  const api = saved();
  const link = `${api.citations[0].url}#:~:text=15%20March%2C%202022`;
  for (const list of [api.citations, api.claim_groups[0].citations]) list[0].deep_link = link;
  const client = new Client({ name: 'passage-link-test', version: '1' });
  const server = createMcpServer({
    verifyClaim: async () => api,
    verifyClaimStream: async function* () { yield { event: 'result', data: api }; yield { event: 'done', data: {} }; },
  }, 'full');
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const { tools } = await client.listTools();
    for (const name of ['verify_claim', 'verify_claim_stream']) {
      const citation = tools.find((tool) => tool.name === name).outputSchema.anyOf[0].properties.claim_groups.items.properties.citations.items;
      assert.ok(citation.properties.passage.description && citation.properties.deep_link.description, name);
      const response = await client.callTool({ name, arguments: { claim: CLAIM } });
      assert.equal(response.isError, undefined);
      assert.equal(response.structuredContent.citations, undefined);
      assert.equal(response.structuredContent.claim_groups[0].citations[0].deep_link, link);
      assert.ok(response.content[0].text.includes(`   Link: ${link}\n`));
    }
  } finally { await client.close(); await server.close(); }
});
