# 后续开发路线图（ROADMAP）— 一篮子 One Basket

> 按优先级排列，后续开启新会话或协同 Agent 可直接按阶段领取推进。

## Phase 3：移动端 & 桌面端跨端封装（核心下一步）

- [ ] **远程静态行情地址配置**：
  - 在 `priceService.ts` 中支持优先从 GitHub Raw / GitHub Pages 拉取最新 `prices.json`（如 `https://raw.githubusercontent.com/marcxvii/One-Basket/main/public/prices.json`），失败时依次回退到打包内置 `./prices.json` 与 IndexedDB 本地缓存——确保打包成手机 App / 桌面端后每日自动获取最新行情，无需重新发版。
- [ ] **Capacitor 封装 Android APK（优先）**：
  - 初始化 `@capacitor/core`、`@capacitor/cli`、`@capacitor/android`，配置 `webDir: 'dist'`。
  - 适配原生文件导出/分享（`@capacitor/filesystem` + `@capacitor/share`），解决 WebView 下 `<a download>` 导出 JSON 备份的兼容性问题。
  - 配置 Android App 图标、启动页与状态栏颜色（`#6172F3`）。
- [ ] **Tauri 封装 Windows / macOS 桌面端（按需）**：
  - 初始化 Tauri v2，指向 `../dist`，复用同一套静态构建产物。
- [ ] **PWA 支持（网页端即装即用）**：
  - 补充 `manifest.webmanifest` 与多尺寸 App 图标，支持手机浏览器「添加到主屏幕」。

## Phase 4：本地离线识图（OCR）接入

- [ ] **实现 `OcrProvider`**（位于 `src/services/ocr/`，直接对接现有 `ParsedHolding[]` 契约）：
  - 方案 A（跨端通用）：接入本地 WASM OCR（如 PaddleOCR-js / Tesseract.js）解析支付宝/天天基金/券商持仓截图。
  - 方案 B（移动端原生）：接入 Capacitor ML Kit Text Recognition 插件，离线速度快、识别率高。
- [ ] **识别核对确认抽屉**：
  - 展示 `ParsedHolding[]` 识别结果（自动匹配内置 ETF 池或推荐核心指数分类），用户勾选确认后一键批量录入或一键覆盖校准。

## Phase 5：体验增强与工程质量

- [ ] **核心计算单元测试**（Vitest）：
  - 为 `src/domain/valuation.ts`（ETF、场外指数锚定+汇率、一键校准）与 `src/domain/rebalance.ts`（定投分配边界场景）补充自动化单测。
- [ ] **Paychain 暗黑模式**：
  - 参考同 Figma 文件中的 Dark Mode 页（`node-id=730:145726`），支持浅色 / 深色 / 跟随系统切换。
- [ ] **可选增强**：
  - 自定义添加更多自选 ETF 代码（扩展 `prices.json` 标的池）；
  - 定期校准提醒（例如超过 30 天未校准场外基金时轻提示）。
