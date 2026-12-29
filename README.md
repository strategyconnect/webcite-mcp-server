# Webcite MCP Server

[![npm](https://img.shields.io/npm/v/webcite-mcp-server)](https://www.npmjs.com/package/webcite-mcp-server)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-co.webcite%2Fwebcite-blue)](https://registry.modelcontextprotocol.io/v0.1/servers?search=co.webcite/webcite)
[![strategyconnect/webcite-mcp-server MCP server](https://glama.ai/mcp/servers/strategyconnect/webcite-mcp-server/badges/score.svg)](https://glama.ai/mcp/servers/strategyconnect/webcite-mcp-server)

Webcite ([webcite.co](https://webcite.co)) reads documents, checks every claim against sources, and cites the exact evidence. It turns PDFs, scans, spreadsheets and office files into Markdown with page and cell positions, binds each citation to the quoted passage, and checks figures and numbers. This package is its MCP server, with 34 tools in the default profile. The same jobs are available through the public REST API. Webcite (webcite.co) is an API and MCP server, not the WebCite archive at webcitation.org. The API key is read from the `WEBCITE_API_KEY` environment variable.

**Hosted:** add `https://api.webcite.co/mcp` to an MCP client and sign in with OAuth. This works in ChatGPT and Claude. Clients without OAuth send an API key as `Authorization: Bearer <key>`.

**Local (stdio):**

```bash
WEBCITE_API_KEY=webcite_your_api_key_here npx -y webcite-mcp-server
```

The package is `webcite-mcp-server`; `webcite-mcp` is a command it installs, not a package.

## First call

In Claude Code, add the hosted server and sign in:

```bash
claude mcp add --transport http webcite https://api.webcite.co/mcp
```

For the 16-tool `core` profile, quote the URL: `claude mcp add --transport http webcite 'https://api.webcite.co/mcp?profile=core'`. The local server takes `-e WEBCITE_MCP_PROFILE=core`.

With the key in `WEBCITE_API_KEY` and no browser, run one of these. The Claude Code commands write a `webcite` entry to `.mcp.json` in the project folder and select the 16-tool `core` profile. Every command stores the variable's name, not the key:

```bash
# Claude Code, hosted server
claude mcp add --scope project --transport http webcite 'https://api.webcite.co/mcp?profile=core' --header 'Authorization: Bearer ${WEBCITE_API_KEY}'
# Claude Code, local server for files on disk
claude mcp add --scope project webcite -e 'WEBCITE_API_KEY=${WEBCITE_API_KEY}' -e WEBCITE_MCP_PROFILE=core -- npx -y webcite-mcp-server
# Codex, hosted server (writes ~/.codex/config.toml)
codex mcp add webcite --url https://api.webcite.co/mcp --bearer-token-env-var WEBCITE_API_KEY
```

With OAuth, run `/mcp` to sign in, then ask the agent to call `webcite_guide`, which costs no credits. Other clients are under [Install](#install).

- Docs: [webcite.co/api-docs/mcp](https://webcite.co/api-docs/mcp)
- Pricing: the Free plan is $0 with 100 credits, renewing every 30 days while credits remain. Builder is $20 per month with 500 credits per month and $0.04 per additional credit. See [webcite.co/pricing](https://webcite.co/pricing).
- Benchmark: in its own full run, Webcite scored 91.74 overall on [ParseBench 2](https://webcite.co/benchmarks), the public document parsing benchmark.
- [Citation-resolves benchmark](https://webcite.co/benchmarks/citation-resolves): four AI models with web search wrote short reports carrying 1,266 citations on 7 December 2026. 1,004 opened as readable text, 4 were dead links, and 441 opened on a page that stated every fact in the sentence it was cited for.
- [Number-check benchmark](https://webcite.co/benchmarks/number-checks): a published set of 40 PDFs with 45 planted errors. The document check flagged 3 of 45 on 7 December 2026 and 45 of 45 on 8 December, after a fix. Webcite wrote the documents and wrote the checks after seeing them; the PDFs, answer key and scoring script are public.
- [Citation accuracy benchmark](https://webcite.co/benchmarks/citation-accuracy): 448 labelled citations for testing whether a quote is in its source.
- Enterprise implementations run in private clouds and on premises; write to support@webcite.co.

## Read a folder of PDFs and Excel files, with page and cell citations

With the local server, set `WEBCITE_UPLOAD_ROOT` to the folder. The agent lists the files, sends each one to `upload_file` and reads it with `extract_document`. A PDF comes back page by page with its page numbers. An Excel workbook (XLSX, XLS) or CSV comes back sheet by sheet, with the address and displayed value of each cell, so an answer can cite `tableA1!F8`. Reading a spreadsheet costs 0 credits; PDF pages are charged per page.

```bash
claude mcp add webcite -e WEBCITE_API_KEY=webcite_your_api_key_here -e WEBCITE_UPLOAD_ROOT="$PWD/data-room" -e WEBCITE_MCP_PROFILE=core -- npx -y webcite-mcp-server
```

Then ask: "Read every PDF and spreadsheet in ./data-room with Webcite. For each answer give the file name and the page, or the sheet and cell. Check each quote with verify_batch before you answer." `upload_file` takes one file at a time and refuses paths outside `WEBCITE_UPLOAD_ROOT`. The recorded run is on [webcite.co/mcp/claude-code](https://webcite.co/mcp/claude-code).

## Who makes Webcite

Webcite is built by StrategyConnect (StrategyConnect FZCO, Dubai). Marvin and Webcite are both products of StrategyConnect. [Marvin](https://consultmarvin.com) is the team's strategy agent harness. Webcite is the evidence layer.

## What the tools do

| Job | Tools |
| --- | --- |
| Parse a PDF, scan, image, spreadsheet or office file to Markdown, OCR included | `upload_file` or `upload_url`, then `extract_document` or `extract_pages` |
| Verify a claim against web sources, with citations, a stance for each source and a verdict | `verify_claim`, `verify_claim_stream` |
| Check that quotes appear in their sources | `verify_batch`, `get_source_preview` |
| Find sources without a verdict | `search_sources` |
| Fact-check every claim in a document, with a coverage report | `review_document`, `get_document_review_job`, `get_document_review` |
| Extract figures and find conflicts between them | `extract_figures`, `analyze_document`, `analyze_conflicts` |

`webcite_guide` lists each workflow with its inputs and cost, and costs no credits.

## Install

Hosted connections sign in with OAuth, so the commands below carry no key. The client opens a browser to sign in with your Webcite account (sign up at [webcite.co](https://webcite.co) first). The local server, and any client without OAuth, needs a Webcite API key: create one at [webcite.co/api-keys](https://webcite.co/api-keys). The key examples use `webcite_your_api_key_here`; replace it with your key, and never paste a key into a chat.

### Hosted, one line per client

Each line was checked against that client's own documentation on 25 November 2026.

**Claude Code** ([docs](https://code.claude.com/docs/en/mcp)):

```bash
claude mcp add --transport http webcite https://api.webcite.co/mcp
```

Then run `/mcp` in Claude Code, or `claude mcp login webcite` in your shell, to sign in. For the 16-tool `core` profile, use `claude mcp add --transport http webcite 'https://api.webcite.co/mcp?profile=core'`.

Or install it by name as a plugin, which adds the hosted server and the Webcite skills ([docs](https://code.claude.com/docs/en/plugin-marketplaces)):

```bash
claude plugin marketplace add strategyconnect/webcite-mcp-server
claude plugin install webcite@webcite
```

Both lines were run on 9 December 2026 with Claude Code 2.1.339. The second prints `Successfully installed plugin: webcite@webcite (scope: user)`. One line does the same on a machine that has not added the marketplace:

```bash
claude plugin install webcite --marketplace strategyconnect/webcite-mcp-server
```

`claude plugin list` then shows `webcite@webcite` as enabled, and `claude mcp list` shows the server as `plugin:webcite:webcite` with `Needs authentication` until you sign in with your Webcite account. Without a GitHub SSH key, set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` before these commands so the clone uses HTTPS.

**Claude (web and desktop)** ([help](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)): Customize, Connectors, **+ Add**, **Add custom connector**. Paste `https://api.webcite.co/mcp` and sign in when Claude asks. On Team and Enterprise plans an Owner adds it under Organization settings, Connectors, **Add**, **Custom**, **Web**. No Node, key or config file is needed. [webcite.co/connect](https://webcite.co/connect) walks through the same steps.

**ChatGPT** ([docs](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt)): open [ChatGPT Plugins](https://chatgpt.com/plugins), select the plus button, then **Add custom MCP server**. Enter `https://api.webcite.co/mcp` as the URL (Webcite signs in with OAuth), configure authentication, select **I understand and want to continue**, then **Create as a plugin**, and sign in with your Webcite account. Account and workspace policies decide whether custom MCP servers are available.

**Codex** ([docs](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)):

```bash
codex mcp add webcite --url https://api.webcite.co/mcp
codex mcp login webcite
```

This writes `[mcp_servers.webcite]` with `url = "https://api.webcite.co/mcp"` to `~/.codex/config.toml`. In a terminal without a local browser, use `codex mcp login webcite --no-browser`.

**Gemini CLI** ([docs](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md)):

```bash
gemini mcp add --transport http webcite https://api.webcite.co/mcp
```

Then run `/mcp auth webcite` in Gemini CLI to sign in. In `settings.json` the entry is `"webcite": { "httpUrl": "https://api.webcite.co/mcp" }` under `mcpServers`.

**Cursor** ([docs](https://cursor.com/docs/mcp)): add to `.cursor/mcp.json` in your project, or `~/.cursor/mcp.json` for every project, and sign in when Cursor asks:

```json
{
  "mcpServers": {
    "webcite": {
      "url": "https://api.webcite.co/mcp"
    }
  }
}
```

**VS Code** ([docs](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)): add to `.mcp.json` at the workspace root, or `~/.copilot/mcp-config.json` for every workspace, and complete the browser sign-in when asked:

```json
{
  "mcpServers": {
    "webcite": {
      "type": "http",
      "url": "https://api.webcite.co/mcp",
      "tools": ["*"]
    }
  }
}
```

`code --add-mcp` and `.vscode/mcp.json` use the older `servers` format of VS Code's Local agent, which Microsoft will remove in February 2027. The Codex extension reads `~/.codex/config.toml` instead ([which file each agent reads](https://webcite.co/mcp/codex-and-vs-code#which-file)). An install link that opens the server in VS Code for review: [vscode:mcp/install](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522webcite%2522%252C%2522type%2522%253A%2522http%2522%252C%2522url%2522%253A%2522https%253A%252F%252Fapi.webcite.co%252Fmcp%2522%257D).

**Devin Desktop (formerly Windsurf)** ([docs](https://docs.devin.ai/desktop/cascade/mcp)): add to `.devin/mcp_config.json` in your project, or `~/.config/devin/mcp_config.json`:

```json
{
  "mcpServers": {
    "webcite": {
      "url": "https://api.webcite.co/mcp",
      "transport": "http"
    }
  }
}
```

**Smaller tool list.** Append `?profile=core` to the URL (for example `https://api.webcite.co/mcp?profile=core`) for 16 tools that still cover every job, or `?read_only=true` for the read-only tools. See [Tool profiles](#tool-profiles).

### Hosted with an API key (headless agents and clients without OAuth)

Send the key as `Authorization: Bearer <key>` (an `x-api-key` header also works). Claude Code:

```bash
claude mcp add --transport http webcite https://api.webcite.co/mcp --header "Authorization: Bearer webcite_your_api_key_here"
```

In Claude (web and desktop), choose **No sign in** and add a request header named `Authorization` with the value `Bearer webcite_your_api_key_here`. In Cursor, add `"headers": { "Authorization": "Bearer webcite_your_api_key_here" }` to the entry above. In a Copilot `.mcp.json`, use `"headers": { "Authorization": "Bearer ${WEBCITE_API_KEY}" }` and set the variable on the machine that runs the agent. In an existing `.vscode/mcp.json`, use an input variable:

```json
{
  "inputs": [
    { "type": "promptString", "id": "webcite-api-key", "description": "Webcite API key", "password": true }
  ],
  "servers": {
    "webcite": {
      "type": "http",
      "url": "https://api.webcite.co/mcp",
      "headers": { "Authorization": "Bearer ${input:webcite-api-key}" }
    }
  }
}
```

### Local (stdio)

The local server reads files on your machine by path. Claude Code:

```bash
claude mcp add webcite -e WEBCITE_API_KEY=webcite_your_api_key_here -- npx -y webcite-mcp-server
```

For the 16-tool `core` profile, add `-e WEBCITE_MCP_PROFILE=core` before the `--`.

Claude Desktop: add to `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`, Windows: `%APPDATA%\Claude\claude_desktop_config.json`), then restart Claude Desktop:

```json
{
  "mcpServers": {
    "webcite": {
      "command": "npx",
      "args": ["-y", "webcite-mcp-server"],
      "env": {
        "WEBCITE_API_KEY": "webcite_your_api_key_here"
      }
    }
  }
}
```

In Cursor, use `"command": "npx", "args": ["-y", "webcite-mcp-server"], "env": { "WEBCITE_API_KEY": "webcite_your_api_key_here" }`; in a Copilot `.mcp.json`, `"type": "stdio"` with the same command and `"env": { "WEBCITE_API_KEY": "${WEBCITE_API_KEY}" }`.

### Other clients

Any MCP client that runs a stdio command works with `npx -y webcite-mcp-server` and `WEBCITE_API_KEY` in its environment. Configurations for Continue, Cody and Zed are under [Other client configurations](#other-client-configurations).

Tool profiles and the full tool reference follow below.

### Headless or CI, key from the environment

Set `WEBCITE_API_KEY` in the environment of the agent or the CI job. Each form below stores the variable's name, so no key is written to a file. The Claude Code commands select the 16-tool `core` profile; leave out `?profile=core` or `-e WEBCITE_MCP_PROFILE=core` for all 34 tools.

Claude Code, hosted server. Run this in the project folder. The single quotes stop your shell from expanding `${WEBCITE_API_KEY}`, so Claude Code reads the variable each time it starts:

```bash
claude mcp add --scope project --transport http webcite 'https://api.webcite.co/mcp?profile=core' --header 'Authorization: Bearer ${WEBCITE_API_KEY}'
```

Claude Code, local server for files on disk:

```bash
claude mcp add --scope project webcite -e 'WEBCITE_API_KEY=${WEBCITE_API_KEY}' -e WEBCITE_MCP_PROFILE=core -- npx -y webcite-mcp-server
```

Each command writes a `webcite` entry to `.mcp.json` in that folder. Both were run with Claude Code 2.1.339 on 8 December 2026.

Codex. Add this to `~/.codex/config.toml`, or to `.codex/config.toml` in a trusted project:

```toml
[mcp_servers.webcite]
url = "https://api.webcite.co/mcp"
bearer_token_env_var = "WEBCITE_API_KEY"
```

`codex mcp add webcite --url https://api.webcite.co/mcp --bearer-token-env-var WEBCITE_API_KEY` writes the same entry to `~/.codex/config.toml` (Codex CLI 0.164.0, 8 December 2026).

## Check it works

This call needs no MCP client. It sends one `tools/call` to the hosted server with the key from the environment:

```bash
curl -s https://api.webcite.co/mcp \
  -H "Authorization: Bearer $WEBCITE_API_KEY" \
  -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"verify_claim","arguments":{"claim":"The Eiffel Tower is 330 metres tall."}}}'
```

The reply is one server-sent event: a `data:` line that holds the JSON-RPC result, with the answer as text in `result.content` and the full response in `result.structuredContent`. The call uses 4 credits, the price of `verify_claim`.

To check the local server, run `WEBCITE_MCP_PROFILE=core npx -y webcite-mcp-server --smoke`. It prints the profile, the tool count (16 for `core`), the package version and whether `WEBCITE_API_KEY` is set, then exits without calling the API (run on 13 December 2026 with version 1.9.72).

A server added during a session loads on the client's next start.

## Verification and document acceptance

On servers implementing retained generation navigation, a folder generation can include one navigation-query provider stage within the existing five-credit generation operation. Its route is selected before calling the provider, and a refusal, invalid reply, failure or unknown outcome remains an error without provider switching, automatic retry or silent original-query fallback. Public memo model and token usage keep their existing meaning; separate query-provider measurements are internal. Internal staged continuation is identity-bound and requires complete accounting with no draft dispatch. It does not expose a new public preparation feature. Confirm the serving release before relying on this behavior.

On servers implementing isolated generation retrieval budgets, the default 16-anchor retrieval limit gives evidence-reference hints and mandatory core context up to 32,000 retained-text characters, plus up to 32,000 incremental ordinary-retrieval characters, bounded by 64,000 in total. Without evidence references, retained text remains bounded by 32,000 characters. Ordinary retrieval allows up to 16 anchors per retained navigation query, or 16 with no navigation queries, subject to the same text and physical-unit ceilings. The physical-unit ceiling is 48 plus three times the reference count; each passage is capped at 2,000 UTF-16 characters. Stored source inventory retains its separate 100 MiB aggregate read guard. These are bounded retrieval allowances, not guarantees of exhaustive source coverage, complete prompt size or provider-token cost. Confirm the serving release before relying on them.

For an official-source requirement, supply `filters` on `verify_claim` or `verify_claim_stream`, for example `{"official_country":"ae","is_primary_source":true,"domain":["centralbank.ae"]}`. Pass a known public HTTPS report in `source_urls`; writing a URL or `site:` expression in the claim is not a substitute for these fields. Match the quoted metric, observation period, geography, currency and scale. Different official publications can remain unresolved rather than yielding one universal corrected figure.

Upload original image, PDF or PowerPoint bytes and wait for parsing before review. Inspect input coverage, unreadable regions, claim limits and per-claim source/page locators. A successful upload, a completed review, or many citations does not certify that every figure was read or verified. Citation links are not a guarantee of pixel-level highlighting on an uploaded slide. An extraction failure stays a failure; a bounded search with no evidence does not prove the data is unavailable. Open the original publisher passage before treating a stance badge as proof.

Preserve saved review, citation, job and operation IDs on a timeout or uncertain outcome. Read retained progress before retrying and reuse an explicit idempotency key only with the same request. Package publication does not deploy the hosted API, frontend or MCP binary. Check their actual serving identities before asserting that reported cases are fixed in production.

## 1.9.73 release notes (2026-12-13)

Tools, schemas, descriptions and the guide are the same as in 1.9.72. This release updates the README that npm shows.

- The `extract_document` cost reads per page, at cost, as the API charges.
- A link to release notes in a private repository is removed.
- The smoke-test line records a run on 13 December 2026 with 1.9.72.
- Links to Webcite's citation-resolves, number-checks and citation-accuracy benchmark results.

## 1.9.72 release notes (2026-12-09)

Tool names, input schemas, output schemas, order and count are unchanged.

- `upload_file` and `upload_url` say `Credits: 0` in their descriptions, as the API charges: an upload costs 0 credits. `webcite_guide`, the cost table in this README and `docs/parity-table.md` say the same.
- The Claude Code plugin in `agent-pack/plugins/webcite` has a privacy policy URL and an icon (plugin version 1.0.1), and this README gives the tested install lines.

## 1.9.71 release notes (2026-12-08)

Tool names, input schemas, order and count are unchanged. The output of `verify_claim` and `verify_claim_stream` changes as follows.

- Passage and link in one call. The text for each source gives its stance, title, the whole passage (`passage.text` when the API returns one, otherwise the whole snippet) and a `Link` line: the citation's `deep_link` when the API returned one, with the page address on a `Page URL` line, otherwise the page URL. The server never builds a passage link itself, so an API release without `deep_link` gives the page URL as before. The citation output schema describes `passage` and `deep_link`.
- Each source is returned once. `structuredContent` keeps `claim_groups[].citations` and leaves out the top-level `citations` list when every entry in it is identical to a grouped citation. **Breaking for a client that reads `structuredContent.citations` from these two tools:** read `claim_groups[].citations` instead. A response with no claim groups, or with a top-level source that no group holds, keeps `citations` unchanged. `search_sources`, `get_citation` and `verify_batch` are unchanged.
- Shorter text. The text no longer prints each source's evidence receipt as JSON (it gives the evidence state and quote match, and the receipt stays in `structuredContent`), prints the verdict once when the claim's verdict equals the overall one, and leaves out an analysis line that only repeats words of the passage. For the saved one-claim, ten-source response from the 8 December 2026 agent test, the whole tool result falls from 83,058 to 44,413 bytes as compact JSON (text 18,530 to 7,677; `structuredContent` 63,472 to 36,525).
- `tools/list` for the default `public` profile falls from 152,094 to 146,750 bytes, and for `core` from 81,190 to 79,113: the error-code description repeated in every tool's output schema is shorter and names the same eight codes.
- `.claude-plugin/marketplace.json` at the repository root lists the `webcite` plugin in `agent-pack/plugins/webcite`, so Claude Code can install it by name from this repository.

## 1.9.70 release notes

Tool names, order and count are unchanged; the default `public` profile serves the same 34 tools in the same order. One argument description changed: `file_path` of `upload_file` names the upload root and the 100 MB limit.

- The npm description and keywords describe Webcite in the same words as [webcite.co](https://webcite.co). The README opens with what Webcite is, how to connect, a first call, current plan prices and who makes Webcite, and the ParseBench 2 sentence matches the site.
- This is the first npm release with the security fixes of 3 December 2026. The local `upload_file` tool reads `file_path` only under `WEBCITE_UPLOAD_ROOT` (the server's working directory by default), after resolving symlinks, and refuses files over 100 MB before reading them. `WEBCITE_API_URL` must use `https://`; plain `http://` is accepted only for localhost. API calls follow redirects themselves: the API key is dropped and a request body is not re-sent when a redirect leaves the API origin.
- `webcite_guide` describes citations found through a site search endpoint.
- README additions from the 8 December 2026 agent docs tests: key-from-environment commands for Claude Code and Codex, a curl call that checks the hosted server, the `core` profile beside the first hosted and local commands, and the package and command names.

## 1.9.69 release notes

Tool names, input schemas, order and count are unchanged; the default `public` profile serves the same 34 tools in the same order with the same first sentences.

- 33 of the 34 default tools declare an MCP `outputSchema`. Each schema is `anyOf` a result branch and an error branch: the result branch requires and types only the fields the server checks or the API always returns, and the error branch describes the `code`, `message`, `details` and `actionable` payload of an `isError` result. Text content is unchanged for clients that ignore `structuredContent`. `webcite_guide` returns Markdown only, so it declares none.
- A test calls every default tool through the MCP SDK client, which rejects `structuredContent` that does not match the declared schema, and checks each success and error result with a strict JSON Schema validator. Error results must not validate as a success.
- The source and review tools (`get_latest_representation`, `publish_text_representation`, `read_source_unit`, `register_source`, `prepare_ocr_rescue`, `verify_numeric_claim`, `get_review_source_span`, `record_review_nonclaim`, `revise_document_claim_analysis`, `get_document_review`, `get_ask_result`, `extract_pages`) describe which call returns which ID, which IDs must come from the same source, offsets and limits, what "latest" means (exactly one representation; two or more is a 409 refusal), and the error returned for IDs that do not belong together or a source that is not owned.
- The offline tool-selection eval scores 85.0% top-1 and 100.0% top-5 on the default profile (82.5% and 100.0% in 1.9.68), and 85.0% and 95.0% on `core` (unchanged).

## 1.9.68 release notes

Tool names, input schemas, order and behaviour are unchanged; the default `public` profile serves the same 34 tools in the same order.

- Each default tool description has a `Related:` line naming its nearest neighbours and how they differ, for example `verify_claim`, `verify_claim_stream`, `verify_batch` and `verify_numeric_claim`; `upload_file` and `upload_url`; `get_document_review`, `get_document_review_job` and `review_document`.
- Every argument of the default tools is described with its constraints, including the shared source `filters`.
- Five first sentences now say what the tool returns: `list_citations`, `get_citation`, `verify_claim_stream`, `ask_document` and `get_ask_result`.
- The server instructions are trimmed to 4,086 characters, inside the 4,096-character limit some clients apply, with every caveat kept.
- The offline tool-selection eval rises from 70.0% to 82.5% top-1 and from 90.0% to 100.0% top-5 on the default profile.

## 1.9.67 release notes

Tool names, input schemas, order and behaviour are unchanged; the default `public` profile serves the same 34 tools in the same order with the same descriptions.

- The hosted server serves a request whose `MCP-Protocol-Version` header names a revision newer than the SDK implements (Claude sends `2026-07-28`) at the latest supported version, `2025-11-25`, instead of answering 400. Supported versions are unchanged; a malformed or unknown older value still gets 400. `/mcp/` with a trailing slash is the same endpoint as `/mcp`.
- `webcite_guide`, `verify_claim`, `extract_document` and `review_document` carry `_meta["anthropic/alwaysLoad"]: true`, so Claude Code loads them up front instead of through tool search. Other clients ignore the key.
- A test pins the default profile's tool names, order, first sentences and always-loaded set, so a change to any of them is deliberate.
- `eval/tool-selection` holds an offline tool-selection eval: realistic requests mapped to the expected tool, a catalogue snapshot, a deterministic scorer and an optional model mode that is off by default.
- The README lists a hosted one-line install for each client, with no key in the command, and the free plan figure is corrected to 100 credits.
- `agent-pack/` holds skills and plugin manifests for Claude Code, Codex, Cursor and Gemini CLI, ready to publish as their own repository.

## 1.9.66 release notes

Presentation and onboarding changes. Tool names, input schemas and behaviour are unchanged, and the default `public` profile serves the same 34 tools in the same order.

- The product name is written Webcite throughout the package, including the description, tool descriptions and error messages.
- Server instructions open with what Webcite does and which tool does each job. The reporting rules for saved reviews follow, unchanged.
- Fourteen tool descriptions start with the job the tool does.
- Hosted connections are documented OAuth first, with the API key as the alternative. An unauthorized error names both routes and links the docs.
- The `core` profile adds `upload_url`, `review_document`, `get_document_review_job` and `get_document_review`.
- A hosted client can narrow its own tool list with `?profile=` and `?read_only=true` on the connection URL. A connection without them is unchanged.

Publishing this package does not deploy the hosted server; confirm the serving release before relying on the hosted items.

## 1.9.57 release notes

Updates the guide for original-document acceptance and scoped application access. App-bound keys cannot use legacy account administration or share personal UUID citations. Folder traces respect retained source and linked-memory visibility. Confirm the serving release before relying on these controls. Tool names and client interfaces are unchanged.

## 1.9.56 release notes

Adds hosted MCP `upload_url` and publishes the reviewed timeout and evidence workflows:

- `upload_url` stores bounded original bytes from public HTTPS URLs through public-address and redirect checks, returning owned asset references and usage. Upload success does not certify parsing or a full review.
- Local SDK and self-hosted MCP requests default to a 15-minute headers/body budget, with a validated `WEBCITE_API_TIMEOUT_MS` override. Supporting verification servers use a 600-second default, preserve `VERIFICATION_TIMEOUT` failures and keep the paid-work lock floor. Cancellation does not establish a refund.
- `source_trace` distinguishes extraction, source discovery and checked publication evidence. Search narrative fields separate model prose from literal fetched-snippet bindings; the bindings do not certify a claim.
- Supporting servers retain uniquely bound printed PDF table headings, captions, units and headers without changing TOTAL rows or borrowing ambiguous context.
- Claim-stated FX arithmetic uses one unambiguous explicit currency equality or unit ratio and printed source currency/scale. Rates are never fetched or assumed, and arithmetic does not independently promote a citation stance.

The bundled guide qualifies server capabilities by their serving release. Publishing this package does not deploy a server, enable billing or change existing subscription price snapshots. Other MCP tool and client contracts are preserved.

## 1.9.55 release notes

Updates the bundled `webcite_guide` with the reviewed credit overage contract:

- Held reservations are excluded from settled overage. Returning unused credits does not erase billing for the portion that was actually settled.
- Calendar renewal resets the period's overage watermark. Delayed activation preserves an existing period's allocation and spending.
- Durable overage events retain their identity across retries. Delivery retries use a fresh timestamp, including after a long outage.
- Reporting requires a meter and an explicit UTC activation time. Earlier billing periods are excluded, and a new meter does not change existing subscription price snapshots.

The MCP tools and client API are unchanged from 1.9.54. Server billing still depends on its serving release, migrations and meter configuration; publishing the guide does not enable billing.

## 1.9.54 release notes

Clarifies the bundled `webcite_guide` for servers implementing the reviewed recovery fixes:

- Activation keeps valid provider billing dates; first calendar renewal can recover an older processing-time fallback without accepting stale or overlapping periods.
- No-carry renewal grants the full new allocation even when unresolved earlier reservations exceed it.
- A failed operation lock prevents provider admission. Fresh older extraction saves unknown usage before its cursor advances when receipt persistence fails.

The MCP tools and client API are unchanged from 1.9.53. Publishing this guide does not activate server features or apply migrations; confirm the serving release.

## 1.9.53 release notes

Updates the bundled `webcite_guide` with reviewed backend contracts:

- No-carry free and paid renewal, billing-period checks on refunds, and explicit reconciliation for ambiguous legacy reservations.
- Source-capable ASR servers, retained speech receipts, and validated cache replay on an owned, settled zero-credit operation.
- Recovered extraction usage priced using an available rate for its original occurrence time. Existing receipts keep their saved pricing without backfill; unknown pricing remains unknown.

The MCP tools and client API are unchanged from 1.9.52. These guide updates do not activate backend features or apply migrations. Confirm the serving release before relying on a server capability.

## 1.9.52 release notes

Adds the missing README release notes for 1.9.51. This documentation patch preserves its MCP tools, client API and bundled workflow guide.

## 1.9.51 release notes

Updates the bundled `webcite_guide` with the reviewed backend contracts:

- Billing-period handling for held credits, refunds, free-plan rollover and paid renewal.
- Provider-attempt admission on reserved operations, retained usage receipts and explicit retry behavior.
- Legacy document-extraction retry and incomplete table-repair handling, while durable reviews retain their fail-closed behavior.
- Email OTP delivery failures and per-key bot request limits, including configuration errors.

The MCP tools and client API are unchanged from 1.9.50. Publishing the SDK does not activate backend features or apply database migrations; those require their own server release.

## 1.9.41 release notes

Cancelling a `verify_claim_stream` MCP request now forwards its cancellation signal to the backend HTTP request. Stopping a stream early or encountering a terminal error cancels its unfinished response body. Partial events and original failures remain failures; a completed stream consumes its result, done marker and EOF without extra cancellation. Cancellation does not certify a refund or rollback of paid work. Direct SDK callers can pass an `AbortSignal` as the second argument to `verifyClaimStream` to interrupt a pending read.

## 1.9.21 workflow changes

Saved review pages fit as many compact claims and coverage records as the existing 20 KB response limit permits. Each list keeps its own continuation offset. An item that cannot fit returns an explicit blocked error and leaves the saved evidence available through the API. Claim text shortened for display is marked; citation URLs are retained in full.

Review jobs can return a review ID before they finish. Poll the job about 30 seconds apart and read final pages after a terminal status, unless interim results are requested. Saved outcomes and URLs are sufficient for a summary; source-detail tools are for a specific evidence question.

Base64 upload validation uses linear checks and a canonical byte round trip. The hosted limit remains 20 MB of original bytes. Empty, malformed and oversized inputs fail before upload. Larger files use the Playground or API multipart upload, then their asset ID.

For a local upload-contract corpus check, run `WEBCITE_LOCAL_CORPUS_CATALOG=/path/to/discovery.json node --test test/local-corpus-workflow.test.js` after building. This tests byte transport and refusal boundaries, not parsing or research. The catalog must contain `documents` with `path` and `format` fields; an optional `WEBCITE_CORPUS_RECEIPT` path records private source hashes and size metadata.

## 1.9.14 release notes

Saved document reviews distinguish model extraction dispositions from explicit analyst assessments. Model rows retain their source quote and classification reason; analyst rows retain their recorded reviewer identity and rationale. Reading either type does not create an analyst review or consume new review credits.

## 1.9.13 release notes

`review_document` now returns a job ID immediately. Poll `get_document_review_job` until it reaches `complete`, `partial_coverage`, `credits_exhausted`, or `failed`, then read claims and uncovered source passages with `get_document_review`. Claims and gaps have independent page offsets. A terminal failed or credit-exhausted job remains an immutable receipt; retry the same review inputs with a new `idempotency_key` after diagnosing the failure or adding credits. This flow requires the backend document-review-jobs API.

Version 1.9.18 adds `revise_document_claim_analysis` for an owned, settled claim in an inactive review. Read `original_result_hash` first. The operation applies the current evidence policy to saved snippets, with no research, model call or credit change. Original results and receipts remain in history; missing scope assessments stay inconclusive. The saved reader displays the current revision and retains the original analysis. Large evidence objects remain available through the API with explicit bounded metadata in MCP.

## 1.9.11 release notes

`review_document` now aborts a quiet, in-flight review before a 180-second Claude client deadline and bounds its saved-status check within the same call budget. If the backend has not released the review lock, the tool returns the saved review ID with an explicit error. Check progress with `get_document_review` before resuming.

## 1.9.10 release notes

Long `review_document` calls can return a time budget checkpoint. Webcite saves each completed claim; the tool confirms the backend has released the review before returning a normal checkpoint. Call `get_document_review` to inspect saved progress, then repeat the exact `resume_input` until the review is complete. An unconfirmed backend stop remains an error and should be checked before retrying. Version 1.9.10 could still exceed a 180-second client limit while waiting for an in-flight claim or backend lock.

Large review responses now point to saved, paginated results instead of exceeding Claude's tool output limit. Small responses retain their existing detail. The saved review and its citation evidence remain in Webcite. Check the registry and `/mcp-health` for the version in use.

## 1.9.2 release notes

The public profile includes 29 tools, including credit balance, saved document review, and review recovery. Whole-document requests now route through extraction and a saved review, with guidance to report unreadable pages and unchecked claims.

MCP responses retain complete structured results and label partial figure coverage. Sessions reject a different API key, and the credit-balance tool shows the current credit ledger without deprecated token fields. The guide carries discovered official sources into reviews and reminds clients to reuse completed extraction, since repeated extraction calls consume credits.

## 1.9.1 release notes

The `npx webcite-mcp-server` command now starts the local MCP server as documented. The `webcite-mcp` and `webcite-mcp-http` npm commands also start correctly.

Verification results now include their full evidence alongside the readable summary, so your assistant can inspect source receipts and real reference IDs. A score of zero stays zero; an unknown score stays unknown. Estimated scores are labeled, and source summaries are no longer presented as publisher quotations.

Saved verifications show their stored conclusion when available. Older records explicitly say when that conclusion is unavailable. Damaged records and interrupted streams report an error instead of appearing to be completed checks.

### Verification response contract

- `verify_claim` and `verify_claim_stream` return the backend verification object in MCP `structuredContent`, preserving optional fields, source receipts, and actual citation/request/operation/thread IDs. IDs and result URLs are never synthesized. Each source is returned once: the top-level `citations` list is left out when every entry in it is identical to a citation inside `claim_groups`, and kept otherwise. Text summarizes the same validated object: for each source it gives the stance, title, passage and a link (`deep_link` when the API returned one, otherwise the page URL).
- `verify_batch` returns `{ results: [...] }` with unchanged item records, bindings, evidence and feedback tokens.
- `get_citation` returns the unchanged API `{ data: ... }` envelope plus normalized `citations` and, when present, `final_response` from `data.metadata.final_response` (or a verdict-bearing legacy object). Citation storage accepts a bare array or an object with `citations` or `claim_groups`, including JSON-encoded storage. It reads history without rerunning verification. Missing stored conclusions remain unavailable; malformed JSON or shapes return `invalid_api_output`.
- Source `evidence` is an optional versioned backend receipt. Receipt details remain intact, including unknown fields added by later backend versions. Missing legacy receipts do not imply that the publisher was read. `credibility_score` and verdict `confidence` can be `null`; `credibility_basis` and `confidence_basis` identify the backend's basis. `confidence_available: false` means calibrated confidence is unknown, even when a legacy `aggregation_score` is present. Heuristic scores are not calibrated truth probabilities. Provider-generated snippets remain labeled by `snippet_source`.
- A stream requires a full result followed by an explicit completion marker. Interrupted streams return an error with `partial_events`; a result without a completion marker is labeled `unconfirmed_result`. Credit refusals return `credit_exhausted` with required and remaining credits when the API supplies them. Successful usage receipts are retained as `stream_usage`. JSON `verify_claim` accepts optional `idempotency_key`, forwarded as `Idempotency-Key`. Policy 5 backends retain same-key, same-payload checkpoints for 24 hours; changed payloads return 409 and unresolved work returns 503 without repeating generation or charging. This does not promise idempotent streaming or batch retries.

These changes do not repair or regenerate historical evidence. Backend policy and cache versions determine which evidence policy produced a result; this package preserves that metadata.

## Tool profiles

| Profile | Tools exposed | When to use it |
| --- | --- | --- |
| `core` | `webcite_guide`, `get_credit_balance`, `verify_claim`, `search_sources`, `get_source_preview`, `verify_batch`, `upload_file`, `extract_document`, `extract_figures`, `list_citations`, `get_citation`, `analyze_conflicts`, `upload_url`, `review_document`, `get_document_review_job`, `get_document_review` | Short list covering each main job. |
| `public` (local and remote default) | Core plus `review_document`, `get_document_review_job`, `get_document_review`, `verify_claim_stream`, `verify_feedback`, `analyze_document`, `classify_document`, `document_gaps`, `accuracy_report`, `ask_document`, `get_ask_result`, `extract_pages`, `prepare_ocr_rescue`, `verify_numeric_claim`, `register_source`, `publish_text_representation`, `get_latest_representation`, `read_source_unit` | All supported public API workflows, including saved document reviews and anchored evidence. |
| `docs` | Core plus `analyze_document`, `classify_document`, `document_gaps`, `accuracy_report`, `verify_feedback` | Deeper document work. |
| `research` | Docs plus `get_answer`, `query_context`, `get_evidence_packet`, `compare_assertions`, `get_change_impact`, `verify_claim_stream` | Context and research workflows where the backend enables them. |
| `full` | All tools registered by this package | Advanced local integrations and evaluation. Backend permissions and feature flags still apply. |

A hosted client can narrow its own tool list in the connection URL: `https://api.webcite.co/mcp?profile=core` (also `docs`, `research` or `public`) suits clients that load every tool up front or run many servers, and `?read_only=true` serves only the tools marked read-only (of those, `get_source_preview`, `list_citations`, `get_citation` and `accuracy_report` cost 1 credit per call). These parameters only remove tools from the default list; a connection without them is unchanged.

Set `WEBCITE_MCP_PROFILE=core|docs|research|full` to change a local server's tool discovery. This does not turn on a backend feature or grant access to another user's sources. Production graph retrieval, claim-first generation, research runs and OCR are separately gated.

On the hosted connector, `upload_file` is a small-file compatibility path accepting `filename` and `file_base64` (up to 20 MB decoded). It does not read a path from the server. Local stdio usage still accepts `file_path`. Public, docs and research profiles also expose `upload_url`: the authenticated server fetches original bytes from a public HTTPS URL with a 100 MB cap, a 30-second budget and checked DNS/redirects. It forwards no caller credentials and returns owned `asset_id`, `asset_url` and `source_version_id`. This does not access a private chat attachment or local file. Preserve the receipt on an uncertain failure before retrying.

A file attached to a Claude chat is not automatically passed to a remote MCP tool. Upload the original binary through Webcite Playground or the authenticated multipart/resumable HTTP API within the parser's format and size limits, then use its asset ID with the same Webcite account in Claude. If upload completion returns `parse_job_id`, wait for parsing; if it returns `parse_required`, call its `parse_endpoint`. Do not base64-encode extracted text as a substitute for the original file. A client that directly supplies original bytes may still use `upload_file` for small files.

## Tool reference

The table below describes common tools across profiles. It is not the remote server's default tool list.

| Tool | Description | Credits |
|------|-------------|---------|
| `webcite_guide` | Pick verification, full-document, source-tracing or numeric workflow, or read the billing reference | 0 |
| `verify_claim` | Full fact verification with stance analysis and verdict | 2-4 |
| `get_credit_balance` | Read remaining, used and total credits | 0 |
| `get_document_review` | Page saved claims and uncovered source passages independently | 0 |
| `get_document_review_job` | Poll a durable review job | 0 |
| `revise_document_claim_analysis` | Apply the current policy to retained saved snippets, preserving original analysis and receipts | 0 |
| `review_document` | Start a full review and return its job ID immediately | Per claim after start |
| `verify_claim_stream` | Streaming verification for complex/long-running claims | 2-4 |
| `search_sources` | Quick citation search without analysis | 2 |
| `list_citations` | List your past verifications | 1 |
| `get_citation` | Get details of a specific verification | 1 |
| `upload_file` | Upload a document for use as verification context | 0 |
| `upload_url` | Store original file bytes from a public HTTPS URL, with public-address, redirect and size guards | 0 |
| `get_source_preview` | Resolve a citation to its source, with a bindBack check | 1 |
| `verify_batch` | Check up to 200 quotes against their sources in one call | 1 per item |
| `verify_feedback` | Accept, reject or flag a batch result | 1 |
| `analyze_conflicts` | Recompute and cross-check figures you already extracted | 1 |
| `analyze_document` | Extract, recompute and cross-check a spreadsheet or PDF | 3 |
| `classify_document` | Category + covered types for an uploaded document | 1 |
| `document_gaps` | "Usually also here" checklist for a category | 1 |
| `extract_document` | Any format to normalized text + units with provenance | Per page, at cost (see [credits](https://webcite.co/api-docs/credits)) |
| `extract_figures` | Recognized financial metrics as tagged, source-grounded figures | 2 |
| `accuracy_report` | The engine's measured accuracy against its gold set | 1 |

Saved reviews retain candidate IDs and positions. A `duplicate` row links to an earlier
claim through `duplicate_of_id` and `duplicate_of_index`; it has no separate verdict,
citation or charge. `duplicate_claims` is separate from completed and non-factual
counts. A `source_recovery` record preserves the original candidate when a temporal
relationship is restored from the document's literal text.

Automatic nonclaim dispositions with `reason: structure` identify a proven list
marker or coordination token. `grounded_claim_ids` links the surrounding source
assertions. These records describe source coverage, not external verification.

Verification tools bind a quote back to its source and report **how** it matched
(exact / normalized / fuzzy / unbound). A fuzzy match is capped at `needs_review` and
is never reported as verified. The numeric tools are deterministic: they recompute
figures rather than asking a model whether the numbers look right.

To identify the original publication behind a screenshot or slide, call
`webcite_guide` with `workflow=source_trace`. Extract the file, search for its
distinctive table values, and inspect candidate URLs. `ask_document` checks
numbers inside supplied text; it does not discover external sources.

## Other client configurations

### Continue

Add to `~/.continue/config.json`:

```json
{
  "experimental": {
    "modelContextProtocolServers": [
      {
        "transport": {
          "type": "stdio",
          "command": "npx",
          "args": ["-y", "webcite-mcp-server"]
        },
        "env": {
          "WEBCITE_API_KEY": "webcite_your_api_key_here"
        }
      }
    ]
  }
}
```

### Cody (VS Code)

Add to VS Code settings (`settings.json`):

```json
{
  "cody.experimental.mcp.servers": {
    "webcite": {
      "command": "npx",
      "args": ["-y", "webcite-mcp-server"],
      "env": {
        "WEBCITE_API_KEY": "webcite_your_api_key_here"
      }
    }
  }
}
```

### Zed

Add to `~/.config/zed/settings.json`:

```json
{
  "context_servers": {
    "webcite": {
      "command": {
        "path": "npx",
        "args": ["-y", "webcite-mcp-server"]
      },
      "env": {
        "WEBCITE_API_KEY": "webcite_your_api_key_here"
      }
    }
  }
}
```

### Generic / Direct Usage

```bash
# Install globally
npm install -g webcite-mcp-server

# Run with API key
WEBCITE_API_KEY=webcite_xxx webcite-mcp-server

# Or with npx (no install)
WEBCITE_API_KEY=webcite_xxx npx webcite-mcp-server
```

## Usage Examples

### Verify a Claim

```
User: Verify this claim: "The Great Wall of China is visible from space"

# Fact Check: "The Great Wall of China is visible from space"

## Verdict: CONTRADICTED
Confidence: 92%
Summary: Multiple authoritative sources confirm this is a common misconception.

Source Breakdown:
- Supporting: 0
- Contradicting: 4
- Neutral: 1

## Sources

1. NASA - Great Wall of China
   URL: https://www.nasa.gov/...
   Stance: contradicts (95% confidence)
   Credibility: 98/100
   Analysis: NASA explicitly states the wall is not visible from low Earth orbit...
```

### Verify with Thread Context

Use `thread_id` to group related verifications in a session:

```
User: Verify "Einstein won the Nobel Prize for relativity" with thread_id "research-session-1"

# The thread_id links this verification to others in the same session,
# so you can later retrieve all related fact-checks together.
```

### Stream a Complex Verification

Use `verify_claim_stream` for complex or multi-part claims that may take longer to process:

```
User: Stream-verify "The iPhone was released in 2007, was the first smartphone,
      and was designed by Steve Wozniak"

# The streaming tool collects intermediate results (sub-claim decomposition,
# per-claim verification) and returns the assembled result.
```

### Search for Sources

```
User: Search for sources about "quantum computing breakthroughs 2024"

# Search Results: "quantum computing breakthroughs 2024"

Found 8 sources:

1. Nature - Quantum Error Correction Milestone
   URL: https://nature.com/...
   Credibility: 95/100
   Snippet: "Researchers achieved a significant breakthrough in..."
```

### Upload a Document

```
User: Upload my research paper for verification context

# File Uploaded Successfully

File ID: f_abc123
Filename: research-paper.pdf
Type: application/pdf
Size: 245832 bytes
```

### Check Every Citation in a Draft at Once

```
User: Check every quote in this draft against its source

# Batch Verification: 12 item(s)

**Grounded:** 10/12

1. ✓ "Revenue grew 40% in FY2024."
   Binding: grounded (normalized, score 0.97)
   Matched: "in FY2024 revenue grew 40%"
   Verification: verified | layer bindback | confidence 92
   Feedback token: ft_abc123

7. ✗ "Headcount doubled."
   Binding: not grounded (unbound, score 0.21)
   Verification: unverified | layer none | confidence 10 | review: no passage matched
```

Reject a wrong result with `verify_feedback` using its token — corrections accumulate.

### Read the Numbers Out of a Model

```
User: Upload this financial model and tell me if the numbers hold up

# Document Analysis

**Category:** financials | **Covers:** p&l, cap table

**Review:** ⚠ needs review
- Recomputed gross_margin does not match the stated value.

## Conflicts (1)

1. **arr** — delta 500000
   - 4500000 currency from model.xlsx (sheet P&L B4) [rule read]
   - 5000000 currency from deck.pdf (p.7) [model read]
   Ask: Which ARR is current — the deck or the model?

## Recomputations (1)

1. ✗ **gross_margin** — computed 58 percent, stated 62 percent
   - revenue = 1000 from model.xlsx (sheet P&L B4) [rule read]
```

`extract_figures` returns the same figures on their own; `analyze_conflicts` runs the
check over figures from your own pipeline.

### Review Past Verifications

```
User: Show my recent fact-checks

# Your Verification History

Page 1 of 3 (28 total)

1. The Earth is 4.5 billion years old
   ID: abc123...
   Date: Jan 30, 2025

2. Coffee causes cancer
   ID: def456...
   Date: Jan 29, 2025
```

## Tool Details

### verify_claim

Full fact verification with optional stance analysis and verdict generation.

**Parameters:**
- `claim` (required): The factual claim to verify
- `thread_id` (optional): Thread ID to group related verifications in a session
- `include_stance` (optional, default: true): Include stance analysis per source (+1 credit)
- `include_verdict` (optional, default: true): Generate overall verdict (+1 credit)
- `decompose_claim` (optional, default: false): Break complex claims into sub-claims

**Credit Cost:**
- Base search: 2 credits
- With stance: +1 credit
- With verdict: +1 credit
- Full verification: 4 credits

### verify_claim_stream

Streaming verification for complex or long-running claims. Uses the SSE streaming endpoint to avoid HTTP timeouts and capture intermediate results (sub-claim decomposition, per-claim progress). Returns the same formatted output as `verify_claim`.

Prefer this over `verify_claim` when:
- The claim is complex and may take a long time to verify
- You want intermediate progress data (sub-claim decomposition, per-claim results)
- You want to avoid HTTP timeouts on long-running verifications

**Parameters:**
- `claim` (required): The factual claim to verify
- `thread_id` (optional): Thread ID to group related verifications in a session
- `include_stance` (optional, default: true): Include stance analysis per source
- `include_verdict` (optional, default: true): Generate overall verdict
- `decompose_claim` (optional, default: false): Break complex claims into sub-claims

**Credit Cost:** Same as `verify_claim` (2-4 credits)

### search_sources

Quick citation search without analysis - returns raw sources.

**Parameters:**
- `query` (required): Search query or claim
- `limit` (optional, default: 10): Max sources to return (1-20)

**Credit Cost:** 2 credits

### list_citations

List your past verification results.

**Parameters:**
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 10): Results per page (max 50)
- `thread_id` (optional): Filter by conversation thread

**Credit Cost:** 1

### get_citation

Get full details of a specific verification.

**Parameters:**
- `citation_id` (required): The citation ID to retrieve

**Credit Cost:** 1

### upload_file

Upload a PDF, scan, image, spreadsheet or office file to Webcite and get an asset_id for extraction or review. Returns a file ID usable as `asset_id` everywhere below.

**Parameters:**
- `file_path` (required): Absolute path to the file to upload

**Credit Cost:** 1

### get_source_preview

Resolve a citation back to its exact source and render it, so you can show the evidence behind a claim.

- **Web** (`url`): returns a text-fragment deep link (`url#:~:text=quote`).
- **Document** (`asset_id`): returns the cited page's extracted text and an `asset_url#page=N` link. Spreadsheets return the sheet grid.

Every preview reports **bindBack** — whether the quote was found in the source and how it matched (exact / normalized / unbound). A quote that cannot be bound back is never reported as grounded.

**Parameters:**
- `url`: Web source URL (provide this OR `asset_id`)
- `asset_id`: Uploaded asset ID (provide this OR `url`); also accepts `asset://<id>`
- `page`: 1-based page (PDF) or sheet index (spreadsheet)
- `quote`: The cited quote to bind back and highlight

**Credit Cost:** 1

### verify_batch

Check many quotes against their sources in one call. Each item carries its own source: inline text, a URL, or an uploaded asset.

Per item you get back whether the quote is grounded, how it matched (exact / normalized / fuzzy / unbound), the best-matching passage and score even when unbound, a verification band, and a `feedback_token`. A fuzzy match is capped at `needs_review`, never verified.

**Parameters:**
- `items` (required): 1-200 items, each `{ id?, quote, source_text? | url? | asset_id?, page? }`

**Credit Cost:** 1 per item — the work is per item, so a 200-claim batch costs 200

### verify_feedback

Record a human verdict on a `verify_batch` result. The token carries the result summary, so token plus verdict is enough. Feedback is stored, so corrections accumulate.

**Parameters:**
- `token` (required): The `feedback_token` from a batch result
- `verdict` (required): `correct` | `incorrect` | `unsure`
- `note`: Optional note or correction

**Credit Cost:** 1

### analyze_conflicts

Verify numbers, not just text. Give figures you already extracted and the engine recomputes every derivable metric from its primitives, detects cross-document conflicts, flags jointly-impossible values, and returns a review flag with concrete reasons.

Deterministic — a conflict either exists or it does not, so this is a flag with reasons, not a probability.

**Parameters:**
- `figures` (required): `{ metric, value, unit, entity?, period?, provenance }[]`

**Credit Cost:** 1 (deterministic, no model calls, but still server compute)

### analyze_document

Document-in numeric analysis. Give an uploaded asset ID; the file is downloaded, its figures extracted, then recomputed and cross-checked. Returns figures plus conflicts, recomputations, a review flag and the document's category.

Spreadsheets are read deterministically with exact cell provenance. PDFs are read by a vision model (it never computes) — those are model reads, capped at `needs_review`.

**Parameters:**
- `asset_id` (required): Uploaded spreadsheet or PDF

**Credit Cost:** 3 — the document is downloaded, parsed and, for PDFs, read page by page by a vision model

### classify_document

Coarse **category** plus the fine multi-type **covers** a document holds (a bundled workbook covers several). Deterministic and model-free — works with no model configured.

**Parameters:**
- `asset_id` or `asset_url` (one required)
- `taxonomy`: `vc` (venture data-room, default) or `ma`

**Credit Cost:** 1

### document_gaps

The "usually also here" checklist for a category: each expected document type flagged present or absent. An item is present when any document matches it by filename, category, or covered type. Advisory — nothing blocks.

**Parameters:**
- `category` (required)
- `docs`: `{ filename?, label?, category?, covers? }[]` already filed in that category
- `taxonomy`: `vc` (default) or `ma`
- `stage`: `early` or `growth`

**Credit Cost:** 1

### extract_document

Extract supported documents into normalized text with provenance: whole-doc markdown, per-page/sheet units, and sheet names for spreadsheets. PDF, spreadsheets, DOCX, PPTX, HTML and text have reader paths; coverage and recognition vary by format. Unreadable or partial content must be treated as an explicit limitation, not as an empty successful extraction.

The readable text preview stops at 16,000 characters and lists source links beyond that limit. The full backend extraction, including page and sheet units and any lost-unit status, is returned in MCP `structuredContent`. If the client omits `structuredContent`, use the actual source version ID with `get_latest_representation` and `read_source_unit`, or use `extract_pages` when that ID is unavailable. An asset ID is not a source version ID. Check every unit before calling a review complete. If units are unreadable, report that gap rather than treating it as no claims.

**Parameters:**
- `asset_id` or `asset_url` (one required)

**Credit Cost:** 1

### extract_figures

Recognized financial metrics in a document as tagged, source-grounded figures: value normalized to its canonical unit, `metric`, `unit`, optional `entity`/`period`, a confidence `band`, whether it was confirmed against the cited cell (`bound`), and full `provenance`. Zero results do not mean the document contains no numbers.

Header scale (`$M`, `'000`), accounting negatives, period columns and unit declarations are all honoured, so a percentage is never mis-read as a currency. Feed the result straight into `analyze_conflicts`.

**Parameters:**
- `asset_id` or `asset_url` (one required)

**Credit Cost:** 2

### accuracy_report

The numeric engine's measured accuracy against its gold-set corpus: conflict detection rate and precision, and recompute correctness. Reproducible and gated on every build.

**Parameters:** none

**Credit Cost:** 1

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `WEBCITE_API_KEY` | Your Webcite API key (required) | - |
| `WEBCITE_API_URL` | API base URL. Must be `https://`; plain `http://` is accepted only for localhost | `https://api.webcite.co` |
| `WEBCITE_UPLOAD_ROOT` | Folder the local `upload_file` tool may read from. Paths outside it, including symlinks that resolve outside it, are refused; files over 100 MB are refused | The server's working directory |
| `WEBCITE_API_TIMEOUT_MS` | Headers and body timeout for each API request, in milliseconds (positive integer; invalid values fall back to the default with a warning) | `900000` (15 minutes) |

For new agent conversations using MongoDB checkpoints, configure your local SDK or self-hosted MCP server with the durable API base:

```bash
# WEBCITE_API_KEY must already be configured.
WEBCITE_API_URL=https://api.webcite.co/durable npx webcite-mcp-server
```

For development, use `https://devapi.webcite.co/durable`. Keep the same API base, authenticated owner and `thread_id` for every continuation. Existing conversations keep their original base; changing the base does not move their in-memory checkpoints. Saved review and job records are already durable, separately from agent checkpoints.

The public hosted MCP at `https://api.webcite.co/mcp` keeps its existing API base. `/durable` is an API base, not a hosted MCP connection URL. Self-hosted HTTP servers can also set the existing `apiBaseUrl` option when creating `createRemoteMcpApp`.

## Response Format

All verification results include:

- **Verdict**: Overall assessment (supported/contradicted/mixed/unverifiable)
- **Confidence**: 0-100% confidence score
- **Sources**: List of authoritative citations
- **Stance Analysis**: Per-source support/contradict assessment
- **Key Findings**: Important facts extracted from sources
- **Corrections**: When the claim contains inaccuracies

## Pricing

| Plan | Monthly Credits | Price |
|------|-----------------|-------|
| Free | 100, renewed every 30 days while credits remain; an account that uses all its credits upgrades to continue | $0 |
| Builder | 500 | $20/month |
| Enterprise | 10,000+ | [Contact Sales](https://webcite.co/#pricing) |

## Support

- Documentation: [webcite.co/api-docs/playground](https://webcite.co/api-docs/playground)
- Email: support@webcite.co

## License

MIT. See [LICENSE](LICENSE).
