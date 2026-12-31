# dsh-agent-lang

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

[简体中文](README.md) | [English](README_EN.md) | [日本語](README_JA.md) | 한국어

> DeepSeek Harness에서 도구 실행 설명과 답변에 서로 다른 언어를 쓸 수 있습니다. 예를 들어 도구 설명은 한국어로, 답변은 영어로 받을 수 있습니다.

## 설치

**데스크톱**: 플러그인 메뉴에서 `dsh-agent-lang`을 설치하세요.

**웹**: 아래 명령을 실행한 뒤 DSH를 다시 시작하세요.

```bash
dsh plugin --profile web add dsh-agent-lang
```

## 답변도 한국어로 받으려면?

**플러그인 → 언어 제어**를 여세요. 기본 설정에서는 **도구 설명**만 화면 언어를 따릅니다. 모델의 사고 과정과 답변 언어는 바뀌지 않습니다.

- 화면이 한국어라면 **전체 GUI 언어로**를 선택하세요.
- 화면은 영어로 유지하고 싶다면 답변 언어만 한국어로 지정하세요.
- 팀원과 하위 에이전트에 적용하고 싶지 않다면 **메인 에이전트만**을 선택하세요.

다음 대화부터 모델에 언어 설정이 전달됩니다. 기존 메시지는 번역하지 않습니다.

에이전트 모드, 레거시 모드, 언어 지시를 받는 사용자 지정 프리셋에서 쓸 수 있습니다. 채팅 모드, 미니멀 모드, 자체 프롬프트를 쓰는 외부 에이전트에는 적용되지 않습니다.

[업데이트 내역](https://github.com/KannaKuron/dsh-agent-lang/releases) · [문제 신고](https://github.com/KannaKuron/dsh-agent-lang/issues) · [MIT](LICENSE)
