# use-browser

CLI tool to launch and control real Chromium browser windows via CDP. Preserves login sessions, avoids bot detection, and runs locally without spawning headless instances.

## Install

```bash
cd cli-version
npm install
npm run build
npm link
npx playwright install chromium
```

## Usage

### Start a session

```bash
use-browser init --name "my-task" --description "filling out a form"
use-browser init --name "my-task" --profile "Default"   # reuse an existing Chrome profile's login state
```

### Navigate and interact

```bash
use-browser navigate --sessionId <id> --url https://example.com --snapshot
use-browser snapshot --sessionId <id>
use-browser snapshot --sessionId <id> -i              # interactive elements only
use-browser snapshot --sessionId <id> -c              # compact (strip empty structural nodes)
use-browser snapshot --sessionId <id> -d 3            # limit ARIA tree depth
use-browser snapshot --sessionId <id> -s "#main"      # scope to CSS selector
use-browser click --sessionId <id> --element 'link "More information..."'
use-browser type --sessionId <id> --element 'textbox "Search"' --text "hello"
use-browser hover --sessionId <id> --element 'button "Submit"'
use-browser select --sessionId <id> --element 'combobox "Country"' --value "Norway"
use-browser go-back --sessionId <id>
use-browser go-forward --sessionId <id>
use-browser press-key --sessionId <id> --key "Enter"
use-browser wait --sessionId <id> --time 2
use-browser console-logs --sessionId <id> --level error
use-browser screenshot --sessionId <id> --output ./result.png
use-browser eval --sessionId <id> --script "document.title"
use-browser find --sessionId <id> --by role --value button --name "Submit" --action click
use-browser find --sessionId <id> --by label --value "Email" --action fill --text "me@example.com"
```

### Manage sessions

```bash
use-browser sessions list
use-browser sessions list --active-only
use-browser sessions close --sessionId <id>
use-browser sessions close --sessionId <id> --force   # force-kill by PID
use-browser sessions close-all                        # close all sessions
use-browser sessions close-all --force                # force-kill all
```

### JSON output (for scripting)

Every command supports `--json`:

```bash
SESSION=$(use-browser init --json | jq -r '.id')
use-browser navigate --sessionId "$SESSION" --url https://example.com
use-browser screenshot --sessionId "$SESSION" --json | jq -r '.base64' | base64 -d > screen.png
```

## Development

```bash
npm run build       # compile
npm run watch       # live rebuild
npm run typecheck   # type-check only
npm test            # unit tests
npm run test:e2e    # e2e tests (requires built binary)
```

## Exit codes

| Code | Meaning |
|------|---------|
| 0    | Success |
| 1    | User error (bad args, session not found) |
| 2    | Tool error (browser crash, timeout, Chromium not installed) |
