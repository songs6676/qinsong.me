# qinsong.me

[中文](README.zh-CN.md) · [Run locally](#run-locally) · [How it works](docs/architecture.md) · [Credits](CREDITS.md)

![A swarm of colored dots turns beside the words Song, The world I see](docs/song-en.gif)

I’m Qinsong. You can call me Song. I built this bilingual personal site together with **[OpenAI Codex](https://openai.com/codex/)**.

Here’s a question I wanted the site to let you try. If we both point to the same strawberry when someone says “red,” how would we know whether we see the same color?

Open **The world I see → Red and Green** and press **⇄**. The dots trade colors. The words stay put. Follow the link at the bottom of each note and you’ll end up back at the experiment.

![Red and Green after the swap, with a three-node graph and a backlink to Inverted Qualia](docs/reader-en.png)

## Run locally

The public demo ships with three linked sample notes in Chinese and English. Python’s built-in HTTP server is enough to try it.

```sh
git clone https://github.com/songs6676/qinsong.me.git
cd qinsong.me
python -m http.server 4187 --bind 127.0.0.1 --directory web
```

Open [English](http://127.0.0.1:4187/?lang=en#about) or [中文](http://127.0.0.1:4187/?lang=zh#about). Use `python3` if that’s the name of Python 3 on your system.

- **About** — Move through the dots, then scroll. Open the dot beside Song to try the palette.
- **The world I see** — Search in either language. Drag a node or follow a backlink. Switch languages mid-note to keep your place in the graph.
- **Favorites** — Open the Meditation card, then find the same books on the shelf. Pick a cover to step through the collection.

![The public Favorites shelf uses geometric covers drawn by the browser](docs/shelf-en.png)

The examples were written for this repository. The personal vault stays local. The shelf uses original SVG designs for the demo. [Artwork sources](docs/cover-sources.md) identifies the editions and posters on the personal site.

## Read the code

Start in [web/app.mjs](web/app.mjs) at `applyRoute()`. The browser runs ES modules directly. The [architecture guide](docs/architecture.md) traces a click through the reader and explains how to rebuild the examples or preview selected Obsidian notes.

| What to explore | Start here |
| --- | --- |
| How the dots move and change color | [Scene](web/particles/scene.mjs) · [Swarmalators](web/particles/swarmalators.mjs) |
| How a note connects to the graph | [Reader](web/notes/reader.mjs) · [Graph](web/notes/quartz-graph.mjs) |
| How the color experiment works | [Thought experiment](web/notes/thought-experiments.mjs) |
| How books appear in a topic card | [Topics](web/about-topics.mjs) · [Works](web/collections/works.mjs) |

## Thanks

The particles grew out of Dirk Brockmann’s [Swårmalätørs](https://www.complexity-explorables.org/explorables/swarmalators/). [Quartz](https://quartz.jzhao.xyz/), [Quartz Community Graph](https://github.com/quartz-community/graph) and [D3](https://d3js.org/) made the linked reader possible. [Nathan Chen](https://nathanchen.me/), [Nat Friedman](https://nat.org/), [Andy Matuschak](https://notes.andymatuschak.org/) and [Bartosz Ciechanowski](https://ciechanow.ski/mechanical-watch/) shaped how I thought about reading and interacting on the same page.

See [Credits](CREDITS.md) for the research, adaptations, design references and third-party notices. Original code is [MIT licensed](LICENSE). The Swarmalators adaptation retains [CC BY 4.0](web/vendor/swarmalators/LICENCE). Personal writing, translations and media are outside the code license.
