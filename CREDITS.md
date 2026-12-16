# Credits · 致谢与来源

[README](README.md) · [Artwork sources / 封面来源](docs/cover-sources.md)

Qinsong (Song) built this site together with [OpenAI Codex](https://openai.com/codex/). Song chose the content, art direction and interactions. Codex helped write and refactor the code, test the experience, prepare the demo and document the project. GPT translated the notes into English.

这个网站由我和 OpenAI Codex 一起完成。我决定内容、审美和交互取舍，Codex 参与了实现、重构、测试、演示制作和文档整理。笔记的英文译文由 GPT 完成。

## Code and research · 代码与研究

| Source | How it is used here | Notice |
| --- | --- | --- |
| Kevin P. O’Keeffe, Hyunsuk Hong and Steven H. Strogatz, [Oscillators that sync and swarm](https://doi.org/10.1038/s41467-017-01190-3) (2017) | The underlying model couples position and phase. 粒子运动与相位相互影响的模型。 | [Interactive explanation](https://www.complexity-explorables.org/explorables/swarmalators/) |
| Dirk Brockmann, [Swårmalätørs](https://www.complexity-explorables.org/explorables/swarmalators/) · [source revision](https://github.com/dirkbrockmann/swarmalators/tree/01659a392801a14270a5bf4f0e6b90cad8285229) | Adapted the model, presets and color samples for the [full-page simulation](web/particles/swarmalators.mjs). The site adds cursor interaction, text avoidance and a mobile reading mode. 在原模型上加入指针、文字避让和手机阅读行为。 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [license text](web/vendor/swarmalators/LICENCE) |
| Fabio Crameri, [Scientific colour maps](https://doi.org/10.5281/zenodo.1243862) · [guide](https://www.fabiocrameri.ch/colourmaps/) | The [vikO samples](web/vendor/swarmalators/vik-o.mjs) here come via Brockmann’s version. 本站取样来自上述互动演示，颜色随相位变化。 | [Color map notice](licenses/Scientific-colour-maps.txt) |
| Jacky Zhao and contributors, [Quartz](https://github.com/jackyzha0/quartz/tree/2e4ef40bc09cc7ba5b82d66fdff6188163fd68f5) | Optional Markdown build, wiki links and content index. The [local changes](quartz/site.patch) cover dependencies and styling. 用于解析 Markdown、双链和内容索引。 | [MIT](licenses/Quartz.txt) |
| Quartz Community, [Graph v1.0.3](https://github.com/quartz-community/graph/blob/v1.0.3/src/components/scripts/graph.inline.ts) | [Adapted renderer](web/vendor/quartz-graph/render.mjs) uses the force, drag and zoom behavior with on-demand Canvas drawing and note previews. 改写图谱的绘制与预览交互。 | [MIT](web/vendor/quartz-graph/QUARTZ-LICENSE.txt) |
| Mike Bostock and contributors, [D3 7.9.0](https://github.com/d3/d3/tree/v7.9.0) | [Local browser bundle](web/vendor/quartz-graph/d3-7.9.0.min.js) loaded on demand by the graph. 图谱按需加载。 | [ISC](web/vendor/quartz-graph/D3-LICENSE.txt) |
| Quartz Community, [Obsidian Plugin Excalidraw 1.1.1](https://www.npmjs.com/package/@quartz-community/obsidian-plugin-excalidraw/v/1.1.1) | [Patch](quartz/patches/%40quartz-community%2Bobsidian-plugin-excalidraw%2B1.1.1.patch) for drawing links. The sample exporter skips standalone drawing notes. 保留绘图链接适配，示例筛选器跳过独立画板。 | [MIT](licenses/Quartz-Excalidraw.txt) |

The local workflow uses [Obsidian](https://obsidian.md/) conventions, [PyYAML](https://pyyaml.org/), [markdown-it-py](https://github.com/executablebooks/markdown-it-py), [Beautiful Soup](https://www.crummy.com/software/BeautifulSoup/), [lxml](https://lxml.de/) and [Bleach](https://github.com/mozilla/bleach). The recordings were prepared with [Playwright](https://playwright.dev/) and [FFmpeg](https://ffmpeg.org/).

## Design references · 设计参考

- I drew inspiration from the personal sites of [Nathan Chen](https://nathanchen.me/) and [Nat Friedman](https://nat.org/). Nathan was also part of the reason I decided to build this site. 两人的个人网站都给了我启发。Nathan 也在一定程度上激励了我去做这个网站。
- [Quartz](https://quartz.jzhao.xyz/) and [Andy’s Working Notes](https://notes.andymatuschak.org/) informed the three-column reader and link previews you can move into. 三栏阅读和能移入、滚动的链接预览。
- Bartosz Ciechanowski’s [Mechanical Watch](https://ciechanow.ski/mechanical-watch/) inspired putting an experiment beside the paragraph that asks the question. 在提问的地方直接动手尝试。
- [Maggie Appleton’s Library](https://maggieappleton.com/library) was an early reference for browsing works by their covers. 选作品时参考过的封面展示方式。
- [GUI Challenges](https://gui-challenges.web.app/theme-switch/dist/), [Toggles](https://toggles.dev/?classic=1) and [Bidyut Kundu](https://bidyut.cc/) informed the theme controls and expanding circle transition. 换色按钮和由点击位置向外扩散的转场。
- [Arche Directory](https://arche.directory/personal-portfolios/minimal) inspired showing the site in use in the demo. 用实际浏览画面介绍网站。

## Scope · 使用范围

The [MIT license](LICENSE) applies to original project code. Third-party material retains its own terms, including CC BY 4.0 for the Swarmalators adaptation. Retain the applicable notices and credit the original authors when reusing those parts.

Personal writing, translations, screenshots and recordings are outside the code license. The published articles are in [web/workbench](web/workbench). Three editable [examples](content/example) illustrate the build process. The [source list](docs/cover-sources.md) records the artwork used on the personal site. The repository draws its demo covers in code. Titles, platform marks and artwork belong to their respective owners. No affiliation or endorsement is implied.

MIT 许可适用于本项目的原创代码。第三方内容沿用各自的许可，复用时请保留对应说明并署名。个人文字、译文、截图和录屏不在代码许可范围内。仓库包含已发布的笔记，另有三篇可编辑的示例用于演示构建流程。个人网站所用封面、海报及平台标志的权利归各自权利人。
