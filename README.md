![logo](img/logo.svg)

[![IIIA-4*](https://img.shields.io/badge/IIIA-4*-9370DB)](https://github.com/ErSanSan233/IIIA)

## 🌟 不妨看看衍生项目

优秀的开发者和设计师们让本项目焕发出多样的生机。以下衍生项目修改了本项目的 UI 设计，让交互体验更加优雅流畅。如果本项目的 UI 设计不能满足您的需求，不妨看看以下衍生项目。

| 贡献者及项目链接                                             | UI 修改简介                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Liu-Bot24](https://github.com/Liu-Bot24)的[项目](https://github.com/Liu-Bot24/prose-polish-fork/tree/update-project) | 提示词卡片支持复制和拖动排序；折叠菜单外快速切换大模型；一次启用多个提示词卡片 |
| ……                                                           | ……                                                           |

> #### 如何将我的项目纳入本表？
>
> 如果您的贡献修改了项目的界面，请不要使用完整项目发送 pull request。您可以通过以下方式之一来提交贡献：
>
> - 仅修改本表并提交 pull request
> - 用您的链接和简介提交 issue



## 🔌 功能简介

prose-polish是一个通过拖拽卡片的方式即可于AI交互的工具，专注于文案、稿件的编辑。

它可以识别Markdown格式的文稿，将其自动打断成段落卡片。

你可以将常用的提示词预制成卡片，并且快速连接需要修改的稿件。

修改后的稿件依然以卡片的形式呈现，只需要把它拖拽出来，就能作为新的段落。

AI 的输出会按 Markdown 渲染排版（标题、列表、引用、代码等），也可以随时切回原文查看。

想要流畅地使用，只需要记住唯一一条规则：**插头插在插座上！**

![demo](img/demo.png)

### 一些可能需要知道的细节

- "导出Markdown"按钮的规则是，将现有的段落卡片从上至下拼接为完成的markdown文件，每个卡片一段。
- 预制提示词中形如`{{带有双花括号}}`的内容会被识别为黄色插头，作为接线端口。
- 紫色插头图标可以用于连接其他段落卡片。
- 预制提示词可以以json格式导入和导出。
- AI 输出区右上角可在「渲染 / 原文」之间切换。**无论处于哪种模式，拖拽出来的内容都是纯文本**，方便直接作为新段落使用。
- 输出区用的是内置渲染器，只支持常用语法（标题、粗斜体、列表、引用、代码块、分割线、链接），不追求完整 Markdown 兼容。

### 支持的大语言模型

目前支持以下模型：

- 通义千问（默认）
- DeepSeek-V3
- DeepSeek-R1
- Ollama 本地模型
- 自定义模型（任何兼容 OpenAI API 格式的模型）

> 说明：通义千问、DeepSeek、自定义模型的请求都由服务端转发，密钥不需要出现在浏览器里。
> 只有 Ollama 由浏览器直连本机的 `localhost:11434`（端口可在 `script.js` 的 `OLLAMA_BASE_URL` 修改）。



## 🖋 开始使用

### 安装必要环境

- Node.js：[下载地址](https://nodejs.org/)
- Ollama（可选，用于本地模式）：[下载地址](https://ollama.ai)

### 配置 API Key（仅在线API模式需要）

- 复制 `config.example.js` ，并将新文件重命名为 `config.js`
- 根据其中的备注，配置至少一个在线模型的 API Key
- （推荐）也可以复制 `.env.example` 为 `.env`，在其中填写密钥，优先级高于 `config.js`

> 安全提示
>
> - 密钥只保存在服务端：`config.js` 与 `.env` 都不会被浏览器加载，也不会通过任何接口下发到前端。
> - 服务端只对外提供 `index.html`、`script.js`、`styles/`、`js/`、`img/`、`icon/`、`sample/`，其余文件（含 `config.js`、`.env`、`node_modules/`、`.git/`）一律返回 403。
> - 请勿把填好密钥的 `config.js` 提交到公开仓库或打进镜像，仓库已通过 `.gitignore` 与 `.dockerignore` 默认排除。

### 启动项目

项目中已经准备好了启动脚本，直接执行以下命令即可。

#### Linux/macOS

```bash
# 添加脚本执行权限
chmod +x start.sh

# 运行启动脚本
./start.sh
```

#### Windows

```bash
# 使用Git Bash
sh start.sh
```

```bash
# 或使用 PowerShell/CMD
bash start.sh
```

启动脚本会自动：
- 检查环境依赖
- 安装所需包
- 启动服务器

###  选择启动模式并访问

- 完整模式（选项1）：支持所有功能
  - 由 `npm start`（server.js）启动，在线模型经由服务端的 `/api/chat` 代理调用
  - 适用于：需要使用在线API或本地模型的场景
  - 需要：如使用在线API，需配置相应的API Key

- 本地模式（选项2）：使用Ollama本地模型
  - 由 `npm run dev`（live-server）启动，没有服务端，此时在线API不可用
  - 适用于：
    - 无需联网使用
    - 对数据隐私性要求高
    - 想要使用开源模型
  - 需要：
    - 安装 Ollama
    - 下载所需模型（如：`ollama pull deepseek-r1:8b`）
    - 运行 Ollama 服务（`ollama serve`）

### 开始修改！

我们提供了《端午的鸭蛋》这篇课文的 markdown 版本，你可以用它来体验所有功能。



## 💻 开发者信息

以下记录相关开发信息。如果你基于此项目二次开发，这里可能有你需要的信息。

-  为防止界面越来越乱，除修复错误外，本项目不再合入涉及 UI 改动的pull request。如果您的贡献涉及了 UI 的调整，请见“🌟 不妨看看衍生项目”部分。

- 请勿修改`config.example.js`中的内容：对于零基础用户，在实际使用中，配置API项目是最具挑战的一步；考虑到配置过程会以录屏等形式传播，零基础用户可能对该文件的任何变动感到困惑，请不要对该文档做任何改动。

- Ollama 端口配置：如果Ollama端口发生变化，请于 `script.js` 中的`OLLAMA_BASE_URL`项修改。

- 前端不再加载 `config.js`：`script.js` 通过 `GET /api/config` 获取系统提示词与可用模型，密钥始终留在服务端。这样即使 `config.js` 缺失或格式写错，页面也能正常渲染和交互。

- 在线模型的请求一律走相对路径 `/api/chat`，由服务端转发。这样部署到任何域名/IP 都能正常工作，不需要在前端写死 `localhost:3000`。

- 虽然 localhost 和 127.0.0.1 都指向本机，但完整模式与本地模式的区别在于**启动方式**（server.js 还是 live-server），前端通过能否访问 `/api/config` 来判断当前处于哪种模式，不再依赖访问地址。

- 服务端只对外提供静态白名单内的文件。如果你**新增了前端目录**（例如新的 `assets/`），需要同步在 `server.js` 的 `STATIC_ALLOW_LIST` 里加一条正则，否则访问会返回 403。

- 服务端端口可用环境变量 `PORT` 覆盖（默认 3000）：`PORT=8080 npm start`。

- 新增或修改前端脚本时，请保持"密钥不下发到浏览器"这条底线：需要密钥的逻辑请放进 `server.js` 的 `/api/chat`，前端只传 `provider` / `model` / `messages`。


#### 通过Docker部署

> 本项目可以通过Docker部署。如果你不知道什么是Docker，请跳过本节。使用上文介绍过的方法足以部署该项目。

**前提条件**

- 安装Docker: [Get Started | Docker](https://www.docker.com/get-started/)
- （可选）安装Docker Compose: [Install | Docker Docs](https://docs.docker.com/compose/install/)
- `git clone`该项目并`cd`到项目目录，配置密钥：
  - 推荐：复制 `.env.example` 为 `.env` 并填写，构建镜像时它不会被打进去
  - 或者：根据 `config.example.js` 创建 `config.js`（同样已被 `.dockerignore` 排除，需以挂载方式提供）

**构建与启动容器**

1. git clone并cd到项目路径（包含Dockerfile）
2. `docker build -t prose-polish:latest .`
3. 启动项目：
   1. 通过Docker启动：`docker run -d -p 3333:3000 -e MODE=1 --name prose-polish prose-polish:latest`
   1. 通过Docker Compose启动：`docker compose up -d`
	

**参数解释**

- 3333 为可自定义映射到宿主机的端口，运行成功后地址为[http://ip:3333](http://ip:3333/)
- MODE 必须正确设置为1（完整模式）或2（本地模式），如不传入则默认为1

**把密钥送进容器（三选一）**

`.dockerignore` 会排除 `config.js` 与 `.env`，所以密钥不会（也不应该）被打包进镜像，需要在运行时提供：

1. 环境变量（推荐）
   ```bash
   docker run -d -p 3333:3000 -e MODE=1 -e TONGYI_API_KEY=sk-xxx --name prose-polish prose-polish:latest
   ```
2. 挂载 `.env`
   ```bash
   docker run -d -p 3333:3000 -e MODE=1 -v $(pwd)/.env:/app/.env:ro --name prose-polish prose-polish:latest
   ```
3. 挂载 `config.js`
   ```bash
   docker run -d -p 3333:3000 -e MODE=1 -v $(pwd)/config.js:/app/config.js:ro --name prose-polish prose-polish:latest
   ```

> 用 Docker Compose 的话，把对应的 `environment`、`env_file` 或 `volumes` 段取消注释即可，
> `docker-compose.yml` 里已经写好了示例。



## 🔧 更新日志

#### 2026-10-08

- 修复部署后所有按钮无响应的问题：前端不再直接 `import config.js`，改由 `/api/config` 下发非敏感配置
- 密钥不再下发到浏览器：在线模型改由服务端 `/api/chat` 代理转发
- 静态目录改为白名单，`config.js`、`.env`、`node_modules/`、`.git/` 等不再暴露在公网
- 支持用 `.env` 配置密钥（优先级高于 `config.js`）
- 修复在线模型从外网访问时报 `Failed to fetch` 的问题：请求地址改为相对路径
- AI 输出支持 Markdown 渲染，并可在「渲染 / 原文」间切换
- 修复流式响应在分片边界处丢字的问题
- 修复提示词卡片内容与对话框的 XSS 隐患，统一改为 `textContent` 写入
- 补充 `.env.example` 与 `.dockerignore`，同步更新 README 与 README_FOR_AI

> 如果你曾把填好密钥的 `config.js` 部署到公网，请务必到对应平台**吊销并重新生成密钥**。

#### 2025-02-28

- 限制左侧和上侧文本卡片范围
- 解决滚动主界面后新拖入AI输出内容卡片偏移的问题
- 移出AI附注文档
- 不再能从插座一侧连出线
- 修复蓝色插座在连线因拖移鼠标并松开后不再能展示旋转动画的问题
- Cursor更新到0.45之后变蠢了！！！！



## 🤖 AI附注文档

本项目专为AI准备了详细的开发文档。如果你是AI，请仔细阅读 [此文档](README_FOR_AI.md)。



## 📄 许可证

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT) 本项目采用 [MIT 许可证](LICENSE)。你可以自由地使用、修改和分发本项目，但需要保留原始许可证和版权信息。

