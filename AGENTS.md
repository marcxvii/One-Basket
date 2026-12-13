# AGENTS.md — 一篮子 One Basket 协同开发指南

任何新会话或协同 Agent 在修改本项目前，请先阅读本文件以及 [DEVLOG.md](./DEVLOG.md) 和 [ROADMAP.md](./ROADMAP.md)。

## 1. 不可违背的核心架构原则

1. **零后端、纯本地优先（Local-First）**：所有用户数据必须保存在本机 IndexedDB（通过 `src/services/storage/` 访问，UI 和 Store 禁止直接操作 Dexie 实例），严禁上传任何用户持仓数据到云端。
2. **只锚定份额，不滚算历史涨跌**：底层持仓真值是 `Holding.shares`。场内 ETF 直取 `prices.json` 单价；场外基金通过 `OtcFundAnchor`（锚定净值 + 锚定指数点位 + 锚定汇率）无状态实时换算。
3. **移动端优先 + 跨端静态构建**：Vite 必须保持 `base: './'`，不依赖服务端路由（使用 Zustand `activeTab` 切换视图），所有交互优先保证手机端单手易用（大触控区、底部抽屉、默认按金额傻瓜式录入），同时兼容电脑端与网页端。
4. **OCR 扩展位**：新增或修改录入/校准流程时，保留 `src/types/ocr.ts` 中的 `ParsedHolding[]` / `OcrProvider` 接口契约。

## 2. 视觉设计规范（Paychain Light 1:1）

- 主色：`#6172F3`（悬停 `#4A5CE2`），柔浅蓝底：`#EEF4FF`，对比暖金：`#FDE272`
- 页面底色：`#F9FAFB`，卡片底色：`#FFFFFF`（`rounded-[16px]`，无重边框，轻投影 `.paychain-card`）
- 文本色：`#101828`（主标题）、`#344054`（正文）、`#667085`（次级说明）
- Hero 顶部结构：独立绝对定位底层 `.paychain-hero-bg` + `PaychainHeroWaves`（`842×842` 居中于 `top-[68px]`）+ `PaychainHeroArch`（`1546px` `#F9FAFB` 穹顶圆，避免任何 1px 缝隙）
- 移动端底部导航：4 图标 Tab + 中央无白边悬浮 `#6172F3` 记账圆钮 + 激活态底部 `#6172F3` 指示条

## 3. 常用命令

```bash
npm run dev           # 本地开发预览（默认 http://localhost:5173）
npm run typecheck     # TypeScript 严格检查
npm run build         # 生产构建（输出 dist/）
npm run fetch:prices  # 拉取最新真实收盘行情写入 public/prices.json
```
