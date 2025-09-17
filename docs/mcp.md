# siteless over MCP

siteless ships a [Model Context Protocol](https://modelcontextprotocol.io) server, so Claude Code,
Claude Desktop, Cursor or any MCP client can find leads for you in conversation: "find plumbers
around Montreal with no website" becomes a priced plan, a run, and a ranked list with the reasons
behind each lead.

The tools call the same service functions as the HTTP API and write to the same Postgres, so a
run started from Claude shows up live in the web app, and the same spend caps apply.

## Before you start

The MCP server plans runs and reads them back; the **worker** executes them. Start the stack
first, from the repository root:

```sh
make db    # Postgres in Docker on 127.0.0.1:5432
make dev   # migrations, the API and the worker
```

Without keys siteless plans for free and searches OpenStreetMap, spending nothing. With
`DEMO_MODE=true` it replays recorded searches instead. Settings come from the repository's `.env`, as for the API.

## Tools

| Tool | Arguments | Returns |
| --- | --- | --- |
| `plan_leads` | `niche` (e.g. `"plumber"`), `region` (e.g. `"Montreal"`) | `plan_id`, mode (`demo` or `live`), sub-niches, cities, every query, the cost `estimate` (queries, credits, USD) and the server cap. **Spends no search credits.** |
| `find_leads` | `plan_id`, `max_usd` (a positive number) | `run_id` and status `queued`. Refused when the estimate is above `max_usd` or above the server's `RUN_MAX_USD`. Poll `get_run` until the status is `done`, `failed`, `cancelled` or `capped`; on anything but `done`, report the `error` and the leads found so far. |
| `get_run` | `run_id` | Status, error, progress (queries done and total, leads, how many have no website or only a social page), cost so far, and the 10 best leads: place id, name, presence, score, reasons, phone, city. |
| `export_run` | `run_id`, `format` (`csv`, `hubspot` or `json`; default `csv`) | The export as text, plus a `download_url` on the API. Exports over 50,000 characters return only the `download_url`, to keep them out of the conversation. |
| `get_pipeline` | optional `list_name` (any case), `presence` (`none`, `social_only`, or `any` to include places with a website; leads only by default), `q` (text in the name, city or address) | Where the places in your CRM stand (D26): every status (`new`, `contacted`, `meeting`, `won`, `lost`) with its count and up to 10 places: id, name, city, presence, score, phone, follow-up date. Soonest follow-up first, then best score. An unknown list name is an error that names the lists there are. |
| `add_to_list` | `list_name` (1 to 80 characters), `place_ids` (1 to 500, from `get_run` or `get_pipeline`) | The list's id and name, whether it was `created` (no list had that name in any case), the ids `added`, those `already_on_list`, and the new `place_count`. Unknown place ids are an error naming them, and nothing is added. |
| `draft_pitch` | `place_id`, `channel` (`email`, the default, or `call`), `language` (optional code such as `fr`) | An email (`subject`, `body`) or a call (`body` is the opener, plus three `talking_points`), written only from the facts siteless holds about the place. The `drafter` is `template` (free, the default) or `llm` (with `PITCH_DRAFTER` and `LLM_API_KEY`); `notes` explain a language or template fallback. It replaces the place's previous pitch for that channel and is logged in its activity. siteless never sends it. A place with its own website is refused. |

The server's instructions and the tool descriptions tell the model to call `plan_leads` first,
show you the estimate, and call `find_leads` only once you agree.

## Connect a client

All examples assume the repository is at `/path/to/siteless`; replace it with yours.

<details>
<summary><strong>Claude Code</strong></summary>

```sh
claude mcp add siteless -- uv run --directory /path/to/siteless/apps/api siteless mcp
```

Check it with `claude mcp list`, then ask: "Find hair salons in Laval with no website."

</details>

<details>
<summary><strong>Claude Desktop</strong></summary>

Edit `claude_desktop_config.json` (Settings, Developer, Edit Config) and restart Claude Desktop:

```json
{
  "mcpServers": {
    "siteless": {
      "command": "uv",
      "args": ["run", "--directory", "/path/to/siteless/apps/api", "siteless", "mcp"]
    }
  }
}
```

Claude Desktop does not inherit your shell's `PATH`; if it cannot find `uv`, use its absolute
path (`which uv`).

</details>

<details>
<summary><strong>Cursor</strong></summary>

Add to `.cursor/mcp.json` in your project, or `~/.cursor/mcp.json` for every project:

```json
{
  "mcpServers": {
    "siteless": {
      "command": "uv",
      "args": ["run", "--directory", "/path/to/siteless/apps/api", "siteless", "mcp"]
    }
  }
}
```

</details>

## HTTP mode

stdio is the default and needs no token: the client starts the server as a child process. To
share one server, or reach it from another machine, serve Streamable HTTP instead:

```sh
cd apps/api
API_TOKEN="$(openssl rand -hex 32)" uv run siteless mcp --http --port 8001
```

The endpoint is `http://127.0.0.1:8001/mcp` (the host is `API_HOST`, the port `--port`, default
8001). HTTP mode refuses to start without `API_TOKEN`, and every request must carry it as
`Authorization: Bearer <API_TOKEN>`; anything else gets a 401. On localhost the SDK's DNS
rebinding protection is on.

`export_run` builds its `download_url` from `API_HOST` and `API_PORT`. When clients reach the API
another way (`API_HOST=0.0.0.0`, a proxy or a domain), set `API_PUBLIC_URL` to the address they
use, such as `https://leads.example.com`. With a wildcard `API_HOST` and no `API_PUBLIC_URL`,
`download_url` is null.

```sh
claude mcp add --transport http siteless http://127.0.0.1:8001/mcp \
  --header "Authorization: Bearer $API_TOKEN"
```

Cursor and other clients take the URL and the header:

```json
{
  "mcpServers": {
    "siteless": {
      "url": "http://127.0.0.1:8001/mcp",
      "headers": { "Authorization": "Bearer <API_TOKEN>" }
    }
  }
}
```

## Safety

- **Plan first.** `plan_leads` costs no search credits; only `find_leads` spends, and only a
  plan that was priced can be run.
- **Two caps.** `find_leads` refuses a plan whose estimate is above the `max_usd` you agreed to,
  and a live plan above `RUN_MAX_USD` (default $1.00). While running, the worker stops a run
  before any query that would pass `RUN_MAX_USD` and ends it as `capped`.
- **Free runs spend nothing.** OpenStreetMap runs are free; `DEMO_MODE=true` replays recorded
  searches.
- **Secrets stay on the server.** No tool returns keys; HTTP mode requires the token.
