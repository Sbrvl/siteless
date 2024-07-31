# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub's private vulnerability reporting](https://github.com/Sbrvl/siteless/security/advisories/new),
not in a public issue. Include the version or commit, the steps to reproduce, and the impact you
expect. You will get an acknowledgement within a week.

## Supported versions

Only the latest commit on `main` receives fixes.

## How siteless is meant to be run

- siteless is self-hosted. The API binds to `127.0.0.1` by default and refuses to listen on any
  other address unless `API_TOKEN` is set (at least 32 characters), or `API_PRIVATE_NETWORK=true`
  says it is on a private network. Docker Compose sets that inside its own network and publishes
  its ports on the host's loopback address only. The MCP server's HTTP mode always requires the
  token.
- API keys are read from the environment, held as secrets in memory and never logged or sent to
  the browser. The web app reaches the API through a same-origin proxy that adds the token on
  the server side.
- Every run is checked against `RUN_MAX_QUERIES` and `RUN_MAX_USD` in the worker before and
  during any paid call.
- siteless never fetches arbitrary URLs and never sends messages to the businesses it finds.
- CI scans `main` and every pull request (full history) for committed secrets with gitleaks.

If you expose siteless beyond your own machine, put the web app behind an authenticating reverse
proxy. See the [deploy guide](docs/deploy.md).
