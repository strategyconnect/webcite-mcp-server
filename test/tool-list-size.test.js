const test = require('node:test');
const assert = require('node:assert/strict');
const { ALL_TOOLS } = require('../dist/tools.js');
const { filterToolsByProfile } = require('../dist/profiles.js');
const { TOOL_ERROR_OUTPUT } = require('../dist/output-schemas.js');

const listBytes = (profile) =>
  Buffer.byteLength(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { tools: filterToolsByProfile(ALL_TOOLS, profile) } }));

// 1.9.70 served 152,094 bytes (public, the default) and 81,190 (core). The error branch is
// repeated in every tool's outputSchema, so its wording is paid for once per tool.
test('tools/list stays under its byte budget for the default and core profiles', () => {
  assert.ok(listBytes('public') < 147000, `public tools/list is ${listBytes('public')} bytes`);
  assert.ok(listBytes('core') < 79500, `core tools/list is ${listBytes('core')} bytes`);
});

test('the shared error branch still explains every error code', () => {
  const { code } = TOOL_ERROR_OUTPUT.properties;
  for (const name of code.enum) assert.ok(code.description.includes(name), name);
  for (const fact of ['before any API call', '404', '401', '403', 'stop chargeable calls', 'do not repeat a paid call',
    '400', '409', '413', 'message gives the reason']) assert.ok(code.description.includes(fact), fact);
  assert.ok(code.description.length <= 460, `code description is ${code.description.length} characters`);
});
