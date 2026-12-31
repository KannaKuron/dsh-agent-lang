# dsh-agent-lang

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

简体中文 | [English](README_EN.md) | [日本語](README_JA.md) | [한국어](README_KO.md)

> 让 DeepSeek Harness 用你熟悉的语言描述工具操作。比如把 “Read project files” 写成「读取项目文件」，同时保留英文回复。

## 安装

**桌面端**：在「插件」里安装 `dsh-agent-lang`。

**Web 端**：运行下面的命令，然后重启 DSH。

```bash
dsh plugin --profile web add dsh-agent-lang
```

## 想让回复也用中文？

打开「插件 → 语言控制」。默认只有**工具描述**跟随界面语言，思考和回复不变。

- 界面已经是中文：点「全部跟随界面」。
- 想保留英文界面：只把「回复输出」指定为中文。
- 不想影响队员和子代理：选「仅主代理」。

从下一轮对话开始生效。插件会提示模型使用所选语言，不会翻译已有消息。

适用于智能体模式、传统模式和支持语言提示的自定义预设。聊天模式、极简模式和自带提示词的外部代理不受影响。

---

[更新记录](https://github.com/KannaKuron/dsh-agent-lang/releases) · [反馈问题](https://github.com/KannaKuron/dsh-agent-lang/issues) · [MIT](LICENSE)
