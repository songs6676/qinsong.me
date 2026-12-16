# From a click to a note · 从点击到笔记

[English](../README.md) · [中文](../README.zh-CN.md) · [Credits](../CREDITS.md)

```mermaid
flowchart TD
    M["Three sample Markdown notes"] --> S["website checkbox"]
    V["Optional local vault"] --> S
    S --> Q["Temporary Markdown tree → Quartz"]
    Q --> B["Link filtering and translations"]
    B --> L["output/reader/workbench · local preview"]
    L --> P["tools/preview.py"]
    L -->|"bundled examples only"| W["web/workbench · static example"]
    W --> R["web/app.mjs → notes/reader.mjs"]
    P --> R
    R --> A["Article and experiment"]
    R --> G["Graph and backlinks"]
```

## Follow one click · 跟着一次点击读源码

1. [index.html](../web/index.html) links to `#world/index`. [navigation.mjs](../web/navigation.mjs) parses the hash. [app.mjs](../web/app.mjs) uses `applyRoute()` for the initial page and subsequent navigation.
2. [reader.mjs](../web/notes/reader.mjs) shares one note index across search, backlinks and the graph. Open a note and [article.mjs](../web/notes/article.mjs) fetches just its JSON page. The current article keeps the same ID across languages.
3. [thought-experiments.mjs](../web/notes/thought-experiments.mjs) inserts a pair of canvases into the red and green note. Follow the link to the next article to see how the graph changes.

从 [首页](../web/index.html) 的 `#world/index` 读起。点进笔记时，阅读器用同一份索引更新目录、反向链接和图谱，按需取回一篇正文。中英文共用笔记编号。红绿实验由阅读器在正文前插入，Markdown 里只需写问题。

For the homepage, follow `animate()` in [scene.mjs](../web/particles/scene.mjs) to [the simulation](../web/particles/swarmalators.mjs). Page layout, text avoidance and touch input also steer the dots. [Mobile reading](../web/particles/mobile-reading.mjs) gradually reduces the active count to zero near Favorites.

看首页时从 `animate()` 跟到 `step()` 和 `draw()`。粒子的位置和相位彼此影响。页面还会主动引导开场聚拢、避让文字和响应触摸。手机端接近收藏时，参与模拟的粒子数逐渐降到零。

## Optional build · 可选的笔记构建

Serving [web/](../web/) requires no build. To work on the exporter, use Python 3.12, Node.js 24, npm 11 and Git. Run from the repository root. The setup script fetches a pinned Quartz revision into `.cache/quartz`, applies [the local changes](../quartz/site.patch) and runs `npm ci` with the plugin patch.

浏览演示版只需启动静态服务。要改笔记导出流程，可以用 Python 3.12、Node.js 24、npm 11 和 Git。从仓库根目录执行以下命令。首次安装需要联网，脚本会取回固定版本的 Quartz 并应用补丁。

```sh
python -m venv .venv
```

Activate the environment using `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in Bash. 激活虚拟环境后运行以下命令。

```sh
python -m pip install -r requirements.txt
python -X utf8 tools/setup_quartz.py
python -X utf8 tools/check.py
python -X utf8 tools/preview.py --port 4188
```

Open [the local preview](http://127.0.0.1:4188/#about). The preview watches Markdown changes and uses the local index. Stop with Ctrl+C. The checks cover Python selection and export behavior, JavaScript modules, interactions and the checked-in sample graph.

打开[本地预览](http://127.0.0.1:4188/#about)。预览服务会检查 Markdown 的变化，使用本地构建的索引。按 Ctrl+C 停止。测试覆盖收录和导出逻辑、前端交互与仓库示例图谱。

- `python -X utf8 tools/publish_notes.py` builds local files once. 只构建一次，结果留在 `output/`。
- `python -X utf8 tools/rebuild_examples.py` refreshes the bundled static demo. It requires the three named examples and complete translations. Only run it to update the repository’s samples. 只有要更新仓库附带的三篇示例时才使用。它会核对输入目录、文件名和翻译完整性，再更新 `web/`。

## Local vault · 本地笔记库

Point `QINSONG_VAULT` at an **external** directory before starting the preview. It defaults to [content/example](../content/example). Keep personal files outside the checkout. Use a separate preview folder if you want to experiment.

若要连接自己的笔记，在启动预览前把环境变量 `QINSONG_VAULT` 设为仓库外的笔记库路径。默认使用示例目录。可以先用单独的测试库试验。

```yaml
---
website: true
website_reference: true
---
```

- Only a literal `website: true` selects a note. `website_reference` places a selected note under References. A folder named `Thought Experiments` supplies the nested category. The selector skips hidden folders, links and standalone Excalidraw files.
- The About introductions are **separate inputs**. [about_page.py](../tools/about_page.py) reads the two files under `Workbench/Projects/qinsong.me/` directly. Edit their [example outlines](../content/example/Workbench/Projects/qinsong.me) to see the format.
- Explicitly approved images go in `content/Assets/`. Draft history, missing passages and the preview export stay under `output/`. Review the visible text, links and captions of selected notes before sharing any build.
- Add translations using [the sample structure](../content/notes.en.json). With an external vault use `output/notes.en.json`. Check `output/pending-translations.json` after rebuilding. An incomplete article falls back to the source text. The exporter makes no translation API calls.

只有勾选 `website` 的笔记才进入索引。`website_reference` 控制「参考」分组，单独勾选它不会收录笔记。首页简介另从两篇固定文件直接读取。配图单独放进 `content/Assets/`。使用外部笔记库时，把译文写在 `output/notes.en.json`，按 `output/pending-translations.json` 核对待译片段。译文不完整时显示原文。导出工具不会把笔记发送给翻译服务。

`output/` can contain personal text. Keep it local. 本地历史和待译清单可能包含个人正文。对外分享前，逐篇检查入选文章、引用和图片说明。
