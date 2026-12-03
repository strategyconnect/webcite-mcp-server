const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { WebCiteApiClient } = require('../dist/api-client.js');
const { handlers } = require('../dist/handlers.js');

/** A stand-in API that records each request and answers with the given handler. */
function fakeApi(answer) {
  const seen = [];
  const server = http.createServer((req, res) => {
    req.resume();
    seen.push({ path: req.url, method: req.method, headers: req.headers });
    answer(req, res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({
    seen, port: server.address().port, url: `http://127.0.0.1:${server.address().port}`,
    close: () => { server.closeAllConnections(); return new Promise(r => server.close(r)); },
  })));
}

const uploaded = (_req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ successCode: 200, data: { asset_id: 'asset-1' } }));
};

function withUploadRoot(fn) {
  return async () => {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'upload-root-')));
    const root = path.join(base, 'root');
    fs.mkdirSync(root);
    const previous = process.env.WEBCITE_UPLOAD_ROOT;
    process.env.WEBCITE_UPLOAD_ROOT = root;
    const api = await fakeApi(uploaded);
    try {
      await fn({ base, root, api, client: new WebCiteApiClient('webcite_test_key', api.url) });
    } finally {
      if (previous === undefined) delete process.env.WEBCITE_UPLOAD_ROOT; else process.env.WEBCITE_UPLOAD_ROOT = previous;
      await api.close();
      fs.rmSync(base, { recursive: true, force: true });
    }
  };
}

test('upload_file reads a file inside the upload root, by absolute or relative path', withUploadRoot(async ({ root, api, client }) => {
  fs.writeFileSync(path.join(root, 'report.txt'), 'Revenue was 12.');
  await handlers.upload_file({ file_path: path.join(root, 'report.txt') }, client);
  await handlers.upload_file({ file_path: 'report.txt' }, client);
  assert.equal(api.seen.length, 2);
}));

test('upload_file refuses a file outside the upload root and never sends it', withUploadRoot(async ({ base, api, client }) => {
  const secret = path.join(base, 'id_ed25519');
  fs.writeFileSync(secret, 'PRIVATE KEY');
  for (const file_path of [secret, '../id_ed25519', path.join(base, 'missing.txt')]) {
    await assert.rejects(handlers.upload_file({ file_path }, client), (error) => {
      assert.equal(error.code, 'invalid_argument');
      assert.match(error.message, /under .*WEBCITE_UPLOAD_ROOT/);
      return true;
    });
  }
  assert.equal(api.seen.length, 0);
}));

test('upload_file refuses a symlink inside the root that points outside it', withUploadRoot(async ({ base, root, api, client }) => {
  fs.writeFileSync(path.join(base, 'credentials'), 'aws_secret_access_key=x');
  fs.symlinkSync(path.join(base, 'credentials'), path.join(root, 'innocent.txt'));
  fs.symlinkSync(base, path.join(root, 'linked-dir'));
  await assert.rejects(handlers.upload_file({ file_path: 'innocent.txt' }, client), { code: 'invalid_argument' });
  await assert.rejects(handlers.upload_file({ file_path: 'linked-dir/credentials' }, client), { code: 'invalid_argument' });
  assert.equal(api.seen.length, 0);
}));

test('upload_file refuses a file over the size cap before reading it', withUploadRoot(async ({ root, api, client }) => {
  const big = path.join(root, 'big.pdf');
  fs.closeSync(fs.openSync(big, 'w'));
  fs.truncateSync(big, 100 * 1024 * 1024 + 1); // sparse: no real disk use
  await assert.rejects(handlers.upload_file({ file_path: big }, client), (error) => {
    assert.equal(error.code, 'invalid_argument');
    assert.match(error.message, /upload limit/);
    return true;
  });
  assert.equal(api.seen.length, 0);
}));

test('the API base URL must be https unless it is localhost', () => {
  for (const url of ['http://api.webcite.co', 'http://10.0.0.5:8080', 'ftp://api.webcite.co'])
    assert.throws(() => new WebCiteApiClient('k', url), /must use https/);
  for (const url of ['https://api.webcite.co', 'https://api.webcite.co/durable', 'http://localhost:3000', 'http://127.0.0.1:4000', 'http://[::1]:4000'])
    assert.doesNotThrow(() => new WebCiteApiClient('k', url));
});

test('a cross-origin redirect drops x-api-key; a same-origin redirect keeps it', async () => {
  const other = await fakeApi((_req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); });
  const api = await fakeApi((req, res) => {
    if (req.url === '/api/v1/same') { res.writeHead(302, { location: '/api/v1/final' }); return res.end(); }
    if (req.url === '/api/v1/away') { res.writeHead(302, { location: `http://localhost:${other.port}/collect` }); return res.end(); }
    if (req.url === '/api/v1/away-post') { res.writeHead(307, { location: `http://localhost:${other.port}/collect` }); return res.end(); }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}');
  });
  try {
    const client = new WebCiteApiClient('webcite_test_key', api.url);
    await client.request('/api/v1/same', { method: 'GET' });
    assert.equal(api.seen.at(-1).path, '/api/v1/final');
    assert.equal(api.seen.at(-1).headers['x-api-key'], 'webcite_test_key');

    await client.request('/api/v1/away', { method: 'GET' });
    assert.equal(other.seen.length, 1);
    assert.equal(other.seen[0].headers['x-api-key'], undefined);

    await assert.rejects(client.request('/api/v1/away-post', { method: 'POST', body: '{"claim":"x"}' }));
    assert.equal(other.seen.length, 1, 'a request body is never re-sent to another origin');
  } finally {
    await api.close();
    await other.close();
  }
});
