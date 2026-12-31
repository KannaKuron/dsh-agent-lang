# dsh-agent-lang

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

[简体中文](README.md) | [English](README_EN.md) | 日本語 | [한국어](README_KO.md)

> DeepSeek Harness のツール操作の説明を、使い慣れた言語で表示できます。たとえば、操作の説明は日本語、回答は英語にできます。

## インストール

**デスクトップ版**：「プラグイン」から `dsh-agent-lang` をインストールします。

**Web 版**：次のコマンドを実行してから DSH を再起動します。

```bash
dsh plugin --profile web add dsh-agent-lang
```

## 回答も日本語にするには？

「プラグイン」→「言語制御」を開きます。初期設定では**ツールの説明**だけが画面の言語に合わせて変わり、思考と回答の言語は変わりません。

- 画面が日本語なら、「すべてGUI言語に」を選びます。
- 画面を英語のまま使いたい場合は、回答の言語だけを日本語に指定します。
- チームメンバーやサブエージェントに適用したくない場合は、「メインエージェントのみ」を選びます。

設定は次のやり取りからモデルに伝わります。過去のメッセージは翻訳されません。

エージェントモード、レガシーモード、言語の指示を受け取れるカスタムプリセットで使えます。チャットモード、ミニマルモード、独自のプロンプトを使う外部エージェントは対象外です。

[更新履歴](https://github.com/KannaKuron/dsh-agent-lang/releases) · [問題を報告](https://github.com/KannaKuron/dsh-agent-lang/issues) · [MIT](LICENSE)
