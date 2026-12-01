# 世界线路演 PPT · worldline-deck

**一个 Skill：把内容写成一份 JSON，几秒钟打包成一个像杂志一样的网页 PPT。**

安静的纸面、衬线大标题、墨线分栏，没有花哨的动态背景，内容按路演的规矩排好，坐在最后一排也看得清。两种风格、十套配色，一个字段切换。整套 PPT 就是一个 HTML 文件，断网也能放。

**在线看示例（按 → 翻页）**

- 杂志风格 → https://8533502-dev.github.io/worldline-deck/
- 刊物风格 → https://8533502-dev.github.io/worldline-deck/editorial.html

<img src=".github/media/hero-v3.jpg" alt="同一份 JSON，两种风格：左边杂志（暖纸面、宋体标题、巨号章节编号），右边刊物（瑞士网格、点阵、墨黑章节页、金黄强调页）" width="100%">

<img src=".github/media/transitions-v3.gif" alt="翻页转场：翻过一页、淡入、只换字、墨色整版推进、细线扫过" width="100%">

## 两种风格

| | 杂志（默认） | 刊物 `"style": "editorial"` |
| --- | --- | --- |
| 纸 | 暖米白纸面 + 细纸纹，封面和章节页有极淡的等高线 | 纸白 + 细点阵和发丝网格 |
| 字 | 标题、数字用思源宋体，正文思源黑体 | 全部无衬线：思源黑体 + Jost |
| 页眉 | 杂志式粗细双线 | 一根墨线 |
| 章节页 | 一张纸，巨大的衬线编号 | 墨色整版 + 巨号淡字 |
| 转场 | 翻过一页、淡入、只换字 | 细线扫过、墨色整版推进 |
| 适合 | 路演、品牌、人文、方法分享 | 数据汇报、行业观察 |

<img src=".github/media/magazine-v3.jpg" alt="杂志风格：要点、对比、数据、流程、表格、引用" width="100%">

<img src=".github/media/editorial-v3.jpg" alt="刊物风格：强调页、章节、要点、对比、数据、表格" width="100%">

## 十套配色

两种风格都能用，写 `"theme": "yaqing"` 就换。每套都是自己调的：纸、墨、荧光笔、强调线、强调整版页、强调页上的字六个颜色，正文对比度都在 12:1 以上，强调页上的字也在 4.8:1 以上。

<img src=".github/media/themes-v3.jpg" alt="十套配色：米白、鸦青、松烟、朱砂、缃色、夜墨、纸金、钴蓝、柿橙、青碧" width="100%">

| 名字 | 气质 | 名字 | 气质 |
| --- | --- | --- | --- |
| `mi` 米白（杂志默认） | 暖、从容 | `yemo` 夜墨 | 深色，晚上的会场 |
| `yaqing` 鸦青 | 冷静、理性 | `jin` 纸金（刊物默认） | 品牌标准 |
| `songyan` 松烟 | 沉稳、自然 | `gulan` 钴蓝 | 科技、发布 |
| `zhusha` 朱砂 | 有温度、有态度 | `shicheng` 柿橙 | 活力、增长 |
| `xiangse` 缃色 | 旧书、人文 | `qingbi` 青碧 | 清爽、健康 |

也可以给自己的颜色：`"theme": {"paper": "#…", "ink": "#…", "marker": "#…", "accent": "#…"}`。

## 19 种版式

品牌片头、封面、目录、章节、大字观点、一屏两半、要点、数据大字、对比、产品截图（浏览器框 / 手机框 / 满屏）、大图横幅、流程、卡片、图表、表格、团队、引用、logo 墙、结尾。有真实数字才用数据页，有先后顺序才用流程页；同一版式不连用三页。

## 放映时

- **→ / 空格 / 翻页笔** 下一步，**←** 上一步
- **P** 演讲者视图：当前页、下一页、备注和计时，另开一个窗口
- **O** 总览跳页，**N** 备注条，**F** 全屏，**B** 黑屏，**H** 帮助
- 分拍：要点可以一条条点出来，也可以先全部淡显、讲到哪条亮哪条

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
- 「把这份方案做成能讲的 PPT，用鸦青配色」
- 「做一个刊物风格的数据汇报」

它会先问清楚讲给谁听、讲多久、最想让台下记住哪一句话，再列出大纲给你看。你点头后，它写内容、打包、逐页截图自检，最后打开给你看。

## 不用 Agent，自己跑

```bash
cd skills/worldline-deck
python3 scripts/build.py examples/示例-杂志.json      # 打包成 examples/示例-杂志.html
python3 scripts/check.py examples/示例-杂志.html      # 排版自检 + 每页截图，加 --pdf 出 PDF
```

- 需要 Python 3；自检和截图需要 Google Chrome。
- 想把字体打包进 HTML（换电脑也不变样）：先装 [思源黑体](https://github.com/adobe-fonts/source-han-sans) 和 [思源宋体](https://github.com/adobe-fonts/source-han-serif)，再 `pip install fonttools brotli`。不装也能用，只是会用系统字体。
- 内容怎么写：[`references/版式.md`](skills/worldline-deck/references/版式.md) 是每种版式的字段说明，[`references/设计规范.md`](skills/worldline-deck/references/设计规范.md) 是字号、颜色、转场的规矩。

## 换成你自己的品牌

默认品牌是世界线 WORLDLINE 工作室。在 `内容.json` 里写：

```json
{
  "brand": { "logo": "素材/你的横版logo.svg", "mark": "素材/你的图形.svg" },
  "logo3d": false,
  "theme": "zhusha"
}
```

不要标志就写 `"brand": false`。

## 授权

代码用 MIT 协议。英文字体 Jost 是 SIL OFL 1.1，随附在 `assets/fonts/`。世界线的标志和 3D 渲染归世界线工作室所有，只能用来运行和演示本项目，详见 [LICENSE](LICENSE)。

作者：阿宁Neo · 世界线 WORLDLINE 工作室。
