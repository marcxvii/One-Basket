# 一篮子 One Basket

一款**本地优先（Local-First）、移动端优先**的个人多平台指数与 ETF 持仓看板。

- **零后端、纯本地存储**：所有持仓、账户和目标配置仅保存在本机 IndexedDB（Dexie.js），支持一键导出/导入 JSON 备份。
- **跨端静态 SPA 架构**：纯静态相对路径构建（`base: './'`），零修改即可封装为 **Capacitor（Android / iOS）** 与 **Tauri（桌面端）**，同时支持手机与电脑浏览器访问。
- **按份额锚定估值**：底层严格遵守 `当前金额 = 持有份额 × 最新单价/净值`，不滚算历史涨跌；场外基金支持映射至 8 大核心大盘指数并叠加汇率估算，随时一键校准消除误差。
- **自动化静态行情**：通过 GitHub Actions 定时运行 `scripts/fetch-prices.mjs`，无 API Key 自动拉取真实收盘行情写入 `public/prices.json`。

## 本地开发

```bash
npm install
npm run dev
```

## 手动拉取最新收盘行情

```bash
npm run fetch:prices
```

## 生产构建

```bash
npm run build
```

构建产物位于 `dist/`，可直接用于 Capacitor (`webDir: 'dist'`)、Tauri (`frontendDist: '../dist'`) 或任意静态托管服务。
