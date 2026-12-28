# marehmocom: MarehMo.com from the command line

Search, browse and read [MarehMo.com](https://marehmo.com) (software and websites for bochurim) in a terminal. Like things, say whether they work with your filter, vote on ideas and send us a message. One Python file, nothing else to install, Python 3.8 or newer, on Windows, Linux and Mac.

```sh
python3 marehmocom.py            # full-screen mode (numbered menus on Windows)
python3 marehmocom.py search hebrew keyboard
```

Installed with pip, the same program is `mm` (or `marehmocom`, if `mm` is taken on your computer, as in an Android build shell):

```sh
mm search zmanim on a flip phone     # the site's own search
mm ask "something to learn with on a kosher phone"   # AI search, by meaning
mm show zmanimgo                     # everything about one entry
mm readme tt9                        # its README, when the site may show it
mm list --cat phones --sort new      # mm cats for the categories
mm like zmanimgo                     # --undo takes it back
mm works chinook netfree yes         # does it work with your filter?
mm ideas / mm vote rss               # the ideas board
mm fix zmanimgo / mm suggest / mm contact
mm sync                              # keep a copy for no internet; then it works offline
mm settings rtl off                  # if your terminal already shows Hebrew the right way
mm --json search sefaria             # JSON for scripts
mm forget                            # delete everything it keeps
```

## Privacy

- Nothing is kept on your computer until you say yes. Then it's a small folder, `~/.marehmo` (settings, what you liked, the offline copy), and `mm forget` deletes it.
- Asked once, and only if you said yes to that folder: whether it may tell us which commands get used (like "search", or which entry you opened). Never what you search for, nothing about you, and a new random id each time, so one use can't be linked to the next. `mm settings count off` stops it.
- Messages are anonymous. To get an answer, email admin@marehmo.com.

It uses the site's public API; see https://marehmo.com/developers/.

MIT license.
