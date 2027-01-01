# qinsong.me

[Website](https://qinsong.me/) · [Code](#code) · [Credits](CREDITS.md)

![A swarm of colored dots turns beside the words Song, The world I see](docs/song-en.gif)

I’m Qinsong. You can call me Song. I built this personal site together with **[OpenAI Codex](https://openai.com/codex/)**.

## Run locally

```sh
python -m http.server 4187 --bind 127.0.0.1 --directory web
```

Open [127.0.0.1:4187](http://127.0.0.1:4187/?lang=en).

## Code

The browser runs the modules in [web/](web/) directly. The [reader](web/notes/article.mjs) loads notes on demand. [Search](web/notes/note-search.mjs) and backlinks share a [passage index](tools/reading_index.py) built from published notes.

| Feature | Source |
| --- | --- |
| Navigation | [Routes](web/app.mjs) · [Menu](web/navigation.mjs) |
| Particles | [Scene](web/particles/scene.mjs) · [Swarmalators](web/particles/swarmalators.mjs) |
| Color picker | [Palette](web/theme/theme-picker.mjs) · [Colors](web/theme/theme-colors.mjs) |
| Notes | [Reader](web/notes/reader.mjs) · [Graph](web/notes/quartz-graph.mjs) · [Experiment](web/notes/thought-experiments.mjs) |
| Favorites | [Gallery](web/collections/collection.mjs) · [Swipe](web/collections/cover-swipe.mjs) · [Works](web/collections/works.mjs) |

<details>
<summary>Build notes from Markdown or an Obsidian vault</summary>

The static site above includes the published notes. To edit the [three examples](content/example/) locally, use Python 3.12, Node.js 24, npm 11 and Git. In a Python virtual environment, run these commands from the repository root. Run the first two only once.

```sh
python -m pip install -r requirements.txt
python -X utf8 tools/setup_quartz.py
python -X utf8 tools/preview.py --port 4188
```

The [local preview](http://127.0.0.1:4188/#about) watches for edits. The [exporter](tools/publish_notes.py) renders [selected notes](tools/note_selection.py) with Quartz and writes the index and articles to `output/reader/workbench/`. The published files in `web/` stay untouched.

- Set `QINSONG_VAULT` to a vault outside this repository before starting the preview. Only notes with `website: true` appear on the site. Notes in `Workbench/Projects/` appear under Technical and those in `Workbench/Reflections/` under Reflections.
- Use `website_journal: true` for Journal or `website_reference: true` for References. These override the folder, with Journal taking priority. References stay out of the timeline but remain available through links, search, the graph and the article directory.
- Use `featured: true` to list a note under Selected Notes and mark its graph node with a ring.
- About reads [two separate outlines](content/example/Workbench/Projects/qinsong.me/). Put approved images in `content/Assets/`.
- For an external vault, put translations in `output/notes.en.json` using [this format](content/notes.en.json). Check `output/pending-translations.json` for missing passages. Keep `output/` private.

After setup, `python tools/static_assets.py` bundles the checked-in site and prints the output directory. It leaves local drafts out of the build. Add `--release` to date the footer in that build using Beijing time.

</details>

## Thanks

Thanks to [Nathan Chen](https://nathanchen.me/) and [Nat Friedman](https://nat.org/) for the inspiration.

The particles are adapted from Dirk Brockmann’s [Swårmalätørs](https://www.complexity-explorables.org/explorables/swarmalators/) under [CC BY 4.0](web/vendor/swarmalators/LICENCE).

[MIT license for original code](LICENSE) · [Full credits and third-party licenses](CREDITS.md)
