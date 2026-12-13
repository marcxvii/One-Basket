# 后续开发路线图（ROADMAP）— 一篮子 One Basket

> 按优先级排列，后续开启新会话或协同 Agent 可直接按阶段领取推进。

## Phase 3：移动端 & 桌面端跨端封装（核心下一步）

- [x] **远程静态行情地址配置**：
  - 在 `priceService.ts` 中支持优先从 GitHub Raw / jsDelivr CDN 拉取最新 `prices.json`（含 `VITE_REMOTE_PRICE_URL` 覆盖与 6s 超时），失败时择新回退到打包内置 `./prices.json` 与 IndexedDB 本地缓存——确保打包成手机 App / 桌面端后每日自动获取最新行情，无需重新发版。
- [x] **Capacitor 封装 Android APK（优先）**：
  - 初始化 `@capacitor/core`、`@capacitor/cli`、`@capacitor/android`，配置 `webDir: 'dist'` 与 `capacitor.config.ts`。
  - 适配原生文件导出/分享（`src/services/platform/backupExport.ts`，基于 `@capacitor/filesystem` + `@capacitor/share`，支持失败回退设备文档目录），解决 WebView 下 `<a download>` 导出 JSON 备份的兼容性问题。
  - 配置 Android App 图标（自适应前/背景 + 多分辨率 mipmap）、启动页与状态栏颜色（`#6172F3`，含冷启动主题与 `nativeInit.ts`），并补充 `.github/workflows/build-android-apk.yml` 云端自动出包。
- [ ] **Tauri 封装 Windows / macOS 桌面端（按需）**：
  - 初始化 Tauri v2，指向 `../dist`，复用同一套静态构建产物（本机暂未安装 Rust 工具链，按需再启用）。
- [x] **PWA 支持（网页端即装即用）**：
  - 补充 `public/manifest.webmanifest` 与多尺寸 App 图标（`192/512/maskable/apple-touch-icon/svg`）及 `index.html` 元信息，支持手机浏览器「添加到主屏幕」。

## Phase 4：本地离线识图（OCR）接入

- [x] **实现 `OcrProvider`**（位于 `src/services/ocr/`，直接对接现有 `ParsedHolding[]` 契约）：
  - 已实现跨端通用方案 A：基于 `tesseract.js` 的本地离线 WASM OCR（`ocrAdapter.ts`，含 Canvas 灰度对比度预处理与懒加载 Worker，零截图上传）与纯函数持仓文本解析引擎（`holdingParser.ts`，自动识别平台、内置 ETF、9 大核心指数及金额/份额/净值）。
  - 方案 B（移动端原生 ML Kit）仍可按需无缝替换 `OcrProvider`。
- [x] **识别核对确认抽屉**：
  - 新增 `OcrImportModal.tsx`（支持上传截图与粘贴持仓文本双入口、实时进度条、自动匹配内置 ETF / 推荐核心指数分类、检测已有同名持仓一键切换「覆盖校准 / 另建一笔」批量导入），并全面打通 `HoldingsPage`、`GuidedHoldingSteps`、`HoldingFormModal`、`CalibrateModal`。

## Phase 5：体验增强与工程质量

- [x] **核心计算单元测试**（Vitest）：
  - 已为 `src/domain/valuation.ts`（ETF、场外指数锚定+汇率、一键校准）、`src/domain/rebalance.ts`（定投分配边界场景）与 `src/services/ocr/holdingParser.ts` 补充自动化单测（`npm test` 9/9 通过）。
- [x] **Paychain 暗黑模式**：
  - 实现 Paychain Dark Mode（深邃午夜蓝灰表面 + 暗夜 Hero 渐变 + 0 缝隙穹顶衔接 + 防闪烁加载脚本），在设置页支持浅色 / 深色 / 跟随系统切换。
- [x] **定期校准提醒**：
  - 场外基金超过 30 天未校准时在持仓页展示柔和轻提示，支持一键直达校准弹窗。
- [ ] **可选增强**：
  - 自定义添加更多自选 ETF 代码（扩展 `prices.json` 标的池）。
