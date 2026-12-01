# 世界线路演 PPT · worldline-deck

**一个 Skill：把内容写成一份 JSON，几秒钟打包成一个网页 PPT。两种风格，一个字段切换：电影感，或者刊物感。**

背景是浏览器里实时渲染的 3D 场景，翻页像镜头在世界里移动；内容按路演的规矩排版，坐在最后一排也看得清。整套 PPT 就是一个 HTML 文件，断网也能放。

**在线看示例（按 → 翻页）**

- 电影风格（30 页）→ https://8533502-dev.github.io/worldline-deck/
- 刊物风格（13 页）→ https://8533502-dev.github.io/worldline-deck/editorial.html

<img src=".github/media/cover-v20261201.jpg" alt="同一份 JSON，两种风格：左边电影（3D 世界），右边刊物（纸面点阵、墨线分栏、金页）" width="100%">

<img src=".github/media/transitions-v20261201b.gif" alt="翻页转场。电影风格：黑白圆开合、穿越、撕纸、百叶、镜头移动、光带；刊物风格：墨黑整版推进、细线扫过翻页" width="100%">

## 两种风格

| | 电影（默认） | 刊物 `"style": "editorial"` |
| --- | --- | --- |
| 画面 | 每章一个 3D 世界，镜头一直在动 | 纸面 + 发丝细线 + 会呼吸的细点阵 |
| 字 | 大字加粗，压在场景上 | 中文思源黑体 + 英文数字 Jost；大字不加粗、字距收紧，小字反而实 |
| 版面 | 玻璃卡片、3D 进场 | 墨线分栏、刊物页眉、墨黑章节页 + 巨号编号、金黄整版页 |
| 转场 | 镜头移动、黑白圆、穿越、撕纸…… | 细线扫过翻页、墨黑整版推进 |
| 适合 | 路演、发布会 | 分享、方法论、客户方案、年度总结 |

<img src=".github/media/editorial-v20261201.jpg" alt="刊物风格：封面、金页、章节页、数据、对比、表格" width="100%">

## 它和普通 PPT 的区别

| | 普通模板 PPT | worldline-deck |
| --- | --- | --- |
| 背景 | 一张图，或者纯色 | 实时渲染的 3D 世界：海面、晴空、沙丘、夜空，有光尘、倒影、景深，镜头一直在缓慢移动 |
| 翻页 | 飞入、淡入 | 18 种转场。同一章内背景不切，镜头直接滑到下一个位置；章与章之间换一个世界 |
| 排版 | 自己拖文本框 | 19 种路演版式，字数多了自动缩，标题不留孤字，数据页必须有真数字 |
| 交付 | .pptx，换台电脑字体就乱 | 一个 HTML，字体和图片都在里面，用 Chrome 打开就能放 |
| 做一套要多久 | 半天 | 写好内容后打包 3 秒，自检截图 20 秒；不用另外渲染视频 |

## 每一章一个世界

内容页默认放在 3D 场景里，每进一章换一个世界。章内每页是同一个世界里的不同机位，翻页时背景不会断开。字的颜色跟着世界变，放在任何背景上都看得清。

<img src=".github/media/worlds-v20261201.jpg" alt="晨海、晴空、金沙、夜空四个世界" width="100%">

## 19 种版式

品牌片头、封面、目录、章节、大字观点、一屏两半、要点、数据大字、对比、产品截图（浏览器框 / 手机框 / 满屏）、大图横幅、流程、卡片、图表、表格、团队、引用、logo 墙、结尾。按内容的形状选版式：有真实数字才用数据页，有先后顺序才用流程页。

<img src=".github/media/layouts-v20261201.jpg" alt="部分版式：对比、一屏两半、数据、浏览器框、展厅卡片、手机框、横幅、流程、图表、表格、团队、引用" width="100%">

## 放映时

- **→ / 空格 / 翻页笔** 下一步，**←** 上一步
- **P** 演讲者视图：当前页、下一页、备注和计时，另开一个窗口
- **O** 总览跳页，**N** 备注条，**F** 全屏，**B** 黑屏，**H** 帮助
- 分拍：要点可以一条条点出来，也可以先全部淡显、讲到哪条亮哪条
- 显卡弱的电脑会自动降低背景分辨率，尽量不卡

## 安装

这是一个给 [Claude Code](https://claude.com/claude-code) 用的 Skill，Codex、WorkBuddy 这类支持 Skill 的 Agent 也能用。

```bash
npx -y skills@latest add 8533502-dev/worldline-deck --skill worldline-deck -y
```

或者手动装：

```bash
git clone https://github.com/8533502-dev/worldline-deck.git
mkdir -p ~/.claude/skills && cp -R worldline-deck/skills/worldline-deck ~/.claude/skills/
```

装好后对 Agent 说：

- 「帮我做一个产品路演 PPT，讲给投资人听，15 分钟」
- 「把这份方案做成能讲的 PPT」
- 「做一套电影感的发布会 PPT」
- 「做一个杂志风 / 刊物风的分享 PPT」

它会先问清楚讲给谁听、讲多久、最想让台下记住哪一句话，再列出大纲给你看。你点头后，它写内容、打包、逐页截图自检，最后打开给你看。

## 不用 Agent，自己跑

```bash
cd skills/worldline-deck
python3 scripts/build.py examples/示例-路演.json      # 打包成 examples/示例-路演.html
python3 scripts/check.py examples/示例-路演.html      # 排版自检 + 每页截图，加 --pdf 出 PDF
python3 scripts/build.py examples/示例-刊物.json      # 刊物风格示例
```

- 需要 Python 3；自检和截图需要 Google Chrome。
- 想把字体打包进 HTML（换电脑也不变样）：先装 [思源黑体](https://github.com/adobe-fonts/source-han-sans)，再 `pip install fonttools brotli`。不装也能用，只是会用系统字体。
- 内容怎么写：[`references/版式.md`](skills/worldline-deck/references/版式.md) 是每种版式的字段说明，[`references/设计规范.md`](skills/worldline-deck/references/设计规范.md) 是字号、颜色、转场的规矩。

## 换成你自己的品牌

默认品牌是世界线 WORLDLINE 工作室。在 `内容.json` 里写：

```json
{
  "brand": { "logo": "素材/你的横版logo.svg", "mark": "素材/你的图形.svg" },
  "logo3d": false,
  "accent": "#FFEC8A"
}
```

不要标志就写 `"brand": false`。

## 授权

代码用 MIT 协议。刊物风格的英文字体 Jost 是 SIL OFL 1.1，随附在 `assets/fonts/`。世界线的标志、3D 渲染和样机图归世界线工作室所有，只能用来运行和演示本项目，详见 [LICENSE](LICENSE)。

作者：阿宁Neo · 世界线 WORLDLINE 工作室。
