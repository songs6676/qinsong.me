# qinsong.me

[中文](README.zh-CN.md) · [Architecture](docs/architecture.md) · [Credits](CREDITS.md)

![A swarm of colored dots turns beside the words Song, The world I see](docs/song-en.gif)

I’m Qinsong. You can call me Song. I built this personal site together with **[OpenAI Codex](https://openai.com/codex/)**.

## Run locally

```sh
python -m http.server 4187 --bind 127.0.0.1 --directory web
```

Open [127.0.0.1:4187](http://127.0.0.1:4187/?lang=en).

## Code

| Feature | Source |
| --- | --- |
| Navigation | [Routes](web/app.mjs) · [Menu](web/navigation.mjs) |
| Particles | [Scene](web/particles/scene.mjs) · [Swarmalators](web/particles/swarmalators.mjs) |
| Color picker | [Palette](web/theme/theme-picker.mjs) · [Colors](web/theme/theme-colors.mjs) |
| Notes | [Reader](web/notes/reader.mjs) · [Graph](web/notes/quartz-graph.mjs) · [Experiment](web/notes/thought-experiments.mjs) |
| Favorites | [Gallery](web/collections/collection.mjs) · [Works](web/collections/works.mjs) |

## Thanks

Thanks to [Nathan Chen](https://nathanchen.me/) and [Nat Friedman](https://nat.org/) for the inspiration. Nathan was also part of the reason I decided to build this site.

The particles are adapted from Dirk Brockmann’s [Swårmalätørs](https://www.complexity-explorables.org/explorables/swarmalators/) under [CC BY 4.0](web/vendor/swarmalators/LICENCE).

[MIT license for original code](LICENSE) · [Full credits and third-party licenses](CREDITS.md)
