---
name: webcite-research
description: "Use when a question has to be researched on the web with cited values: a list of companies, rounds, filings or events, a table in your own JSON shape, or a cited written answer. Submits a Webcite research task over REST, waits by event stream or signed webhook, caps credits, pages rows and handles errors. Triggers: research this, find all, build a cited list, fill this schema from the web."
license: MIT
compatibility: Needs a Webcite API key in WEBCITE_API_KEY and HTTPS access to https://api.webcite.co.
---

# Research with Webcite

A research task takes a question and returns an answer with a citation for each value. Research tasks are REST only: the Webcite MCP server has no research tool.

## Authentication

- Send the key in the `x-api-key` header. Create a key at https://webcite.co/api-keys (sign-in required) and read it from `WEBCITE_API_KEY`.
- The examples pipe the header into curl (`-H @-`), so the key never appears in a process list.
- Never ask the user to paste an API key into the conversation.

## 1. Price it (free)

`POST /api/v1/research/estimate` runs no research. It returns the expected `credits`, a `range` (`low`, `high`), the `cap` and the `basis`.

```bash
printf 'x-api-key: %s\n' "$WEBCITE_API_KEY" | curl -s https://api.webcite.co/api/v1/research/estimate \
  -H @- -H 'content-type: application/json' \
  -d '{"kind": "task", "question": "Which European fintechs raised a Series B in 2026?", "max_rows": 50, "max_credits": 100}'
```

## 2. Submit

`POST /api/v1/research/tasks`. Only `question` is required (up to 2,000 characters). Unknown fields are a 400. To be told by webhook when the task ends, register the endpoint first (see Signed webhook).

Write `task.json` once for each task you intend: it holds that task's idempotency key.

```bash
(
set -e
uuid=$(uuidgen)
[ -n "$uuid" ]
cat > task.json <<JSON
{
  "question": "Which European fintechs raised a Series B in 2026?",
  "json_schema": {
    "type": "object",
    "properties": {
      "rows": {
        "type": "array",
        "items": {
          "type": "object",
          "x-key-columns": ["company", "round", "announced"],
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
  "idempotency_key": "series-b-$uuid",
  "metadata": {"job": "series-b-2026"}
}
JSON
printf 'x-api-key: %s\n' "$WEBCITE_API_KEY" | curl -s https://api.webcite.co/api/v1/research/tasks \
  -H @- -H 'content-type: application/json' \
  --data-binary @task.json
)
```

If `uuidgen` fails, nothing is written or sent. To resend the same task, send the file again without rewriting it, within the limits under Idempotency:

```bash
printf 'x-api-key: %s\n' "$WEBCITE_API_KEY" | curl -s https://api.webcite.co/api/v1/research/tasks \
  -H @- -H 'content-type: application/json' \
  --data-binary @task.json
```

The response is the task: `task_id`, `status` (`running`, `completed` or `partial`), `answer`, `citations`, `usage`. A research task returns at once by default; `wait_ms` (0 to 300000) makes the request wait for the result first.

| Field | Meaning |
| --- | --- |
| `json_schema` | Shape of the answer. In `standard` mode a schema with a list returns one selected list as one table. Without it the answer is `markdown` with `[n]` markers into `citations`. |
| `max_rows` | Most rows each top-level list returns: 1 to 1,000, default 15. |
| `max_credits` | Hard credit cap: default 50 (20 with `mode: "coverage"`), at most 2,000. `max_cost` is another name for it. |
| `mode` | `fast` (same as omitting it), `standard`, `coverage` or `deep`. |
| `idempotency_key` | A resend returns the task already recorded under it (see Idempotency). Up to 255 characters. |
| `metadata` | Up to 16 string pairs (keys up to 64, values up to 512 characters), echoed in the `task.completed` webhook. |

### Schema rules

- The root is an object. Leaves are `string`, `number`, `integer` or `boolean`; a property without `type` is a string, and an array without `items` is a list of strings.
- `$ref`, `oneOf`, `anyOf`, `allOf`, `not` and `patternProperties` are rejected. At most 60 leaves and 6 levels.
- Values are cited. Each citation's `support` and `check` say how far to rely on it (see Citations).

### Key columns

`x-key-columns` goes on the `items` object of the `rows` list and names, in order, the scalar properties that identify a row. Here rows merge by key only when `company`, `round` and `announced` all agree, so two Series B announcements by one company on different dates stay two rows. Pick a column that tells one event from another. Keys compare values, not events: two events with the same key values merge, and one event that two sources date on different days stays two rows.

- A name that is not a scalar property of the row is skipped. If no name is left, rows are handled as without the key.
- A row lacking any key value is not merged by key. It is kept as its own row, unless the run confirms it is one row read twice.
- Without `x-key-columns`, a row whose first property is an unsupported scalar is left out, so put the naming property first. In `standard` mode this does not apply: the row stays with `support` `recalled`, and only a check on clearly off-topic rows can remove one.

### Idempotency

Give every intended task its own `idempotency_key` and keep it with the request. Save the returned `task_id`. Sending the same `task.json` again returns the first task once the service has recorded it under the key. That is not guaranteed: if the service stopped between starting the task and recording it, a resend more than a minute later starts a second, paid task.

So after a timeout, a dropped connection or a 5xx, resend only within a minute of the first send. When that minute has passed without a `task_id`, stop automatic retries. Find the task only by a verified `task.completed` webhook whose `data.idempotency_key` is yours. The task list shows neither the key nor the question, and a task that was never recorded sends no key, so finding nothing does not show that nothing started: leave the decision to send again to a person. A key is kept 24 hours; after that the same request can start a second, paid task.

- The same key with any other change, `metadata` included, is a 409 `IDEMPOTENCY_KEY_REUSED`. Use a new key for a new task.
- 409 `IDEMPOTENCY_KEY_IN_PROGRESS` means the first request has not recorded its task yet. Wait a few seconds and send it again, within that same minute.

### Credits and caps

A task is charged its measured research cost at 25 credits per US dollar, never more than its cap. A task that ends with no cited result costs 0, and so do estimates, task reads and the event stream.

- At the cap the research stops with status `partial` and keeps what it found. That is a result, not an error.
- If the balance is below the cap, the run starts with the balance as its cap. The submit is a 400 when the balance is below both the cap and 1 credit, so a `max_credits` under 1 is accepted when the balance covers it.
- Sending `max_credits` and `max_cost` with different values is a 400. `usage.credits` is what the run cost.

## 3. Wait

Pick one. Poll no faster than every few seconds; the stream and the webhook need no polling.

### Event stream

```bash
printf 'x-api-key: %s\n' "$WEBCITE_API_KEY" | curl -sN https://api.webcite.co/api/v1/research/tasks/$TASK_ID/events -H @-
```

Server-sent events:

- `task`: `task_id`, `kind`, `status`.
- `result`: one per gated result as it lands. For research: `kind` is `citation`, with `value` and `citation`.
- `completed`: the ended task (`completed` or `partial`) with its first page of rows. Then the stream closes.
- `ping`: keeps an idle stream open.

If the connection drops, connect again. The new stream sends the results held so far again: deduplicate `result` events by their `id` within one task. Always handle `completed`; the ids of the other events only count within one stream and repeat.

### Poll

`GET /api/v1/research/tasks/{id}` until `status` is `completed` or `partial`. While `running` it returns what has been found so far, and rows can still change.

### Signed webhook

Register an endpoint once, before you submit: an event is queued only for endpoints active when the task ends. The URL must be public `https` on the default port; redirects are not followed. The endpoint receives `task.completed` for every task of the account, so act on your task only when `data.task_id` matches it.

```bash
(
set -e
secret_file=$(mktemp "$HOME/.webcite-webhook.XXXXXX")
printf 'x-api-key: %s\n' "$WEBCITE_API_KEY" | curl -sS --fail https://api.webcite.co/api/v1/webhooks \
  -H @- -H 'content-type: application/json' \
  -d '{"name": "research", "url": "https://example.com/webcite", "events": ["task.completed"]}' \
  -o "$secret_file" -w '%{http_code}\n'
echo "$secret_file"
)
```

The 201 response holds `secret` (`whsec_...`) this one time, so the command writes it to a new file only you can read and prints just the status and the file's name. Move it to where your receiver reads secrets; never print it, since agent transcripts keep output. `POST /api/v1/webhooks/{id}/rotate-secret` returns a new one in its response: save that the same way, to a new `mktemp` file. `POST /api/v1/webhooks/{id}/test` sends a `webhook.test` event.

Each delivery is a JSON `{id, type, occurred_at, data}`. For `task.completed`, `data` has `task_id`, `kind`, `status`, `created_at`, `completed_at`, `usage.credits`, `metadata` and, when you sent one, `idempotency_key`. It has no answer: read the task by `task_id`.

Verify `X-Webcite-Signature` over the raw body bytes before parsing them:

```python
import hashlib, hmac, re, time
from typing import Optional

def verify(secret: str, timestamp: Optional[str], signature: Optional[str], raw_body: bytes, tolerance: int = 300) -> bool:
    """timestamp and signature are the X-Webcite-Timestamp and X-Webcite-Signature headers, None when absent."""
    if not signature or not re.fullmatch(r"[0-9]{1,12}", timestamp or ""):
        return False
    digest = hmac.new(secret.encode(), timestamp.encode() + b"." + raw_body, hashlib.sha256).hexdigest()
    fresh = abs(time.time() - int(timestamp)) <= tolerance
    return fresh and hmac.compare_digest(f"v1={digest}".encode(), signature.encode(errors="replace"))
```

- Save the verified event somewhere that survives a restart, then answer 2xx, within 5 seconds, and do the work afterwards. Otherwise the delivery is retried after 1, 4, 16, 64 and 256 minutes, 6 attempts in all. If no event arrives, poll.
- A retry carries the same event `id`: deduplicate by it.
- After 20 failures in a row the endpoint is disabled. `PATCH /api/v1/webhooks/{id}` with `{"status": "active"}` turns it on again.
- `GET /api/v1/webhooks/{id}/deliveries` shows what was sent and why it failed.

## 4. Read all the rows

A response holds the first 100 rows of each list that is inside no other list, with `page`: `offset`, `limit`, `total`, `lists` (JSON pointers of the paged lists) and `next_offset`. Read on with `GET /api/v1/research/tasks/{id}?offset={next_offset}&limit=250` (`limit` 1 to 250).

- Follow `next_offset` only while it is a number. It is `null` on the last page, and absent while the task runs or when `result_stored` is `false`.
- A list inside a row is not paged; it holds at most 50 items.
- `citations[].path` counts rows from the start of its page. When you join pages, add the rows you already hold. A citation outside the lists is on every page.
- A page can be shorter than `limit` when a person in it has opted out, so count the rows you hold and do not compute offsets yourself.
- When `result_stored` is `false` you may hold only part of the rows. Keep them, and read the same task again later: the task is not rerun or charged again.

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
    """The task with every list joined and citation paths renumbered. "complete" is False while the task runs or
    when the later rows cannot be read yet: keep what you have and read the same task again later."""
    task = get(task_id)
    page = task.pop("page", None)
    while page and isinstance(page.get("next_offset"), int):
        more = get(task_id, page["next_offset"])
        for pointer in page["lists"]:
            held = len(rows_at(task["answer"], pointer))
            for citation in more["citations"]:
                if citation["path"].startswith(pointer + "/"):
                    row, slash, rest = citation["path"][len(pointer) + 1:].partition("/")
                    task["citations"].append({**citation, "path": f"{pointer}/{int(row) + held}{slash}{rest}"})
            rows_at(task["answer"], pointer).extend(rows_at(more["answer"], pointer))
        page = more["page"]
    # A stopped task whose rows were not all stored can come with no page at all, so ask result_stored.
    task["complete"] = task["status"] != "running" and task.get("result_stored") is not False
    return task
```

### Citations

Each citation has `path` (the value it cites), `source_url`, `passage`, `check`, `source_type`, `as_of` and, on `standard` mode list rows, `evidence`. With `json_schema`, it also has `support`.

`support` is the status of the value at `path`, read by code from the citation. Report it with the value.

- `quoted`: the passage states the value, at the precision shown, as this field's. It says where the value was found, not that it is right.
- `cited`: `source_url` names a page, but the passage does not show the value is this field's. A figure counts only beside the field's name, so one in a table row without its header is `cited`. Report it as cited, not as quoted.
- `recalled`: the value has no source, and `source_url` and `passage` are empty. Report it as unsourced. Every filled value in a list has a citation, so none is left without a status.

Markdown `[n]` citations carry no `support`.


- `check` is `verified` when a verifier judged the passage, and `passage_matched` when the passage was found on the page. You can quote these passages as the source's words.
- `check` is also `null`, with no `evidence`, on a `recalled` value. It has no source, so report it as unsourced, never as cited.
- `check` is `null` (`evidence` is `provider_citation`) when the page could not be read or does not state the value, and the row rests on the citation the search model gave. Report it as cited but unchecked, never as a quotation from the page.

Keep `source_url` and `passage` as returned; never invent a source.

To find an earlier task, `GET /api/v1/research/tasks?limit=20` lists them newest first (`limit` 1 to 100). Pass `next_cursor` as `cursor` for the next page.

## Errors

| Status | Cause | Do |
| --- | --- | --- |
| 400 | Invalid or unknown field, unsupported schema, two different caps, not enough credits, `offset` or `limit` out of range | Fix the request from `message`; do not repeat it unchanged |
| 401 | Missing or wrong key | Check `WEBCITE_API_KEY`; the body names the header and the key page |
| 404 | No such task or webhook for this account | Check the id and the key |
| 409 | `IDEMPOTENCY_KEY_REUSED` or `IDEMPOTENCY_KEY_IN_PROGRESS` | See Idempotency |
| 429 | Rate limit | Wait the `Retry-After` seconds, then retry. A submit that follows an unclear earlier send keeps the one-minute limit under Idempotency: if the wait runs past it, stop |
| 503 | Temporarily unavailable, or `WEBHOOKS_UNAVAILABLE` | Retry later (a submit as Idempotency says); for webhooks, poll or stream instead |

Error bodies carry `message`; 409 and `WEBHOOKS_UNAVAILABLE` also carry `code`.

More: https://webcite.co/llms.txt
