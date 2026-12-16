# qinsong.me

[English](README.md) · [本地运行](#本地运行) · [代码导读](docs/architecture.md) · [致谢与来源](CREDITS.md)

![冷暖色的粒子在 Song 和「我眼中的世界」旁缓慢转动](docs/song-zh.gif)

你好，我是 Qinsong，也可以叫我 Song。这个中英文个人网站是我和 **[OpenAI Codex](https://openai.com/codex/)** 一起完成的。

有人说「红色」时，你和我都指向同一颗草莓。这能说明我们看到的红色一样吗？

我想让读到这里的人能亲手试一试。打开 **我眼中的世界 → 红绿色盲**，按下 **⇄**。两团圆点交换了颜色，名字却留在原地。再沿着每篇笔记末尾的链接读下去，最后会回到这个问题。

![红绿互换后的实验，右侧是三篇示例组成的图谱和来自感质倒置的反向链接](docs/reader-zh.png)

## 本地运行

仓库自带三篇中英文示例笔记。用 Python 自带的 HTTP 服务就可以浏览。

```sh
git clone https://github.com/songs6676/qinsong.me.git
cd qinsong.me
python -m http.server 4187 --bind 127.0.0.1 --directory web
```

打开[中文首页](http://127.0.0.1:4187/?lang=zh#about)或[英文首页](http://127.0.0.1:4187/?lang=en#about)。如果系统中的 Python 3 命令是 `python3`，把最后一行的 `python` 换成 `python3` 即可。

- **关于我**　拨动粒子，再向下滚动。点开 Song 旁边的圆点，可以给页面换色。
- **我眼中的世界**　用中文或英文搜索，拖动图谱里的节点，顺着反向链接读另一篇笔记。切换语言时，当前笔记保持打开。
- **我的收藏**　先看看「冥想」卡片里的两本书，再去收藏页找找它们。点开任意封面就能逐件浏览。

![演示版收藏页，书封由浏览器绘制](docs/shelf-zh.png)

三篇短文专为仓库演示编写。个人笔记库保留在本地。演示版使用代码绘制的几何封面，个人网站使用过的版本和出处见[封面与海报来源](docs/cover-sources.md)。

## 从哪里开始读代码

先看 [web/app.mjs](web/app.mjs) 的 `applyRoute()`，了解地址变化后页面怎样切换。浏览器直接运行 ES 模块。[代码导读](docs/architecture.md) 记录了一次点击怎样打开笔记，也介绍了如何重新构建示例、在本地预览指定的 Obsidian 笔记。

| 想了解什么 | 从哪里开始 |
| --- | --- |
| 粒子为什么会聚散和变色 | [场景](web/particles/scene.mjs) · [粒子模型](web/particles/swarmalators.mjs) |
| 笔记和图谱怎样联动 | [阅读器](web/notes/reader.mjs) · [关系图](web/notes/quartz-graph.mjs) |
| 红绿色盲的交换效果 | [思想实验](web/notes/thought-experiments.mjs) |
| 作品如何出现在观点卡片里 | [首页话题](web/about-topics.mjs) · [作品数据](web/collections/works.mjs) |

## 致谢

粒子交互源于 Dirk Brockmann 的 [Swårmalätørs](https://www.complexity-explorables.org/explorables/swarmalators/)。笔记解析和图谱用到了 [Quartz](https://quartz.jzhao.xyz/)、[Quartz Community Graph](https://github.com/quartz-community/graph) 和 [D3](https://d3js.org/)。感谢 [Nathan Chen](https://nathanchen.me/) 和 [Nat Friedman](https://nat.org/) 在排版、导航上的启发，也感谢 [Andy Matuschak](https://notes.andymatuschak.org/) 的链接预览与 [Bartosz Ciechanowski](https://ciechanow.ski/mechanical-watch/) 的交互文章，让我看到阅读时可以怎样边想边试。

[致谢与来源](CREDITS.md) 列出了研究、改编内容、设计参考和第三方许可。原创代码采用 [MIT 许可](LICENSE)，Swarmalators 改编部分沿用 [CC BY 4.0](web/vendor/swarmalators/LICENCE)。个人文字、译文和媒体素材不在代码许可范围内。
