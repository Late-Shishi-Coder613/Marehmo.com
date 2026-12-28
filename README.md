# MarehMo.com

Software and websites for bochurim, found by bochurim: **https://marehmo.com**

A free, non-profit list of programs, apps and sites that are useful to yeshiva bochurim, especially the geeky, hard-to-find ones. Zmanim, seforim, kosher and keypad phones, living with a filter, programming, עברית and Yiddish text, and more.

This repo is the code behind the site. The list itself isn't here: to add or fix an entry, use the **Suggest** page or the **Fix or add something** button on the site.

![The home page](docs/home.jpg)

<p>
<img src="docs/browse.jpg" alt="Searching for “siddur offline” on the Browse page" width="72%">
<img src="docs/entry-phone.jpg" alt="An entry page on a phone" width="24%">
</p>

## What it does

- Search that understands plain questions ("send a file without email"), in English, עברית and Yiddish, worked out in the browser. An optional local AI model improves the results.
- Filters for your devices, your web filter (does it work with Netfree, TAG and so on), languages, price and more.
- Likes, votes and "does it work with your filter" answers, kept only as totals.
- Works without internet if you turn it on: a service worker keeps a copy of the site (about 3 MB) and refreshes only what changed when you're back online.
- A backend for editing everything, which never runs on the public port.
- A public JSON API (`src/api.js`, documented at `/developers/`) and a command-line tool, [`cli/marehmocom.py`](cli/) (`mm`), with a full-screen mode. The API is off until the backend's "Public API on" switch is on.

## Privacy

- No accounts, no cookies, no third-party scripts or fonts.
- Visit counts only, on our own server (self-hosted [Rybbit](https://github.com/rybbit-io/rybbit), off unless `STATS_URL` and `STATS_SITE` are set; `src/stats.js`). Every page view gets a new random id, so views are never linked to a person. No search words. Visitors can switch it off on the privacy page; Global Privacy Control and Do Not Track are respected.
- IP addresses are never saved. The only place one is passed on is to the visit counter, for a rough location, and it doesn't store them.
- Settings and likes stay in your browser, and only if you say yes.
- Likes, votes and filter answers are stored as totals, never per person.
- Likes, messages and AI searches need a small proof-of-work puzzle instead of tracking anyone to stop abuse (`src/proof.js`).

Please keep it that way in any pull request.

## Running it

You need Docker, or Node 18+ for the site alone. There are no npm dependencies outside `ai/`.

```sh
echo 'ADMIN_PASSWORD=something-long' > .env
docker compose up -d --build
```

- `http://localhost:4614`: the public site
- `http://localhost:4613/admin/`: the backend (password from `.env`)

Both only listen on 127.0.0.1. Put a reverse proxy or tunnel in front of 4614 to publish the site. Never expose 4613 without strong access control in front of it.

A fresh copy starts with the starter data in `src/seed.js`. The live data is kept in `data/`, which is never committed.

Without Docker:

```sh
ADMIN_PASSWORD=something-long PUBLIC_PORT=4614 node src/server.js
```

### Settings

| Variable | What it does |
|---|---|
| `ADMIN_PASSWORD` | Password for the backend. Required. |
| `PORT` | Backend port. Default 4613. |
| `PUBLIC_PORT` | Public site port. Leave empty for the backend only. |
| `HOST` | Address to listen on. Default 127.0.0.1. |
| `DATA_DIR` | Where the data lives. Default `data/`. |
| `GITHUB_TOKEN` | Optional. Raises GitHub's limit when fetching READMEs and download counts. |
| `AI_URL` | Optional. Address of the AI search container. |
| `ADMIN_HOST`, `CF_ACCESS_TEAM`, `CF_ACCESS_AUD` | Optional. Lets the backend be reached from outside, only through Cloudflare Access. Set all three or none. |

### AI search (optional)

`ai/` is a small container that finds entries by meaning, using `Xenova/multilingual-e5-small`. It has no internet access and never saves or logs searches. Put the model files in `ai/model/Xenova/multilingual-e5-small/`. Without it, the normal search works on its own.

## Code layout

| Folder | What's in it |
|---|---|
| `src/` | The server, the page renderer (`render.js`), data storage, the updater and everything else server-side. |
| `public/` | The browser script, styles, service worker and logo. |
| `admin/` | The backend's pages. |
| `ai/` | The optional AI search container. |
| `cli/` | The command-line tool (one Python file) and its pip packaging. |
| `offline/`, `tools/` | Packaging for a copy that runs on a computer with no internet. |
| `test/` | Tests. |

The same `routes()` in `src/render.js` serves the live site and builds static copies (`npm run build`), so the site can also run on any static host.

## Tests

```sh
npm test
```

## Contributing

Pull requests for the code are welcome.

- Keep it free of dependencies (outside `ai/`).
- Run `npm test` first.
- Don't add anything that tracks visitors.

To suggest a program or website, use the site rather than a pull request.

## License

The code is [MIT](LICENSE). The list itself (our write-ups) is CC BY 4.0 when taken through the API; READMEs shown on the site belong to their authors and keep their own licenses.
 To report a security problem, email admin@marehmo.com instead of opening an issue.
