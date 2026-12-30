# dsh-agent-lang

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

简体中文 | [English](README_EN.md) | [日本語](README_JA.md) | [한국어](README_KO.md)

> Agent 语言控制 —— 让 [DeepSeek Harness (DSH)](https://www.npmjs.com/package/@deepseek-ai/dsh) 里模型的**工具描述、思考、回复输出**三个通道的语言各自可配:跟随界面语言、强制指定语言、或关闭,支持一键全部跟随/一键全关。默认只开工具描述通道(含 PTC 模式 `run_code` 的 `description`,即工具卡片标题)跟随界面语言,替代永远英文。

## 为什么需要它

DSH 里每一次工具调用的 `description` 参数都是必填的,而且**原样显示在 UI 的调用卡片上**(PTC 模式下它就是 `run_code` 卡片的标题)。但工具 schema 里对这个字段的说明全是英文措辞加英文示例("5-10 words … Examples: 'Count TODO markers…'"),所以模型默认永远写英文描述——界面是中文的用户,看每一步都在看英文。

本插件**只改提示词侧**:注册一条全局动态 runtime-context 指示,告诉模型当前 GUI 显示语言,并按设置要求工具调用描述、模型思考、回复输出各自用指定语言书写。不修改任何 preset、persona 或工具 schema(它们是部署资产,升级会覆盖)。

## 支持范围

| 模式 / preset | 支持 | 说明 |
|---|---|---|
| `ptc`(智能体模式,旧名 `code`) | ✅ | Web / 桌面端默认模式;`run_code` 的 `description` 同样覆盖 |
| `standard`(传统模式,旧名标准模式) | ✅ | 默认关闭,可在「设置 → 会话模式 → 高级设置」启用 |
| 用户自建 preset(含 `ptc-cordis`、dsh-gitbash-shell 的 gitbash 变体、显式声明的自定义 `cordis` 等) | ✅ | 挂在主机面,对进程内所有未封闭提示的 preset 生效 |
| 智能体团队队员 / 普通子代理 | ✅ **默认生效** | 队员与子代理的请求同样带上指示;设置里可切「仅主代理」。旁聊(`origin: side`)与回溯(`origin: rewind`)属于用户会话,不按子代理对待。**fork 出的队员**会继承主代理已完成回合的历史快照(含已提交的指示),开关不重写历史 |
| `chat`(聊天模式) | ❌(设计如此) | persona 是 `complete: true` 且压制 runtime context,提示词封闭;自带的 `latest-reminder` 只记录 Host 进程语言,不控制三通道 |
| `minimal`(极简模式) | ❌(设计如此) | 默认隐藏;persona 是 `complete: true` 且压制 runtime context,提示词对一切后挂贡献者封闭——任何提示级插件都无法进入,需要产品侧改动 |

内置创造模式(`cordis`)已移除:未声明同名自定义预设时,`cordis` 是 `standard`(传统模式)的别名;显式声明自定义 `cordis` 时按用户 preset 处理。

## 与 dsh 工具描述顺序指引的关系(互补,零冲突)

dsh 的 `bash` / `pwsh` 工具 schema 带有「Provide `description` before `command` in the arguments」指引,让 UI 在工具调用的**准备阶段**就渲染已到达的描述。这与本插件正交且互补:

- **官方管「顺序」**:引导模型先发 description,准备阶段的调用卡片就有标题可渲染;
- **本插件管「语言」**:同一条 runtime-context 指示决定这些描述(含准备阶段标题)用什么语言书写。

官方 schema 里的英文示例措辞不变,「界面中文、描述英文」的落差依旧由本插件的描述通道补齐。通道是全局的,按工具调用的 `description` 参数生效,与工具清单增减无关。已对 dsh 0.4.1-alpha.1 复核:`systemPrompt.context` 签名不变,`PromptContext` 仍为 `{ name, order, text, interpolate, required }`;`CONTEXT_ORDERS` 为 `WORKING_DIRECTORY 100` / `OTHER_DIRECTORIES 105` / `SANDBOX_POLICY 110` / `APPROVAL_POLICY 115` / `SUBAGENT_DELEGATION 120` / `HARNESS_SOURCE 200` / `WEB_SURFACE 210` / `PLUGIN_CLIS 220`,本插件 order 130 仍空闲,位于 `SUBAGENT_DELEGATION 120` 之后、`HARNESS_SOURCE 200` 之前。

## 工作原理

```
浏览器(GUI)                          DSH Host 进程
┌─────────────────────┐   上报当前界面语言   ┌──────────────────────────────┐
│ locale 运行时        │ ─────────────────▶ │ 行 Config「agent-lang」         │
│ (显式选择,或浏览器    │  (只写 uiLocale 字段) │   .uiLocale  ← 浏览器上报     │
│  navigator 匹配)     │                    │   .mode/.forceLocale ← 设置卡片 │
└─────────────────────┘                    │ 行 Config「locale」(只读)       │
                                           │   .preference ← 设置里的显式选择 │
                                           └──────────────┬───────────────┘
                                                          │ 每次请求组装时求值
                                           ┌──────────────▼───────────────┐
                                           │ systemPrompt.context(全局)    │
                                           │ 「三通道语言规则(按设置启用)」    │
                                           └──────────────────────────────┘
```

- **检测优先级**(auto 模式):设置 → 通用 → 语言里的**显式选择** > 浏览器上报的当前语言;**英文也是正常目标语言**——部分模型会在思考/输出里混杂多语言,显式英文指示同样能纠正;仅完全未检测到语言时不注入。
- **注入通道**:`systemPrompt.context()` —— 与沙箱/审批策略同一个每轮刷新的 runtime-context 快照,渲染在请求末尾,近因盖过工具 schema 里的英文指引;**切换界面语言后下一轮请求即生效**,无需重启。
- **设置卡片**:侧边栏「插件」面板 → 本插件 bundle 详情页里出现设置卡片(插件管理双栏导航下仍在 bundle 详情页渲染);卡片经 `configForms` 读取本插件行 `Config` 与 `locale` 行,可切换行为:跟随界面语言 / 强制指定语言(下拉候选或自填 BCP 47 标签,如 `zh`、`ja`)/ 关闭,并显示当前检测链。

## 安装

```bash
dsh plugin --profile web add dsh-agent-lang   # npm 公开包
# 源码与 Release: https://github.com/KannaKuron/dsh-agent-lang
```

纯 JS、零构建、零安装依赖(schemastery 以 peer 声明,经 profile 共享解析),安装不触发构建脚本。装完重启 DSH,打开任意会话即可;侧边栏「插件」面板 → 本插件 bundle 详情页可找到「语言控制」卡片。

### 本地开发版安装

```bash
npm pack                       # 出 tarball
# 在 (dsh home)/profiles/web 里:
pnpm add <tarball 路径>          # package.json 的 dsh.bundle.patch 声明会自动挂载
# 重启 DSH
```

## 验证

1. 安装并重启 DSH,**硬刷新一次页面**(⌘/Ctrl+Shift+R,见「已知边界」第 1 条),打开 Web GUI(浏览器语言或设置选择为中文);
2. 当前 profile 的 `cordis.patch.yml` 用户层出现 `- id: agent-lang` 与 `config.uiLocale: zh`(页面加载后);
3. 新建任意模式的会话,让模型跑几步工具调用——卡片描述应为中文;
4. 设置 → 通用 → 语言 里切换语言,再发一条消息——下一轮请求描述即切换;
5. 侧边栏「插件」面板 → 本插件 bundle 详情页 → 语言控制:切到「强制指定语言」,下拉选 `ja`(或自填标签),描述变日文;切「关闭」回到未注入状态。

## 版本兼容

**支持 dsh >= 0.2.2-rc.1**:同一份代码同时服务 0.2.2、0.3.0 与 0.4 各线;宿主契约一致,不需要运行时版本探测分支。当前真机验证基线为 0.4.1-alpha.1;历史各线的验证记录见 CHANGELOG。

- 设置面只有一条通道:行 `Config`(row id `agent-lang`)+ 客户端 `configForms`;`configForms.get('agent-lang')` / `get('locale')` 的 get/set/unset 契约在各受支持宿主线上相同。
- `Config` 每个字段都声明 `.volatile()`;浏览器半只写 `uiLocale`,设置卡写 `mode` / `forceLocale` / `thinkMode` / `outMode` / `subagents`。`.volatile()` 需要 schemastery 3.19.0,peer/dev 下限均为 `^3.19.0`。
- `systemPrompt.context()` 契约不变(`PromptContext` 仍为 `{ name, order, text, interpolate, required }`);当前 `CONTEXT_ORDERS` 顺序为 `WORKING_DIRECTORY 100` / `OTHER_DIRECTORIES 105` / `SANDBOX_POLICY 110` / `APPROVAL_POLICY 115` / `SUBAGENT_DELEGATION 120` / `HARNESS_SOURCE 200` / `WEB_SURFACE 210` / `PLUGIN_CLIS 220`,order 130 仍空闲。注入文本经 BCP47 校验并设 `interpolate: false`,不存在 `{{...}}` 插值风险。
- `plugins.bundle.config` 仍是 keyed 槽,`key` 仍为包名 `dsh-agent-lang`;插件管理双栏导航下,该座位仍渲染在 bundle 详情页的描述与 rows 之间。`locale.register` / `getSnapshot` / `locale/change`、`agent/created` / `agent/disposed` 载荷 `{ agent }` 与 `ctx.agents.list()` 不变。
- 子代理判定以 `session.header.origin` 为准:`subagent` 是委派子代理,`side`(旁聊)与 `rewind`(回溯)虽是带 `parentSession` 的用户会话、但不套用「仅主代理」开关;缺少 `origin` 的旧式或外来 header 才用 `delegationDepth > 0` / `parentSession` 兜底。
- 卡片 chrome 直接使用官方设计令牌(radius / focus ring),不带旧字面量回退;页面卡本身没有卡片级折叠头(卡内小节仍用文本 `▸` 折叠),词典仍为 21 门。
- 客户端半是手写 ModuleLoader bundle,只 `require` 基线模块 `react`;`dsh.client.inject` 的三个包名 `@deepseek-ai/dsh-client-locale` / `@deepseek-ai/dsh-client-ui-slots` / `@deepseek-ai/dsh-client-ui-settings` 在各线合法。
- 兼容门禁由 `engines.dsh >=0.2.2-rc.1` 单独决定(`app-boot` 在存在 `engines.dsh` 时忽略 peer);`peerDependencies["@deepseek-ai/dsh"]` 同步声明并标 optional,避免包管理器把只有预发布版本的宿主拉进安装,同时**不设上界**。`engines.node` 保持 `>=24.9.0`,由宿主进程把关自身的 Node 要求。

## 已知边界

- **新装/更新后的首次启动需硬刷新一次**:首次页面加载可能赶上客户端模块表重建(combo revision 变化),新装包被暂时排除——表现为设置卡片未出现,但上报痕迹已经落盘(当前 profile 的 `cordis.patch.yml` 用户层:上报先于剔除发生)。硬刷新(⌘/Ctrl+Shift+R)即恢复;日常重启不复发。
- **chat / minimal 模式**:提示词封闭(见上表),不受本插件影响。
- **无浏览器页面时**(如纯 CLI 部署):只有「显式选择」一条检测链;从未在设置里选过语言则不注入。
- **多浏览器/远程页面**:界面语言是全局单值,后打开的页面上报会覆盖前者;非 loopback 页面的设置选择可能进程本地化(DSH 行为)。
- 子代理 / workflow 的模型默认同样看到该指示(它们的描述也显示在 UI 里,语义一致);卡片里的「子代理」开关可切成仅主代理。旁聊(`origin: side`)与回溯(`origin: rewind`)属于用户会话,不算委派子代理,开关不会扣掉它们的指示。两条边界:① fork 出的子代理继承主代理已完成回合的快照,开关不重写历史;② 自带 prompt 的外部 provider(codex / claude-code / acp / sdk)与 `minimal` / `chat` 的封闭 prompt 不经过宿主 `systemPrompt`,开关对它们无影响。

## 许可

MIT
