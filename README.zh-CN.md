# qinsong.me

[English](README.md) · [代码导读](docs/architecture.md) · [致谢与来源](CREDITS.md)

![冷暖色的粒子在 Song 和「我眼中的世界」旁缓慢转动](docs/song-zh.gif)

你好，我是 Qinsong，也可以叫我 Song。这个个人网站是我和 **[OpenAI Codex](https://openai.com/codex/)** 一起完成的。

## 本地运行

```sh
python -m http.server 4187 --bind 127.0.0.1 --directory web
```

打开 [127.0.0.1:4187](http://127.0.0.1:4187/?lang=zh)。

## 代码入口

| 功能 | 源码 |
| --- | --- |
| 页面导航 | [路由](web/app.mjs) · [菜单](web/navigation.mjs) |
| 粒子 | [场景](web/particles/scene.mjs) · [运动模型](web/particles/swarmalators.mjs) |
| 换色 | [调色盘](web/theme/theme-picker.mjs) · [颜色计算](web/theme/theme-colors.mjs) |
| 笔记 | [阅读器](web/notes/reader.mjs) · [图谱](web/notes/quartz-graph.mjs) · [思想实验](web/notes/thought-experiments.mjs) |
| 我的收藏 | [展示](web/collections/collection.mjs) · [作品数据](web/collections/works.mjs) |

## 致谢

感谢 [Nathan Chen](https://nathanchen.me/) 和 [Nat Friedman](https://nat.org/) 给我的启发。Nathan 也在一定程度上激励了我去做这个网站。

粒子效果改编自 Dirk Brockmann 的 [Swårmalätørs](https://www.complexity-explorables.org/explorables/swarmalators/)，沿用 [CC BY 4.0](web/vendor/swarmalators/LICENCE)。

[原创代码的 MIT 许可](LICENSE) · [完整致谢与第三方许可](CREDITS.md)
