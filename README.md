# vibe记账

一款轻量的移动端个人支出追踪应用，基于 React + Capacitor 构建，打包为 Android 原生 App。

## 功能特性

- **首页流水** — 按月查看交易记录，按日期分组折叠，支持快速添加、编辑、删除
- **分类图表** — SVG 饼图（分类占比）+ 柱状图（全年月趋势），支持全屏展开
- **分类管理** — 自定义分类名称与颜色，支持拖拽排序、增删改
- **回收站** — 已删除记录可恢复或永久删除
- **数据备份** — 导出 / 导入 JSON 备份文件（存储到设备 Documents 目录）

## 技术栈

| 层次 | 技术 |
|------|------|
| 前端框架 | React 19 + Vite 8 |
| 样式 | Tailwind CSS 3 |
| 图标 | Lucide React |
| 跨平台容器 | Capacitor 8 (Android) |
| 本地存储 | Capacitor Preferences |
| 文件读写 | Capacitor Filesystem |

## 快速开始

### 环境要求

- Node.js ≥ 18
- JDK 17（构建 Android 包需要）
- Android Studio（如需调试设备）

### 安装依赖

```bash
npm install
```

### Web 预览（浏览器）

```bash
npm run dev
```

### 构建并同步到 Android

```bash
npm run build
npx cap sync android
```

然后用 Android Studio 打开 `android/` 目录，连接设备或模拟器运行即可。

## 项目结构

```
my_react_ledger/
├── src/
│   ├── App.jsx        # 全部业务逻辑与 UI（单文件架构）
│   ├── App.css        # 补充样式
│   ├── index.css      # Tailwind 入口
│   └── main.jsx       # React 挂载入口
├── public/            # 静态资源
├── android/           # Capacitor Android 工程
├── capacitor.config.json
├── vite.config.js
└── tailwind.config.js
```

## 数据模型

```js
// 交易记录
{ id: string, amount: number, categoryId: string, note: string, date: "YYYY-MM-DD" }

// 分类
{ id: string, name: string, color: "#rrggbb" }
```

数据持久化使用 Capacitor Preferences，键名：
- `pocket_ledger_tx` — 交易列表
- `pocket_ledger_cats` — 分类列表
- `pocket_ledger_trash` — 回收站

## 限制说明

- 仅支持**支出**记录，暂不支持收入
- 单笔金额上限：99,999,999.99
- 分类名称最长 10 个字符

## License

MIT
