<div align="center">

# grok-i18n

**Translate JSON locale files with Grok. Keys, structure and placeholders stay intact.**

[![CI](https://github.com/myn4ki/grok-i18n/actions/workflows/ci.yml/badge.svg)](https://github.com/myn4ki/grok-i18n/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org)
[![Dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](package.json)
[![Powered by Grok](https://img.shields.io/badge/powered%20by-Grok-000000.svg)](https://x.ai/api)

[Features](#features) ·
[Installation](#installation) ·
[Usage](#usage) ·
[How it works](#how-it-works) ·
[FAQ](#faq) ·
[Contributing](#contributing)

</div>

---

```console
$ grok-i18n locales/en.json --to vi,ja
  vi: batch 1/1 (24 strings)
✓ vi: 24 translated → locales/vi.json
  ja: batch 1/1 (24 strings)
✓ ja: 24 translated → locales/ja.json
```

| `en.json` | `vi.json` |
|---|---|
| `"greeting": "Hello, {name}!"` | `"greeting": "Xin chào, {name}!"` |
| `"cart.items": "You have {{count}} items"` | `"cart.items": "Bạn có {{count}} sản phẩm"` |
| `"terms": "I agree to the <a href=\"/tos\">terms</a>"` | `"terms": "Tôi đồng ý với <a href=\"/tos\">điều khoản</a>"` |

## Features

- 🧩 **Structure preserved.** Nested objects, arrays and non-string values come out exactly as in the source.
- 🛡️ **Placeholder safety.** `{name}`, `{{count}}`, `%s`, `%1$d`, `${value}` and HTML tags are checked after every translation. A string that breaks one is retried, then kept in the source language and reported.
- ⚡ **Incremental.** Only missing keys are translated, so manual fixes in the target files are never overwritten. Use `--force` to redo everything.
- 🌏 **Many languages in one run.** `--to vi,ja,ko,fr,de`
- 🎯 **Context-aware.** `--context "banking app for seniors"` steers word choice and tone.
- 🧪 **Dry run.** See what would change before spending tokens.
- 📦 **Zero dependencies.** Node.js 20+ only.

## Installation

```bash
npm install -g github:myn4ki/grok-i18n
```

Create an API key in the [xAI console](https://console.x.ai) and expose it:

```bash
export XAI_API_KEY="xai-..."          # macOS / Linux
$env:XAI_API_KEY = "xai-..."          # Windows PowerShell
```

## Usage

```bash
# Translate into Vietnamese and Japanese next to the source file
grok-i18n locales/en.json --to vi,ja

# Folder-per-language layouts
grok-i18n src/i18n/en/common.json --to de,fr --out "src/i18n/{lang}/common.json"

# Better wording with app context
grok-i18n en.json --to vi --context "Mobile banking app. Formal, polite tone."

# Preview only
grok-i18n en.json --to vi,ja,ko --dry-run
```

### Options

| Option | Default | Description |
|---|---|---|
| `-t, --to <langs>` | *(required)* | Target languages, comma-separated or repeated |
| `--from <lang>` | `auto` | Source language |
| `-o, --out <pattern>` | `<source dir>/<lang>.json` | Output path, with `{lang}` replaced |
| `-c, --context <text>` | | Describe your product for better translations |
| `-b, --batch <n>` | `40` | Strings per API request |
| `--force` | `false` | Re-translate all keys |
| `--dry-run` | `false` | Report pending strings without calling the API |
| `-m, --model <id>` | `grok-4.7` | Grok model (or set `GROK_MODEL`) |

### In CI

Keep translations in sync on every push to `main`:

```yaml
- run: npm install -g github:myn4ki/grok-i18n
- run: grok-i18n locales/en.json --to vi,ja,fr
  env:
    XAI_API_KEY: ${{ secrets.XAI_API_KEY }}
- uses: peter-evans/create-pull-request@v7
  with:
    title: "i18n: update translations"
```

## How it works

1. **Flatten.** Every string in the source JSON is collected with its path.
2. **Diff.** Strings already present in the target file are skipped, unless `--force` is set.
3. **Translate.** Pending strings are sent in batches to the xAI **Responses API** as numbered
   JSON, so Grok never sees or rewrites your keys.
4. **Validate.** Each reply is parsed, and every string's placeholders are compared to the source. Failures are retried once.
5. **Rebuild.** The target file is written following the source's key order and structure.

## FAQ

<details>
<summary><b>Which file formats are supported?</b></summary>

JSON locale files as used by i18next, react-intl, vue-i18n, next-intl, Flutter ARB (JSON) and similar tools.
</details>

<details>
<summary><b>Will it overwrite my manual corrections?</b></summary>

No. Existing strings in the target file are kept. Only missing keys are translated unless you pass `--force`.
</details>

<details>
<summary><b>What is sent to the API?</b></summary>

Only the string values that need translating, plus your optional `--context`. Keys and file paths are not sent.
</details>

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our
[Code of Conduct](CODE_OF_CONDUCT.md) before opening a pull request.
Security issues: see [SECURITY.md](SECURITY.md).

## License

Released under the [MIT License](LICENSE).
