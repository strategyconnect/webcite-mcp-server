---
name: webcite-research
description: "Use when a question has to be researched on the web with a source for every value: a list of companies, rounds, filings or events, a table in your own JSON shape, or a cited written answer. Submits a Webcite research task over REST, waits by event stream or signed webhook, caps credits, pages rows and handles errors. Triggers: research this, find all, build a cited list, fill this schema from the web."
license: MIT
compatibility: Needs a Webcite API key in WEBCITE_API_KEY and HTTPS access to https://api.webcite.co.
---

# Research with Webcite

A research task takes a question and returns an answer whose values are cited. Research tasks are REST only: the Webcite MCP server has no research tool.

## Authentication

- Send the key in the `x-api-key` header. Create a key at https://webcite.co/api-keys (sign-in required) and read it from `WEBCITE_API_KEY`.
- Never ask the user to paste an API key into the conversation.

## 1. Price it (free)

`POST /api/v1/research/estimate` runs no research. It returns the expected `credits`, a `range` (`low`, `high`), the `cap` and the `basis`.

```bash
curl -s https://api.webcite.co/api/v1/research/estimate \
  -H "x-api-key: $WEBCITE_API_KEY" -H 'content-type: application/json' \
  -d '{"kind": "task", "question": "Which European fintechs raised a Series B in 2026?", "max_rows": 50, "max_credits": 100}'
```

## 2. Submit

`POST /api/v1/research/tasks`. Only `question` is required (up to 2,000 characters). Unknown fields are a 400.

```bash
cat > task.json <<'JSON'
{
  "question": "Which European fintechs raised a Series B in 2026?",
  "json_schema": {
    "type": "object",
    "properties": {
      "rows": {
        "type": "array",
        "items": {
          "type": "object",
          "x-key-columns": ["company", "round"],
          "properties": {
            "company": {"type": "string"},
            "round": {"type": "string"},
            "amount_usd": {"type": "number"},
            "announced": {"type": "string", "description": "Date as YYYY-MM-DD"}
          }
        }
      }
    }
  },
  "max_rows": 50,
  "max_credits": 100,
  "idempotency_key": "series-b-2026-run-1",
  "metadata": {"job": "series-b-2026"}
}
JSON
curl -s https://api.webcite.co/api/v1/research/tasks \
  -H "x-api-key: $WEBCITE_API_KEY" -H 'content-type: application/json' \
  --data-binary @task.json
```

The response is the task: `task_id`, `status` (`running`, `completed` or `partial`), `answer`, `citations`, `usage`. A research task returns at once by default; `wait_ms` (0 to 300000) makes the request wait for the result first.

| Field | Meaning |
| --- | --- |
| `json_schema` | Shape of the answer. Without it the answer is `markdown` with `[n]` markers into `citations`. |
| `max_rows` | Most rows each top-level list returns: 1 to 1,000, default 15. |
| `max_credits` | Hard credit cap: default 50 (20 with `mode: "coverage"`), at most 2,000. `max_cost` is another name for it. |
| `mode` | `fast` (same as omitting it), `standard`, `coverage` or `deep`. |
| `idempotency_key` | Makes a retry safe, up to 255 characters. |
| `metadata` | Up to 16 string pairs (keys up to 64, values up to 512 characters), echoed in the `task.completed` webhook. |

### Schema rules

- The root is an object. Leaves are `string`, `number`, `integer` or `boolean`; a property without `type` is a string, and an array without `items` is a list of strings.
- `$ref`, `oneOf`, `anyOf`, `allOf`, `not` and `patternProperties` are rejected. At most 60 leaves and 6 levels.
- A value is filled only when a cited passage supports it.

### Key columns

`x-key-columns` goes on the `items` object of the `rows` list and names, in order, the scalar properties that identify a row. Here two rows merge only when both `company` and `round` agree, so a company with two rounds keeps two rows.

- A name that is not a scalar property of the row is skipped. If no name is left, rows are handled as without the key.
- A row lacking any key value is kept as its own row.
- Without `x-key-columns`, a row whose first property is an unsupported scalar is left out, so put the naming property first.

### Idempotency

Set `idempotency_key` on every submit. If the request fails or times out, send exactly the same body with the same key: you get the task the first request started, not a second one. A key is kept 24 hours.

- The same key with any other change, `metadata` included, is a 409 `IDEMPOTENCY_KEY_REUSED`. Use a new key for a new task.
- 409 `IDEMPOTENCY_KEY_IN_PROGRESS` means the first request is still starting. Wait a few seconds and send it again.

### Credits and caps

A task is charged its measured research cost at 25 credits per US dollar, never more than its cap. Estimates, task reads and the event stream cost 0.

- At the cap the research stops with status `partial` and keeps what it found. That is a result, not an error.
- If the balance is below the cap but at least 1 credit, the run starts with the balance as its cap. Below that the submit is a 400.
- Sending `max_credits` and `max_cost` with different values is a 400. `usage.credits` is what the run cost.

## 3. Wait

Pick one. Poll no faster than every few seconds; the stream and the webhook need no polling.

### Event stream

```bash
curl -sN https://api.webcite.co/api/v1/research/tasks/$TASK_ID/events -H "x-api-key: $WEBCITE_API_KEY"
```

Server-sent events:

- `task`: `task_id`, `kind`, `status`.
- `result`: one per gated result as it lands. For research: `kind` is `citation`, with `value` and `citation`.
- `completed`: the ended task (`completed` or `partial`) with its first page of rows. Then the stream closes.
- `ping`: keeps an idle stream open.

If the connection drops, connect again. The new stream sends the results held so far again, so deduplicate by event `id`.

### Poll

`GET /api/v1/research/tasks/{id}` until `status` is `completed` or `partial`. While `running` it returns what has been found so far, and rows can still change.

### Signed webhook

Register an endpoint once. The URL must be public `https` on the default port; redirects are not followed.

```bash
curl -s https://api.webcite.co/api/v1/webhooks \
  -H "x-api-key: $WEBCITE_API_KEY" -H 'content-type: application/json' \
  -d '{"name": "research", "url": "https://example.com/webcite", "events": ["task.completed"]}'
```

The 201 response holds `secret` (`whsec_...`) this one time: store it where your receiver reads secrets. `POST /api/v1/webhooks/{id}/rotate-secret` returns a new one, and `POST /api/v1/webhooks/{id}/test` sends a `webhook.test` event.

Each delivery is a JSON `{id, type, occurred_at, data}`. For `task.completed`, `data` has `task_id`, `kind`, `status`, `created_at`, `completed_at`, `usage.credits`, `metadata` and, when you sent one, `idempotency_key`. It has no answer: read the task by `task_id`.

Verify `X-Webcite-Signature` over the raw body bytes before parsing them:

```python
import hashlib, hmac, time

def verify(secret: str, timestamp: str, signature: str, raw_body: bytes, tolerance: int = 300) -> bool:
    """timestamp and signature are the X-Webcite-Timestamp and X-Webcite-Signature headers."""
    digest = hmac.new(secret.encode(), timestamp.encode() + b"." + raw_body, hashlib.sha256).hexdigest()
    return abs(time.time() - int(timestamp)) <= tolerance and hmac.compare_digest(f"v1={digest}", signature)
```

- Answer 2xx within 5 seconds and do the work afterwards. Otherwise the delivery is retried after 1, 4, 16, 64 and 256 minutes, 6 attempts in all.
- A retry carries the same event `id`: deduplicate by it.
- After 20 failures in a row the endpoint is disabled. `PATCH /api/v1/webhooks/{id}` with `{"status": "active"}` turns it on again.
- `GET /api/v1/webhooks/{id}/deliveries` shows what was sent and why it failed.

## 4. Read all the rows

A response holds the first 100 rows of each list that is inside no other list, with `page`: `offset`, `limit`, `total`, `lists` (JSON pointers of the paged lists) and `next_offset`. Read on with `GET /api/v1/research/tasks/{id}?offset={next_offset}&limit=250` (`limit` 1 to 250).

- Follow `next_offset` only while it is a number. It is `null` on the last page, and absent while the task runs or when `result_stored` is `false`.
- A list inside a row is not paged; it holds at most 50 items.
- `citations[].path` counts rows from the start of its page. When you join pages, add the rows you already hold. A citation outside the lists is on every page.
- A page can be shorter than `limit` when a person in it has opted out, so count the rows you hold and do not compute offsets yourself.

```python
import json, os, urllib.request

def get(task_id: str, offset: int = 0) -> dict:
    url = f"https://api.webcite.co/api/v1/research/tasks/{task_id}?offset={offset}&limit=250"
    request = urllib.request.Request(url, headers={"x-api-key": os.environ["WEBCITE_API_KEY"]})
    with urllib.request.urlopen(request) as response:
        return json.load(response)

def rows_at(answer: dict, pointer: str) -> list:
    node = answer
    for token in pointer[1:].split("/"):
        node = node.get(token.replace("~1", "/").replace("~0", "~"), [])
    return node

def read_all(task_id: str) -> dict:
    """The whole answer of an ended task: every list joined, citation paths renumbered."""
    task = get(task_id)
    page = task.get("page")
    while page and isinstance(page.get("next_offset"), int):
        more = get(task_id, page["next_offset"])
        for pointer in page["lists"]:
            held = len(rows_at(task["answer"], pointer))
            for citation in more["citations"]:
                if citation["path"].startswith(pointer + "/"):
                    row, slash, rest = citation["path"][len(pointer) + 1:].partition("/")
                    task["citations"].append({**citation, "path": f"{pointer}/{int(row) + held}{slash}{rest}"})
            rows_at(task["answer"], pointer).extend(rows_at(more["answer"], pointer))
        page = task["page"] = more["page"]
    return task
```

Each citation has `path` (the value it supports), `source_url`, `passage`, `check`, `source_type` and `as_of`. `check` is `verified` when a verifier judged the passage, `passage_matched` when the passage was found on the page, and `null` when a `standard` mode row rests on its generator's citation. Quote `source_url` and `passage` as returned; never invent a source.

To find an earlier task, `GET /api/v1/research/tasks?limit=20` lists them newest first (`limit` 1 to 100). Pass `next_cursor` as `cursor` for the next page.

## Errors

| Status | Cause | Do |
| --- | --- | --- |
| 400 | Invalid or unknown field, unsupported schema, two different caps, not enough credits, `offset` or `limit` out of range | Fix the request from `message`; do not repeat it unchanged |
| 401 | Missing or wrong key | Check `WEBCITE_API_KEY`; the body names the header and the key page |
| 404 | No such task or webhook for this account | Check the id and the key |
| 409 | `IDEMPOTENCY_KEY_REUSED` or `IDEMPOTENCY_KEY_IN_PROGRESS` | See Idempotency |
| 429 | Rate limit | Wait the `Retry-After` seconds, then retry |
| 503 | Temporarily unavailable, or `WEBHOOKS_UNAVAILABLE` | Retry later with the same key; for webhooks, poll or stream instead |

Error bodies carry `message`; 409 and `WEBHOOKS_UNAVAILABLE` also carry `code`.

More: https://webcite.co/llms.txt
