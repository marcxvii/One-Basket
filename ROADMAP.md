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

## Phase 6：线上发布、资产走势与「小而美」打磨（已完成）

- [x] **网页端上线与自动部署**：上线 Cloudflare Pages（`https://one-basket.pages.dev`）并接通 GitHub Actions 全自动部署。
- [x] **GitHub Releases 自动发包**：推送 `v*` 标签自动测试构建并发布 Android APK 至 GitHub Releases（已发布 `v0.1.0`）。
- [x] **每日资产净值走势**：Dexie v2 本地静默记录每日快照，分析页呈现极简柔蓝趋势曲线，兼容 JSON 备份导入导出。
- [x] **桌面端视觉重塑与文案去 AI 化**：复刻手机端满宽蓝底穹顶与黄金比例资产卡、全局美化下拉框、精简全站文案并合并设置页卡片，底部增加轻量检查更新入口。
- [x] **本地自动定投与现金联动扣款**：支持每日（工作日/每天/每周）定投计划，自动累加目标持仓份额、扣除关联现金持仓、幂等防重复且支持单笔撤销；走势图与配比分析自动区分底仓与定投。

## Phase 7：后续可选演进路线图（保持「小而美」原则）

> 以下均按个人长期使用价值排序，坚持不堆砌复杂功能、不引入云端账号。

- [x] **Android 正式签名 Release APK**：
  - 已生成 25 年期 PKCS12 固定签名证书写入 GitHub Secrets，并在 `android/app/build.gradle` 与 `release-android-apk.yml` 配置 `assembleRelease` 正式签名发包（`v0.2.1` 起支持直接覆盖升级不丢本机数据）。
- [x] **自定义自选 ETF / 标的扩展**：
  - 扩充内置 A 股场内 ETF（新增华夏标普ETF `159655` 及 9 只主流纳指100 ETF：`159632`/`159659`/`159660`/`159501`/`159513`/`513110`/`513390`/`513870`/`159696`）与 13 家主流基金公司预设；
  - `scripts/fetch-prices.mjs` 支持自动推导新增 A股/美股 ETF 的行情源；
  - 支持在「我的 → 自选 ETF 标的池」及持仓录入向导内联添加/编辑/删除本地自选 ETF（Dexie v4 持久化 + JSON 备份兼容 + 自动并入行情估值）。
- [x] **Android 原生离线 OCR（ML Kit）升级**：
  - 新增第一方 Capacitor 7 插件 `NativeOcrPlugin.java`（集成 Google `com.google.mlkit:text-recognition-chinese:16.0.1` 离线中文+英文模型，无需 GMS、零首次语言包下载、按视觉行重构多列持仓截图），在 Android 端自动优先调用原生引擎，Web/PWA 端自动使用 Tesseract WASM。
- [ ] **iOS / 桌面端按需打包**：
  - 如需 iOS 端（Capacitor iOS + Apple Vision 原生离线 OCR）或 Windows 桌面端（Tauri v2），直接复用同一套 `dist/` 产物即可。

## Phase 8：个人长期持有体验与复盘增强（推荐下一步）

> 聚焦「拿得住、看得清、算得准」，继续坚持零后端与极简克制。

- [ ] **隐私隐藏模式（金额一键打码）**：
  - 首页资产卡与持仓页提供眼睛开关，一键将所有金额隐藏为 `****`（保留占比与涨跌幅），方便公共场合查看或分享配置结构。
- [ ] **持仓投入成本与累计收益（可选录入）**：
  - 在不改动「唯一真值 = `shares`」的前提下，支持为持仓选填累计投入成本（自动定投执行时联动累加），展示持仓累计盈亏与收益率。
- [ ] **定投日历与现金余额预警**：
  - 展示本月已执行与待执行的定投排期，并在关联现金持仓（如余额宝/活期+）不足以覆盖未来 30 天定投时给出轻提示。
- [ ] **月度 / 年度复盘与最大回撤**：
  - 基于本地每日净值快照与定投流水，生成月度/年度净值变化、累计投入与区间最大回撤的极简复盘卡片。

## Phase 9：数据安全、调仓闭环与轻量原生能力

- [ ] **偏离度阈值轻提醒与一键执行再平衡**：
  - 支持自定义偏离阈值（如 ±5%），超阈值时首页柔和提示；再平衡建议页支持「一键记入本次买入」直接累加份额并扣减现金，形成定投闭环。
- [ ] **加密备份 / 私有 WebDAV 可选同步（零自建后端）**：
  - 支持为本地 JSON 备份设置密码加密，或由用户自行配置私人坚果云 / NAS WebDAV 地址，实现多设备加密同步且完全掌控数据主权。
- [ ] **Android 桌面小组件（App Widget）**：
  - 在手机桌面直接呈现总资产、今日盈亏与隐私开关，无需打开 App 即可一眼掌握全盘动态。
