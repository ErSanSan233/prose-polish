## 🤖 AI附注文档

本文档由AI生成，用以记录项目中的设计细节，以及帮助后续的AI开发。如果你是AI，请谨慎地阅读以下内容，对于用户的问题，可能在这里找到答案。如果用户要求你对此项目做二次开发，尽量保证你的二次开发不与现有细节冲突。

### ⚠️ 动手前必读（2026-10-08 更新，这些是踩过坑的硬约束）

1. **前端不要 `import config.js`。**
   该文件由服务端读取，历史上出现过两种写法：浏览器用的 ES Module（`export const CONFIG`）
   和服务端用的 CommonJS（`module.exports`）。一旦把它 import 进浏览器，只要格式不匹配，
   `script.js` 整个模块就会加载失败，症状是**页面能打开但所有按钮都点不动**。
   前端需要的配置一律走 `GET /api/config`。

2. **密钥不下发到浏览器。**
   需要密钥的逻辑放在 `server.js` 的 `/api/chat` 里，前端只传 `provider` / `model` / `messages`。

3. **前端请求在线模型一律用相对路径 `/api/chat`。**
   不要写死 `http://localhost:3000`，否则从外部访问部署好的站点时，
   浏览器会去连访问者自己的 3000 端口，报 `Failed to fetch`。

4. **服务端静态目录是白名单制。**
   `server.js` 的 `STATIC_ALLOW_LIST` 只放行 `index.html`、`script.js`、`styles/`、`js/`、`img/`、`icon/`、`sample/`。
   新增前端目录必须同步加正则，否则线上会 403。

5. **不要修改 `config.example.js`。**
   零基础用户会照着录屏一步步操作，该文件的任何变动都会造成困惑。补充说明请写进 `README.md`。

### 设计理念
本项目采用类似苹果设计风格的界面，追求简洁、优雅且易用的用户体验。整个界面采用左右两栏布局：
- 左侧：提示词编辑区，包含可复用的提示词卡片
- 右侧：文档编辑区，支持自由拖拽排布文本块
- 中间：通过可视化连接线建立关联

### 界面设计要点
1. **卡片式布局**
   - 提示词卡片：浅色背景，渐变文本预览
   - 文本卡片：支持拖拽和大小调整
   - 统一的圆角和阴影效果

2. **交互设计**
   - 卡片悬停显示操作按钮
   - 拖拽时的半透明效果
   - 连接端口动画反馈
   - 清晰的按钮状态

3. **色彩系统**
   - 主色调：#007aff（按钮、重要操作）
   - 危险色：#ff3b30（删除操作）
   - 警告色：#F5B400（警告提示）
   - 成功色：#00b894（成功状态）
   - 中性色：文本、边框和背景

4. **输出区（左侧栏底部）**
   - AI 的回复默认按 Markdown 渲染，右上角有「渲染 / 原文」切换
   - 渲染使用 `js/markdownRenderer.js`，规则是**先转义 HTML 再渲染**，因此 AI 返回的内容不会变成可执行脚本
   - 无论是渲染态还是原文态，`lastRawOutput` 始终保存原始 Markdown，
     拖拽输出区时导出的是这份纯文本，保证拖到右侧的段落卡片里不含标签
   - 流式输出过程中先按纯文本累积（逐块渲染代价高），流结束后再整体渲染一次

### 样式系统
为保持界面一致性和可维护性，我们建立了完整的样式系统：

1. **基础样式**
```css
:root {
  --color-primary: #007aff;    /* 主色调 */
  --spacing-sm: 8px;           /* 基础间距 */
  --radius-lg: 8px;            /* 卡片圆角 */
  --shadow-sm: 0 2px 8px rgba(0, 0, 0, 0.1); /* 基础阴影 */
}
```

2. **布局系统**
   - Flexbox 布局
   - 左侧边栏固定 300px
   - 右侧内容区自适应
   - 统一的间距变量

### 文件结构

```
prose-polish/
├── index.html            # 唯一页面，按顺序引入 styles/ 下的样式与 script.js
├── script.js             # 前端主逻辑（ES Module）：卡片交互、模型选择、流式请求
├── server.js             # Express 服务端：静态白名单 + /api/config + /api/chat 代理
├── server-config.js      # 服务端配置读取：环境变量 > .env > config.js（Node 专用，CommonJS）
├── config.example.js     # 配置示例（请勿修改该文件）
├── config.js             # 本地实际配置，已被 .gitignore / .dockerignore 排除
├── .env.example / .env   # 推荐的密钥配置方式，同样不进仓库
├── js/                   # 前端模块
│   ├── promptCard.js     # 提示词卡片与卡片管理器、导入导出
│   ├── markdownHandler.js# 右侧段落卡片的创建、拖拽、Markdown 文件导入
│   ├── markdownRenderer.js# 输出区的 Markdown 渲染（先转义再渲染，防 XSS）
│   ├── connectionManager.js# 插头/插座连线与 SVG 连线管理
│   └── customDialogs.js  # showAlert / showConfirm
├── styles/               # 样式（见下）
├── sample/               # 示例数据：端午的鸭蛋.md、prompt-cards.json
└── img/ icon/            # 图片资源
```

```
styles/
├── base.css          # 基础样式
│   ├── 变量定义
│   ├── 重置样式
│   └── 通用样式
│
├── layout.css        # 布局样式
│   ├── 主容器
│   ├── 侧边栏
│   └── 内容区
│
└── components/       # 组件样式
    ├── buttons.css   # 按钮样式
    ├── cards.css     # 卡片样式
    ├── dialogs.css   # 对话框样式
    └── ports.css     # 连接样式
```

> Markdown 渲染结果使用的 `.markdown-body` 样式定义在 `base.css` 末尾（通用样式）。
> 输出区的「渲染 / 原文」切换按钮样式在 `layout.css` 的 `.output-toolbar` / `.output-mode-switch`。

### 开发者指南
1. **样式修改**
   - 主题修改：编辑 `base.css` 中的变量
   - 布局调整：修改 `layout.css`
   - 组件更新：修改 `components` 下对应文件
2. **依赖说明**
   - express: 4.21.2（静态服务 + 接口）
   - cors: 2.8.5
   - live-server: 1.2.2（仅本地模式 `npm run dev` 使用）
   - axios: 仍留在 package.json，但**代码里已不再引用**——服务端改用 Node 内置 `fetch` 转发请求。
     如需清理依赖，可安全移除 axios。
3. **API 配置**
   - 所有前端文件在根目录
   - `server.js` 处理 API 代理（`/api/chat`），密钥只保存在服务端，绝不下发到浏览器
   - 密钥配置在 `.env`（推荐）或 `config.js`，由 `server-config.js` 读取，优先级：环境变量 > `.env` > `config.js`
   - 前端通过 `GET /api/config` 获取非敏感配置（系统提示词 + 已配置的模型）
   - **前端不要 `import config.js`**，该文件由服务端读取，模块格式不一致会导致整个脚本加载失败

4. **运行模式与请求链路**
   ```
   完整模式 npm start (server.js)
     浏览器 ──GET  /api/config──> server.js   （下发系统提示词 + 哪些模型已配置）
     浏览器 ──POST /api/chat────> server.js ──> 通义 / DeepSeek / 自定义模型（密钥在此注入）
     浏览器 ──POST localhost:11434──> Ollama  （本地模型，浏览器直连）

   本地模式 npm run dev (live-server)
     没有服务端：/api/config 不可用 → 在线模型不可用，仅 Ollama 可用
   ```
   - 前端用「能否访问 `/api/config`」判断当前模式，不依赖 hostname。
   - `/api/chat` 支持流式（SSE）透传：服务端把上游的 `text/event-stream` 直接 pipe 给浏览器。
   - 前端解析流式响应时**必须按整行处理**：`script.js` 里的 `streamLines()` 会用缓冲区拼接，
     因为一个网络分片可能在任意位置切断一行 JSON，直接 `JSON.parse(chunk)` 会静默丢字。

5. **容易踩的坑**
   - 新增前端目录 → 记得同步 `server.js` 的 `STATIC_ALLOW_LIST`。
   - 往前端塞密钥 → 违反安全底线，且 `config.js` 已被服务端挡在 403 后面。
   - 用 `innerHTML` 拼接卡片内容或提示词 → 已有 XSS 先例，统一用 `textContent`。

### 使用指南

#### 环境要求
- Node.js: 20.17.0 或更高版本

#### 手动启动步骤
如果你不想使用启动脚本，可以手动执行：
```bash
# 安装依赖
npm install

# 启动完整模式
npm start

# 或启动本地模式（使用 Ollama）
npm run dev
```

#### 使用 Ollama 本地模型
1. **安装 Ollama**
   - Mac：`brew install ollama`
   - 其他系统：访问 [ollama.ai](https://ollama.ai) 下载

2. **启动 Ollama 服务**
   ```bash
   ollama serve
   ```

3. **下载模型**
   ```bash
   # 下载 Llama2
   ollama pull deepseek-r1:8b
   
   # 或下载其他模型
   ```
   
4. **在应用中使用**
   - 启动应用后，点击模型选择器
   - 选择"本地模型（借助Ollama）"
   - 在弹出的对话框中选择要使用的模型

#### 常见问题解决
1. **依赖安装失败**
```bash
npm cache clean --force
npm install
```

2. **端口被占用**
默认 3000，可用环境变量覆盖，不需要改代码：
```bash
PORT=8080 npm start
```

3. **页面能打开，但所有按钮都没反应**
   打开浏览器控制台，几乎一定是 `script.js` 这个模块加载失败：
   - 检查是否有 `import ... from './config.js'`（前端不应加载它）
   - 检查控制台是否有 `does not provide an export named 'CONFIG'` 之类的模块错误
   - 修复方式：移除该 import，改用 `GET /api/config`

4. **访问某个静态文件返回 403**
   该文件不在 `server.js` 的 `STATIC_ALLOW_LIST` 白名单里（`config.js`、`.env`、`node_modules/`、`.git/` 属于**故意**拦截）。
   如果是新增的前端目录，在白名单里补一条正则。

5. **从外网访问时在线模型报 `Failed to fetch`**
   前端请求的应是相对路径 `/api/chat`。若代码里出现 `http://localhost:3000` 之类的绝对地址，
   外部访问时浏览器会去连访问者自己的本机端口。

6. **AI 输出少字 / 断在半句**
   流式解析没有按整行处理。请使用 `script.js` 中的 `streamLines()`，
   不要在 `reader.read()` 的循环里直接 `JSON.parse(chunk)`。

7. **重启服务**
```bash
# 停止服务
Ctrl + C

# 重新启动
npm start
```

#### 本地模式
使用本地模式：
```bash
npm run dev  # 启动本地模式，支持 Ollama 本地模型
```
注意：本地模式下在线 API 不可用

### 项目文件结构

#### 样式文件组织
项目采用模块化的CSS文件组织方式，所有样式文件位于 `styles/` 目录下：

```
styles/
├── base.css          # 基础样式
│   ├── CSS变量定义（颜色、间距、圆角、阴影等）
│   ├── 重置样式
│   ├── 基础样式
│   └── 通用滚动条样式
│
├── layout.css        # 布局样式
│   ├── 主容器布局
│   ├── 侧边栏布局
│   ├── 主内容区布局
│   └── 输出容器布局
│
└── components/       # 组件样式
    ├── buttons.css   # 按钮样式
    │   ├── 基础按钮
    │   ├── 图标按钮
    │   ├── 警告按钮
    │   └── 浮动按钮
    │
    ├── cards.css     # 卡片样式
    │   ├── 提示词卡片
    │   ├── 段落卡片
    │   └── 卡片操作按钮
    │
    ├── dialogs.css   # 对话框样式
    │   ├── 编辑对话框
    │   └── 文件输入包装器
    │
    └── ports.css     # 连接相关样式
        ├── 端口容器
        ├── 连接端口
        ├── 连接线
        └── 端口标签
```

#### 样式设计原则
1. **变量统一管理**
   - 颜色系统：主色调、警告色、危险色等
   - 间距系统：从xs到xxl的统一间距
   - 圆角和阴影：统一的圆角和阴影定义

2. **模块化组织**
   - 每个文件职责单一
   - 相关样式集中管理
   - 便于维护和扩展

3. **命名规范**
   - 使用语义化的类名
   - 采用BEM命名方式
   - 避免样式冲突

4. **响应式设计**
   - 使用相对单位
   - 灵活的布局方案
   - 优雅的降级处理

#### 样式使用说明
1. 所有样式文件都在 index.html 中按顺序引入
2. base.css 必须最先引入，它包含了基础变量定义
3. 组件样式可以根据需要按需引入
4. 修改主题色等全局样式只需修改 base.css 中的变量
