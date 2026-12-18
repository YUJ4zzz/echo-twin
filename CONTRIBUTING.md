# 贡献指南

欢迎提 issue 和 PR。这是个原型项目，改动可以大胆，但有两条底线，见下方「不可动摇的约束」。

## 本地开发

```bash
npm install
cp .env.example .env.local
npm run dev          # http://localhost:3000
```

另开一个终端可以跑端到端冒烟测试（需要 dev/start 服务已在运行）：

```bash
npm run smoke
```

提交 PR 前请确保通过：

```bash
npm run typecheck
npm run build
npm run smoke
```

`.data/db.json` 是本地运行数据，已被 git 忽略；调试时可用「调试面板 → 清空本地数据」重置。

## 提交规范

使用 Conventional Commits，例如：

```
feat(ai): 支持按画像拆分为多条连发消息
fix(match): 修正期望性别单向匹配时的权重
docs: 补充校准期阈值的标定方法
```

## 参数实验特别欢迎

校准期阈值（`7 天 / 150 条 / 3 类场景`）、雷点规则与好感度权重目前都是经验值。如果你有真实聊天样本，欢迎在 issue 里分享标定结果，或直接调 `lib/config.ts` 的默认值并说明理由。

## 不可动摇的约束

1. **明示 AI 分身**：不得移除界面的「AI 分身」标识与注册时的知情说明，不得设计让真人误以为对面是真人本人的功能。
2. **数据本地**：不得引入埋点、第三方分析或把聊天记录/风格画像上传到外部服务；图片/视频/语音保持为 UI 占位，除非同时补上同意流程与加密存储。

## 代码结构

- `lib/ai/` — mock 与 LLM 两种引擎，统一入口在 `index.ts`
- `lib/persona.ts` — 风格画像提取与置信度
- `lib/matching.ts` — 匹配打分
- `lib/affinity.ts` — 雷点与好感度
- `app/api/` — Route Handlers，均为 nodejs runtime
- `components/` — 界面组件，`app/globals.css` 为样式
