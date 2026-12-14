# 开发日志（DEVLOG）— 一篮子 One Basket

> 本文档记录项目已完成里程碑、核心架构决策与验证状态，供后续新会话或协同 Agent 快速同步上下文。

## 当前进度总览

- **Phase 1（前端 MVP + 本地存储 + 移动端优先交互 + Paychain 视觉复刻）**：✅ **已完成**
- **Phase 2（零 Key 真实行情抓取脚本 + GitHub Actions 定时更新）**：✅ **已完成并实测跑通**
- **Phase 3（远程静态行情 + PWA + Capacitor Android 封装与自动出包）**：✅ **核心已完成**（Tauri 桌面端按需待启用）
- **Phase 4（本地离线 WASM OCR 识图 + 核对确认抽屉）**：✅ **已完成**
- **Phase 5（Vitest 核心单测 + Paychain 暗黑模式 + 30 天校准轻提示）**：✅ **已完成**
- **GitHub 仓库接入**：✅ 已推送至 `https://github.com/marcxvii/One-Basket.git`（分支 `main`）

---

## 已交付核心能力

### 1. 纯本地存储与零后端架构
- **存储引擎**：IndexedDB（Dexie.js v4），封装在独立服务层 `src/services/storage/`（`db.ts`、`storageService.ts`）。
- **数据表**：`accounts`（金融 App / 平台账户）、`holdings`（持仓，唯一真值为 `shares`）、`targets`（9 大核心分类目标占比）、`meta`（初始化标记与离线行情缓存）。
- **JSON 备份**：支持一键导出 `one-basket-backup-YYYYMMDD.json` 与一键导入恢复（含 `schemaVersion: 1` 校验）。

### 2. 核心估值与再平衡引擎（纯函数，位于 `src/domain/`）
- **严格锚定份额，不滚算历史涨跌**（`src/domain/valuation.ts`）：
  - 场内 ETF：`当前市值(CNY) = shares × latestPrice × fxRate`
  - 场外指数基金（映射 8 大核心指数）：录入/校准时记录锚点 `OtcFundAnchor(anchorNav, anchorBenchmarkPrice, anchorFxRate)`，任意时刻估值按
    `estimatedNav = anchorNav × (curIndex / anchorIndex) × (fxAffected ? curFx / anchorFx : 1)` 一步得出；点击「一键校准」直接覆盖 `shares` 并刷新锚点，立即归零跟踪误差。
  - 现金/货基：`shares × 1 × fxRate`
- **定投 / 再平衡助手**（`src/domain/rebalance.ts`）：仅买入不卖出模式，按低配缺口权重分配新增资金，使组合平滑逼近目标仓位。

### 3. 精选标的池与 Phase 2 自动化行情
- **9 大核心分类**：标普500 (`SPX`)、纳指100 (`NDX`)、纳斯达克科技 (`NDXT`)、日经225 (`N225`)、沪深300 (`CSI300`)、中证500 (`CSI500`)、恒生科技 (`HSTECH`)、黄金 (`GOLD`)、现金 (`CASH`)。
- **主流场内 ETF**：美股 7 只（`VOO / SPY / IVV / SPLG / QQQ / QQQM / QTEC`）+ A 股 20 只（含 `159509` 景顺纳指科技、`513500`、`513100`、`513520`、`510300`、`510500`、`513130`、`518880` 等）。
- **行情抓取脚本**（`scripts/fetch-prices.mjs`）：零外部依赖（Node 18+ 原生 `fetch`），Frankfurter ECB API 拉取 `USD/CNY`、`HKD/CNY`、`JPY/CNY` 汇率，东方财富 Push2 + Yahoo Finance 双源拉取指数与 ETF 收盘价，单标的异常自动保留旧值。本地实测：`FX=3/3, Assets=35/35`。
- **定时任务**（`.github/workflows/update-prices.yml`）：工作日 16:00 CST 与次日 05:30 CST 自动更新并提交 `public/prices.json`，支持手动 `workflow_dispatch`。

### 4. 移动端优先体验与 Paychain 视觉体系
- **首次欢迎引导 + 3 步傻瓜式录入**（`OnboardingFlow.tsx`、`GuidedHoldingSteps.tsx`）：支持按金融 App 类型（支付宝、京东金融、微众银行、国内券商 App、主流基金公司、美股/海外券商）→ 智能推荐产品与指数分类 → 直接输入持有金额自动换算锚定份额。
- **Paychain 1:1 视觉复刻**：
  - `#6172F3` 散射渐变 Hero + 本地化原稿 `src/assets/paychain/hero-waves.svg`（842×842 居中散射波纹）+ 无缝 `#F9FAFB` 穹顶过渡；
  - `196px` 虹彩毛玻璃资产卡、4 枚双色填充快捷入口图标、`#6172F3` vs `#FDE272` 对比柱状图；
  - 移动端底部 4 Tab + 无白边中央悬浮 `#6172F3` 记账圆钮，桌面端自适应左侧导航栏。
- **OCR 扩展预留**：`src/types/ocr.ts`（`ParsedHolding[]`、`OcrProvider`）与 `src/services/ocr/ocrAdapter.ts` 已就位，添加与校准入口均已保留「截图导入（开发中）」占位。

### 5. Phase 3 跨端与移动端封装能力
- **远程静态行情与三级回退**（`src/services/market/priceService.ts`）：优先从 GitHub Raw / jsDelivr CDN（支持 `VITE_REMOTE_PRICE_URL` 覆盖）拉取最新 `prices.json`，超时/离线时自动比对 IndexedDB 缓存与打包内置 `./prices.json` 的 `updatedAt`，择新展示，确保移动端 App 每日自动更新行情且离线不倒退。
- **PWA 即装即用**（`public/manifest.webmanifest`、`public/icons/`、`scripts/generate-icons.mjs`）：完整配置 Paychain `#6172F3` 主题色、多尺寸 PNG/SVG/maskable/apple-touch 图标。
- **Capacitor Android 原生封装**（`capacitor.config.ts`、`android/`、`src/services/platform/`）：
  - 原生备份导出/分享（`backupExport.ts`）：在 Android WebView 下通过 `@capacitor/filesystem` + `@capacitor/share` 唤起系统分享/保存面板，失败自动回退写入设备文档目录；Web/PWA 保持浏览器下载。
  - 原生状态栏与启动页（`nativeInit.ts` + `android/app/src/main/res/values/{colors,styles}.xml`）：冷启动与运行期统一 `#6172F3` 状态栏与品牌启动页，并通过 `@capacitor/assets` 生成全套 61 份 Android 图标与启动图。
  - 云端自动打包（`.github/workflows/build-android-apk.yml`）：推送或手动触发即可构建 `app-debug.apk` 并上传为 GitHub Actions Artifact。

### 6. Phase 4 本地离线识图（OCR）
- **离线 WASM OCR 引擎**（`src/services/ocr/ocrAdapter.ts`）：基于 `tesseract.js` 实现 `OcrProvider`（懒加载 `chi_sim+eng` Worker，Canvas 清晰度与对比度预处理，零截图上传）。
- **持仓文本智能解析**（`src/services/ocr/holdingParser.ts`）：纯函数 `parseHoldingsFromText`，自动识别来源平台、6 位代码/美股 Ticker、内置 ETF、9 大核心指数分类及金额/份额/净值。
- **核对确认抽屉与全入口接入**（`src/components/holdings/OcrImportModal.tsx`）：支持上传截图与粘贴文本双入口、实时进度展示、自动检测已有同名持仓一键切换「覆盖校准 / 另建一笔」并批量写入；同步打通 `HoldingsPage`、`GuidedHoldingSteps`、`HoldingFormModal`、`CalibrateModal`。

### 7. Phase 5 工程质量与体验增强
- **自动化单元测试**（Vitest，`npm test`）：覆盖 `src/domain/valuation.ts`、`src/domain/rebalance.ts` 与 `src/services/ocr/holdingParser.ts` 核心计算与边界场景（9/9 通过）。
- **Paychain 暗黑模式**（`src/services/platform/themeService.ts`、`src/index.css`、`SettingsPage.tsx`）：支持浅色 / 深色 / 跟随系统即时切换、首屏防闪烁内联脚本、原生状态栏联动。
- **场外基金 30 天校准轻提示**（`HoldingsPage.tsx`）：自动检测超过 30 天未校准的场外基金并提供一键直达校准入口。

### 8. Phase 6 线上部署、资产走势与「小而美」精简打磨
- **生产发布流水线全打通**：
  - 网页端正式上线 Cloudflare Pages：`https://one-basket.pages.dev`（含 `public/_headers` 与 `public/_redirects` 及 `.github/workflows/deploy-cloudflare-pages.yml` 自动部署）。
  - Android APK 自动发布至 GitHub Releases（`.github/workflows/release-android-apk.yml`，已发布首个版本 `v0.1.0` 免登录直链安装包）。
- **桌面端与移动端视觉统一**：重构 `AppShell.tsx`、`PaychainArtwork.tsx`、`DashboardPage.tsx`、`SettingsPage.tsx`，实现满宽响应穹顶弧线、桌面端 380×196 黄金比例资产卡 + 2×2 快捷卡片布局、全站 `<select>` 自定义精致下拉样式，并在外部 Chrome 实拍核验深浅双色模式。
- **每日资产净值走势**（`AssetSnapshot` + Dexie v2 + `AssetTrendChart.tsx`）：每日打开静默记录本地快照（纳入 JSON 备份），分析页展示柔蓝趋势曲线与区间变化。
- **文案去 AI 化与界面瘦身**：精简全站冗余介绍与重复入口，合并设置页顶部个人与外观切换卡片，底部新增轻量 GitHub Releases 版本检查。
- **本地自动定投引擎与底仓/定投区分分析**（`src/domain/dca.ts`、Dexie v3、`DcaPlanModal.tsx`）：支持新建每工作日/每天/每周定投计划（如每工作日 ¥120 场外基金并自动扣减关联现金持仓），每次打开自动补齐到期定投（严格幂等防重复扣款、支持流水一键撤销并纳入 JSON 备份）；走势图与配比分析自动区分「原有底仓」与「累计定投」。

### 9. Phase 7 标的池扩展与本地自选 ETF
- **内置标的池与主流基金公司扩充**：
  - `public/prices.json` 与 `scripts/fetch-prices.mjs` 新增华夏标普ETF（`159655`）及 9 只主流 A 股纳指100 ETF（`159632`、`159659`、`159660`、`159501`、`159513`、`513110`、`513390`、`513870`、`159696`），抓取脚本支持自动推导新追加的 CN/US ETF 行情源；
  - `src/constants/platforms.ts` 主流基金公司新增内置南方、大成、嘉实、摩根、博时、招商、万家、建信、华泰柏瑞、宝盈、天弘、国泰、汇添富共 13 家基金公司，并同步更新 `holdingParser.ts` OCR 规则。
- **本地自选 ETF 扩展**（`src/domain/customAssets.ts`、Dexie v4、`CustomAssetPanel.tsx`、`GuidedHoldingSteps.tsx`）：
  - 支持在设置页「自选 ETF 标的池」及添加持仓向导第 2 步内联新增/编辑/删除 A股/美股自选 ETF，纯本地 IndexedDB 存储并纳入 JSON 备份，自动与内置 `PriceFeed` 合并参与估值、定投、再平衡与 OCR 匹配。
- **Android 原生离线 OCR（ML Kit）升级**（`NativeOcrPlugin.java`、`MainActivity.java`、`nativeOcrBridge.ts`、`ocrAdapter.ts`）：
  - 集成 `com.google.mlkit:text-recognition-chinese:16.0.1` 离线打包模型（免首次下载、无需 GMS），支持按视觉行坐标重构多列持仓截图；Android 端优先调用原生 ML Kit 引擎，失败或 Web/PWA 端自动回退本地 Tesseract WASM。
- **场外基金每日官方确认净值（方案 1 + 方案 2 结合）**（`scripts/fetch-prices.mjs`、`public/prices.json`、`src/services/market/otcNavService.ts`、`src/domain/valuation.ts`）：
  - 内置 52 只全市场美股标普500 / 纳指100 / 纳指科技场外基金（人民币 A/C/D 类，实测 52/52 每日官方净值拉通），GitHub Actions 定时更新写入 `prices.json`；
  - 客户端支持任意 6 位场外基金代码直拉官方确认单位净值（Android 走 `CapacitorHttp` 无跨域，Web 走序列化 `pingzhongdata` JSONP），零盘中预估、零后端；有官方净值时直算 `shares × officialNav` 并标注确认日期，无代码或离线时自动回退指数+汇率锚定估算。

---

## 关键提交记录

| Commit | 内容 |
| --- | --- |
| `ee2a9c4` | 初始化 Phase 1 移动端优先 MVP 与 Phase 2 实时行情抓取 |
| `bfb0b9f` | 应用 Paychain Figma 移动金融设计体系与 4 Tab + 悬浮记账按钮 |
| `73104cd` | 1:1 精修卡片比例、双色金融图标、无白边底部导航与大类徽章 |
| `51314f5` | 引入原稿 `hero-waves.svg` 与散射渐变 Hero 背景 |
| `2b6eaeb` | 修复 Hero 底部亚像素细线与 842px 波纹居中坐标（外部 Chrome 实测通过） |
