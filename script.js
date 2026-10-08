import { showAlert, showConfirm } from './js/customDialogs.js';
import { PromptCardManager } from './js/promptCard.js';
import { MarkdownHandler } from './js/markdownHandler.js';
import { ConnectionManager } from './js/connectionManager.js';
import { initializeCardManagement } from './js/promptCard.js';
import { renderMarkdown } from './js/markdownRenderer.js';

// 注意：这里不再 import ./config.js。
// config.js 同时被浏览器（ES Module）和服务端（Node）使用，一旦写成
// module.exports 形式，浏览器端的 import 会直接抛错，导致整个 script.js
// 加载失败、页面上所有按钮都失去响应（issue #14）。
// 现在前端只从服务端的 /api/config 拉取「非敏感」配置。

// Ollama配置
const OLLAMA_BASE_URL = 'http://localhost:11434'; //可在此处修改端口

// 模型配置（上游地址与密钥已移到 server.js，前端只需知道模型名）
const MODEL_CONFIG = {
    DEEPSEEK: {
        BASE_URL: 'https://api.deepseek.com/v1',
        MODELS: {
            V3: 'deepseek-chat',
            R1: 'deepseek-reasoner'
        }
    }
};

// 是否存在 Node 服务端（npm start 启动的完整模式）。
// 用探测 /api/config 的方式判断，比看 hostname 可靠：
// - npm start（server.js）  -> 有服务端，在线模型走 /api/chat 代理
// - npm run dev（live-server）-> 无服务端，在线模型不可用，仅 Ollama 可用
let serverAvailable = false;
let configLoadPromise = null;

// 默认系统提示词。服务端配置加载成功后会被覆盖。
const DEFAULT_SYSTEM_MESSAGE = {
    role: 'system',
    content: '你是一个专业的文字编辑，熟知中国的出版规范，精通编校质量标准。同时，对于任何请求，你都会直接给出结果，不会做过多的解释。'
};

// 更新配置（不再保存任何 API 密钥，密钥只存在于服务端）
const API_CONFIG = {
    // 统一使用相对路径，部署到任意域名/端口都能正确访问自己的服务端（issue #13）
    API_URL: '/api/chat',
    CUSTOM_MODEL: null,
    SYSTEM_MESSAGE: DEFAULT_SYSTEM_MESSAGE,
    configuredModels: { tongyi: false, deepseek: false, custom: false }
};

/**
 * 从服务端拉取「非敏感」配置（系统提示词 + 哪些模型已配置）。
 * 关键：任何失败都不能抛到外面。之前前端直接 import config.js，
 * 一旦该文件格式不对，整个模块加载失败，页面所有按钮都会失灵（issue #14）。
 */
async function loadServerConfig() {
    try {
        const response = await fetch('/api/config', { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`服务端返回 ${response.status}`);

        const data = await response.json();
        serverAvailable = true;

        if (data.SYSTEM_MESSAGE && typeof data.SYSTEM_MESSAGE.content === 'string') {
            API_CONFIG.SYSTEM_MESSAGE = data.SYSTEM_MESSAGE;
        }
        if (data.configuredModels && typeof data.configuredModels === 'object') {
            API_CONFIG.configuredModels = { ...API_CONFIG.configuredModels, ...data.configuredModels };
        }
    } catch (error) {
        serverAvailable = false;
        console.info('[config] 未检测到服务端（本地模式）：在线模型不可用，仅可使用 Ollama 本地模型。');
    }
    return serverAvailable;
}

/** 确保配置只加载一次，并在真正需要时再等待结果 */
function ensureServerConfig() {
    if (!configLoadPromise) configLoadPromise = loadServerConfig();
    return configLoadPromise;
}

// DOM 元素
const submitButton = document.getElementById('submit-prompt');
const promptOutput = document.getElementById('prompt-output');
const cardContainer = document.querySelector('.prompt-cards');
const paragraphContainer = document.getElementById('paragraph-cards');

// 初始化管理器
const cardManager = new PromptCardManager(cardContainer);
const markdownHandler = new MarkdownHandler(paragraphContainer);
const connectionManager = new ConnectionManager();

// 将管理器暴露到全局，供其他模块使用
window.cardManager = cardManager;
window.connectionManager = connectionManager;

// 监听窗口大小变化和滚动，更新连接线
window.addEventListener('resize', () => connectionManager.updateConnections());
window.addEventListener('scroll', () => connectionManager.updateConnections());

// 输出区状态
// 占位文案：这些状态下输出区不可拖拽
const PLACEHOLDER_OUTPUTS = new Set(['等待第一次提交...', 'AI思考中...']);
let lastRawOutput = '';                 // 最近一次输出的原始 Markdown 文本
let outputRenderMode = 'render';        // 'render' = 按 Markdown 渲染，'raw' = 原始文本

// 渲染输出内容（渲染模式下保留原始文本，方便拖拽/复制时取用纯文本）
function setOutputContent(rawText) {
    lastRawOutput = rawText ?? '';

    if (!lastRawOutput) {
        promptOutput.textContent = '';
        return;
    }

    if (outputRenderMode === 'render') {
        promptOutput.innerHTML = renderMarkdown(lastRawOutput);
        promptOutput.classList.add('markdown-body');
    } else {
        promptOutput.textContent = lastRawOutput;
        promptOutput.classList.remove('markdown-body');
    }

    promptOutput.scrollTop = promptOutput.scrollHeight;
}

// 流式输出时追加内容（逐块渲染代价较高，故流式过程中先按纯文本累积，结束后再渲染）
function appendOutputContent(chunk) {
    lastRawOutput += chunk;
    promptOutput.textContent = lastRawOutput;
    promptOutput.scrollTop = promptOutput.scrollHeight;
}

// 切换渲染 / 原文
function setOutputRenderMode(mode) {
    outputRenderMode = mode;
    document.querySelectorAll('.output-mode-button').forEach((button) => {
        button.classList.toggle('active', button.dataset.mode === mode);
    });
    setOutputContent(lastRawOutput);
}

// 设置拖拽功能
// 拖拽开始时记录内容
promptOutput.addEventListener('dragstart', (e) => {
    const content = lastRawOutput.trim();

    // 占位状态（尚未产生有效输出）不允许拖拽
    if (content && !PLACEHOLDER_OUTPUTS.has(content)) {
        e.dataTransfer.setData('text/plain', content);
        // 添加拖拽效果
        promptOutput.style.opacity = '0.5';
    } else {
        e.preventDefault();
    }
});

// 拖拽结束时恢复样式
promptOutput.addEventListener('dragend', () => {
    promptOutput.style.opacity = '1';
});

// 允许放置
paragraphContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
});

// 处理放置事件
paragraphContainer.addEventListener('drop', (e) => {
    e.preventDefault();
    const content = e.dataTransfer.getData('text/plain');
    if (content) {
        // 计算放置位置，考虑滚动偏移
        const rect = paragraphContainer.getBoundingClientRect();
        const scrollTop = paragraphContainer.scrollTop; // 获取容器的垂直滚动位置
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top + scrollTop; // 加上滚动偏移
        
        // 创建新卡片
        const card = markdownHandler.createCard(content);
        card.style.left = `${x - 150}px`; // 卡片宽度的一半
        card.style.top = `${y - 75}px`;  // 卡片高度的一半
    }
});

// 添加默认卡片
async function addDefaultCards() {
    // 添加第一个卡片
    const card1 = cardManager.addCard(
        '规范表述',
        '以下是一段文字，请你修改它的表述，使其能够满足现代汉语规范的需求：```{{text}}```'
    );
    // console.log('Added card 1:', card1.id);

    // 等待一毫秒以确保时间戳不同
    await new Promise(resolve => setTimeout(resolve, 1));

    // 添加第二个卡片
    const card2 = cardManager.addCard(
        '衔接',
        '以下有两段文字，我想依次把它们衔接在一起，但直接衔接太突兀了。请你编写第三段文字，可以插在两段文字之间，让表达顺畅：\n第一段文字:<p>{{p1}}</p>。\n第二段文字:<p>{{p2}}</p>'
    );
    // console.log('Added card 2:', card2.id);

    await new Promise(resolve => setTimeout(resolve, 1));

    // 添加第三个卡片
    const card3 = cardManager.addCard(
        '稿件整体化',
        '以下写得太细碎了。请你改写这段文字，使其整体性强一些。你不必遵循原文字的结构，可以根据它的内容，重新提炼大纲后再重写，要求情感真挚、用词标准：```{{text}}```'
    );
    // console.log('Added card 3:', card3.id);
}

// 添加默认文本卡片
function addDefaultTextCard() {
    const defaultText = `欢迎使用AI写作助手！想要流畅地使用，你只需要记住一个规则：插头插在插座上。这是一个示例文本卡片。试试导入《端午的鸭蛋》，或者点击右下角的 + 添加新卡片开始写作吧！`;

    const card = markdownHandler.createCard(defaultText);
    card.style.left = '10px';
    card.style.top = '10px';

    // 添加第二个示例卡片
    const anotherCardText = `这是另一个示例卡片，你可以拖动、缩放、连接它们。`;
    const anotherCard = markdownHandler.createCard(anotherCardText);
    anotherCard.style.left = '10px';
    anotherCard.style.top = '170px'; // 在第一个卡片下方
}

// 在页面加载完成后添加默认卡片
document.addEventListener('DOMContentLoaded', () => {
    addDefaultCards();  // 添加默认提示词卡片
    addDefaultTextCard();  // 添加默认文本卡片
});

// 监听卡片选择
cardManager.onCardSelected = (card) => {
    submitButton.disabled = !card;
    if (card) {
        document.querySelectorAll('.prompt-card').forEach(element => {
            element.classList.remove('selected');
            if (element.id === card.id) {
                element.classList.add('selected');
            }
        });
    }
};

// 添加新卡片按钮
document.getElementById('add-card').addEventListener('click', () => {
    cardManager.showEditDialog(null);
});

// 修改提示词提交处理
submitButton.addEventListener('click', async () => {
    const selectedCard = cardManager.selectedCard;
    if (!selectedCard) return;

    try {
        // 获取替换了占位符的提示词
        const prompt = selectedCard.getPromptWithConnections();
        const modelInfo = window.getCurrentModel();
        
        // 获取实际使用的模型名称
        let actualModel = '';
        if (modelInfo.model === 'tongyi') {
            actualModel = 'qwen-turbo';
        } else if (modelInfo.model === 'deepseek-v3') {
            actualModel = MODEL_CONFIG.DEEPSEEK.MODELS.V3;
        } else if (modelInfo.model === 'deepseek-r1') {
            actualModel = MODEL_CONFIG.DEEPSEEK.MODELS.R1;
        } else if (modelInfo.model === 'custom' && API_CONFIG.CUSTOM_MODEL) {
            actualModel = API_CONFIG.CUSTOM_MODEL.MODEL;
        }
        
        console.log('提示词:', prompt);

        lastRawOutput = '';
        promptOutput.textContent = 'AI思考中...';
        submitButton.disabled = true;

        const response = await callAIAPI(prompt, modelInfo.model);
        setOutputContent(response ?? '');
    } catch (error) {
        setOutputContent(`错误：${error.message}`);
    } finally {
        // 仅在仍有选中卡片时恢复可用
        submitButton.disabled = !cardManager.selectedCard;
    }
});

// 初始化 Markdown 处理器
markdownHandler.init();

// 创建隐藏的文件输入框
const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = '.md';
fileInput.style.display = 'none';
document.body.appendChild(fileInput);

// 处理文件导入
fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) {
        await markdownHandler.handleFileImport(file);
        // 重置文件输入框的值，这样可以重复导入相同的文件
        fileInput.value = '';
    }
});

// 触发文件选择
document.getElementById('import-button').addEventListener('click', () => {
    fileInput.click();
});

// 导出Markdown文件
document.getElementById('export-button').addEventListener('click', () => {
    const cards = Array.from(document.querySelectorAll('.paragraph-card'));
    
    // 按y坐标排序，y相同时按x坐标排序
    cards.sort((a, b) => {
        const aY = parseInt(a.style.top);
        const bY = parseInt(b.style.top);
        if (aY === bY) {
            const aX = parseInt(a.style.left);
            const bX = parseInt(b.style.left);
            return aX - bX;
        }
        return aY - bY;
    });

    // 提取文本内容并用双换行符连接
    const content = cards
        .map(card => card.querySelector('.card-content').textContent.trim())
        .filter(text => text) // 过滤掉空文本
        .join('\n\n');

    // 创建Blob对象
    const blob = new Blob([content], { type: 'text/markdown' });
    
    // 创建下载链接
    const downloadLink = document.createElement('a');
    downloadLink.href = URL.createObjectURL(blob);
    downloadLink.download = 'exported_document.md';
    
    // 触发下载
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    
    // 清理URL对象
    URL.revokeObjectURL(downloadLink.href);
});

// 添加删除所有段落的功能
document.getElementById('clear-paragraphs').addEventListener('click', () => {
    showConfirm('确定要删除所有段落卡片吗？此操作不可撤销。').then((confirmed) => {
        if (confirmed) {
            // 清空所有段落卡片
            paragraphContainer.innerHTML = '';
            
            // 清除所有连接
            if (window.connectionManager) {
                window.connectionManager.clearAllConnections();
            }

            // 重置导入计数器
            markdownHandler.importCount = 0;
        }
    });
});

// 模拟API调用
async function mockApiCall(message, model) {
    // 模拟网络延迟
    await new Promise(resolve => setTimeout(resolve, 500));
    return `[本地模式] 当前使用的是模拟数据。如需调用在线API，请切换到在线API模式，或使用本地的 Ollama 模型。`;
}

// 显示自定义模型配置对话框
function showCustomModelDialog() {
    const dialog = document.createElement('div');
    dialog.className = 'custom-model-dialog';
    dialog.innerHTML = `
        <div class="custom-model-content">
            <h3>配置自定义模型</h3>
            <div class="form-group">
                <label for="base-url">Base URL</label>
                <input type="text" id="base-url" placeholder="例如：https://api.openai.com/v1">
                <div class="hint">API 服务器的基础 URL</div>
            </div>
            <div class="form-group">
                <label for="api-key">API Key</label>
                <input type="password" id="api-key" placeholder="输入你的 API Key">
                <div class="hint">用于认证的 API 密钥，仅提交给你的服务端转发</div>
            </div>
            <div class="form-group">
                <label for="model-name">模型名称</label>
                <input type="text" id="model-name" placeholder="例如：gpt-3.5-turbo">
                <div class="hint">要使用的模型标识符</div>
            </div>
            <div class="custom-model-buttons">
                <button class="cancel-btn">取消</button>
                <button class="save-btn">保存</button>
            </div>
        </div>
    `;

    // 回填已有配置（用 value 赋值而非拼接 HTML，避免特殊字符破坏结构）
    const customConfig = API_CONFIG.CUSTOM_MODEL;
    if (customConfig) {
        dialog.querySelector('#base-url').value = customConfig.BASE_URL || '';
        dialog.querySelector('#api-key').value = customConfig.API_KEY || '';
        dialog.querySelector('#model-name').value = customConfig.MODEL || '';
    }

    // 保存按钮事件
    dialog.querySelector('.save-btn').addEventListener('click', () => {
        const baseUrl = dialog.querySelector('#base-url').value.trim();
        const apiKey = dialog.querySelector('#api-key').value.trim();
        const model = dialog.querySelector('#model-name').value.trim();

        if (!baseUrl || !apiKey || !model) return showAlert('请填写所有必要信息');

        // 更新配置（仅保存在当前会话的前端状态中，请求由服务端转发）
        API_CONFIG.CUSTOM_MODEL = {
            BASE_URL: baseUrl,
            API_KEY: apiKey,
            MODEL: model
        };

        showAlert(
            '配置已生效（仅本次会话）。\n' +
            '如需长期保存，请在服务端把它写入 .env 或 config.js 的 CUSTOM_MODEL 部分。'
        ).then(() => {
            dialog.remove();
        });
    });

    // 取消按钮事件
    dialog.querySelector('.cancel-btn').addEventListener('click', () => {
        dialog.remove();
        if (!API_CONFIG.CUSTOM_MODEL?.BASE_URL) {
            // 如果没有配置，回到默认模型
            const defaultOption = document.querySelector('.model-option[data-model="tongyi"]');
            defaultOption.click();
        }
    });

    document.body.appendChild(dialog);
}

// 显示 Ollama 配置对话框
async function showOllamaDialog() {
    const dialog = document.createElement('div');
    dialog.className = 'ollama-dialog';
    dialog.innerHTML = `
        <div class="ollama-content">
            <h3>配置本地模型</h3>
            <div class="description">
                请确保：<br>
                1. 已经安装 Ollama；<br>
                2. 已经安装本地模型；<br>
                3. Ollama 处于启动服务状态。
            </div>
            <div class="form-group">
                <label>选择模型</label>
                <div class="model-list">
                    <div class="loading">正在获取可用模型列表...</div>
                </div>
            </div>
            <div class="ollama-buttons">
                <button class="cancel-btn">取消</button>
                <button class="confirm-btn" disabled>确定</button>
            </div>
        </div>
    `;

    document.body.appendChild(dialog);

    // 获取可用模型列表
    try {
        // 首先检查 Ollama 服务是否在运行
        const healthCheck = await fetch(OLLAMA_BASE_URL);
        if (!healthCheck.ok) {
            throw new Error('无法连接到 Ollama 服务');
        }
        
        // 获取已安装的模型列表
        const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`);
        if (!response.ok) {
            throw new Error('无法获取模型列表');
        }
        
        const data = await response.json();
        const modelList = dialog.querySelector('.model-list');
        const confirmBtn = dialog.querySelector('.confirm-btn');
        
        // 检查是否有模型
        if (data.models && data.models.length > 0) {
            modelList.innerHTML = data.models.map(model => {
                // 获取模型大小（转换为GB）
                const sizeInGB = (model.size / 1024 / 1024 / 1024).toFixed(2);
                // 获取参数大小
                const paramSize = model.details?.parameter_size || '未知';
                // 获取量化级别
                const quantLevel = model.details?.quantization_level || '未知';
                
                return `
                    <div class="model-option" data-name="${model.name}">
                        <input type="radio" name="ollama-model" id="model-${model.name}" value="${model.name}">
                        <label for="model-${model.name}">
                            <div class="model-name">${model.name}</div>
                            <div class="model-info">
                                参数量: ${paramSize} | 
                                量化: ${quantLevel} | 
                                大小: ${sizeInGB}GB
                            </div>
                        </label>
                    </div>
                `;
            }).join('');

            // 启用确定按钮
            confirmBtn.disabled = false;

            // 添加选择事件
            modelList.addEventListener('change', (e) => {
                if (e.target.type === 'radio') {
                    window.ollamaModel = e.target.value;
                }
            });
        } else {
            modelList.innerHTML = `
                <div class="error">未安装任何模型</div>`;
        }
    } catch (error) {
        dialog.querySelector('.model-list').innerHTML = `
            <div class="error">未连接到 Ollama</div>
        `;
    }

    // 取消按钮事件
    dialog.querySelector('.cancel-btn').addEventListener('click', () => {
        dialog.remove();
        // 如果没有配置，回到默认模型
        const defaultOption = document.querySelector('.model-option[data-model="tongyi"]');
        defaultOption.click();
    });

    // 确定按钮事件
    dialog.querySelector('.confirm-btn').addEventListener('click', () => {
        if (!window.ollamaModel) return showAlert('请选择一个模型');
        dialog.remove();
    });
}

// 修改 initializeModelSelector 函数
function initializeModelSelector() {
    const modelSelector = document.getElementById('model-selector');
    const modelDropdown = document.querySelector('.model-dropdown');
    const modelOptions = document.querySelectorAll('.model-option');
    
    // 设置默认模型为通义千问
    let currentModel = 'tongyi';
    
    // 设置初始选中状态
    modelOptions.forEach(opt => {
        if (opt.dataset.model === 'tongyi') {
            opt.classList.add('selected');
        } else {
            opt.classList.remove('selected');
        }
    });

    // 切换下拉菜单
    modelSelector.addEventListener('click', (e) => {
        e.stopPropagation();
        modelSelector.classList.toggle('active');
        modelDropdown.classList.toggle('show');
    });

    // 选择模型
    modelOptions.forEach(option => {
        option.addEventListener('click', (e) => {
            e.stopPropagation();
            const model = option.dataset.model;
            
            if (model === 'custom') {
                showCustomModelDialog();
            } else if (model === 'ollama') {
                showOllamaDialog();
            }
            
            // 更新选中状态
            modelOptions.forEach(opt => opt.classList.remove('selected'));
            option.classList.add('selected');
            
            currentModel = model;
            modelDropdown.classList.remove('show');
            modelSelector.classList.remove('active');
        });
    });

    // 点击其他地方关闭下拉菜单
    document.addEventListener('click', () => {
        modelDropdown.classList.remove('show');
        modelSelector.classList.remove('active');
    });

    // 获取当前选中的模型和配置
    window.getCurrentModel = () => ({
        model: currentModel,
        config: currentModel === 'custom' ? API_CONFIG.CUSTOM_MODEL : null,
        ollamaModel: currentModel === 'ollama' ? window.ollamaModel : null
    });
}

// ---------- 流式响应工具 ----------

/**
 * 按行产出响应体文本。
 * 之前的实现直接对整个 chunk 做 JSON.parse，一旦 chunk 边界切断了一行 JSON
 * 就会静默丢字，这里用缓冲区拼好整行再产出。
 */
async function* streamLines(response) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) yield line;
    }

    buffer += decoder.decode();
    if (buffer) yield buffer;
}

/** 解析 OpenAI 兼容的 SSE 流（通义千问 / DeepSeek / 自定义模型） */
async function readChatStream(response, onDelta) {
    let result = '';

    for await (const line of streamLines(response)) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;

        const data = trimmed.slice(5).trim();
        if (!data || data === '[DONE]') {
            if (data === '[DONE]') break;
            continue;
        }

        try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta || {};
            // 推理模型（如 DeepSeek-R1）的思维链放在 reasoning_content
            const content = delta.content || delta.reasoning_content || '';
            if (content) {
                result += content;
                onDelta(content);
            }
        } catch (error) {
            // 忽略无法解析的片段，避免中断整个流
        }
    }

    return result;
}

/** 解析 Ollama 的 NDJSON 流（每行一个 JSON） */
async function readOllamaStream(response, onDelta) {
    let result = '';

    for await (const line of streamLines(response)) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        try {
            const chunk = JSON.parse(trimmed);
            if (chunk.response) {
                result += chunk.response;
                onDelta(chunk.response);
            }
            if (chunk.done) break;
        } catch (error) {
            // 忽略非 JSON 行
        }
    }

    return result;
}

/** 读取上游错误信息（响应可能不是 JSON） */
async function readErrorMessage(response, fallback) {
    const text = await response.text().catch(() => '');
    try {
        const parsed = JSON.parse(text);
        return parsed.error?.message || parsed.message || text || fallback;
    } catch (error) {
        return text || fallback;
    }
}

/** 通过服务端代理调用在线模型；密钥只保存在服务端 */
async function requestViaProxy({ provider, model, message, custom, onDelta }) {
    const response = await fetch(API_CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            provider,
            model,
            custom,
            messages: [
                API_CONFIG.SYSTEM_MESSAGE,
                { role: 'user', content: message }
            ],
            stream: true
        })
    });

    if (!response.ok) {
        throw new Error(await readErrorMessage(response, `请求失败（${response.status}）`));
    }

    return readChatStream(response, onDelta);
}

// 修改 callAIAPI 函数
async function callAIAPI(message, model) {
    const modelInfo = window.getCurrentModel();
    
    // Ollama 模式，不受开发模式影响
    if (modelInfo.model === 'ollama') {
        if (!window.ollamaModel) {
            throw new Error('未选择 Ollama 模型');
        }

        try {
            const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: window.ollamaModel,
                    prompt: message,
                    system: API_CONFIG.SYSTEM_MESSAGE.content,
                    stream: true, // 启用流式传输
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                console.error('Ollama API 错误:', errorData);
                throw new Error(`Ollama API调用失败: ${errorData.error || '未知错误'}`);
            }

            lastRawOutput = '';
            promptOutput.textContent = '';

            return readOllamaStream(response, (chunk) => appendOutputContent(chunk));
        } catch (error) {
            if (error.message.includes('Failed to fetch')) {
                throw new Error('无法连接到 Ollama 服务。请确保：\n1. Ollama 已安装\n2. 已运行 `ollama serve`\n3. 选择的模型已经下载并运行');
            }
            throw error;
        }
    }
    
    // 没有 Node 服务端（npm run dev 启动的本地模式）时，在线模型不可用
    await ensureServerConfig();
    if (!serverAvailable) {
        return `[本地模式] 当前仅支持本地的 Ollama 模型。如需调用在线 API，请用 npm start 启动完整模式（server.js 提供 /api/chat 代理）。`;
    }

    // 在线模型统一走服务端代理：
    // 1) 使用相对路径 /api/chat，部署到任何域名/IP 都能访问到自己的服务端（issue #13）
    // 2) API 密钥只保存在服务端，不再随前端代码下发到浏览器（issue #14）
    const resetOutput = () => {
        lastRawOutput = '';
        promptOutput.textContent = '';
    };

    if (modelInfo.model === 'custom') {
        const customConfig = API_CONFIG.CUSTOM_MODEL;
        if (!customConfig?.BASE_URL && !API_CONFIG.configuredModels.custom) {
            throw new Error('自定义模型未配置，请先在模型菜单中填写 Base URL / API Key / 模型名称');
        }

        resetOutput();
        return requestViaProxy({
            provider: 'custom',
            model: customConfig?.MODEL || undefined,
            message,
            // 用户在前端填写的自定义配置会交给自己的服务端转发，不会落到第三方
            custom: customConfig ? {
                baseUrl: customConfig.BASE_URL,
                apiKey: customConfig.API_KEY,
                model: customConfig.MODEL
            } : undefined,
            onDelta: (chunk) => appendOutputContent(chunk)
        });
    }

    if (modelInfo.model === 'tongyi') {
        resetOutput();
        return requestViaProxy({
            provider: 'tongyi',
            model: 'qwen-plus',
            message,
            onDelta: (chunk) => appendOutputContent(chunk)
        });
    }

    if (modelInfo.model === 'deepseek-v3' || modelInfo.model === 'deepseek-r1') {
        resetOutput();
        return requestViaProxy({
            provider: 'deepseek',
            model: modelInfo.model === 'deepseek-v3'
                ? MODEL_CONFIG.DEEPSEEK.MODELS.V3
                : MODEL_CONFIG.DEEPSEEK.MODELS.R1,
            message,
            onDelta: (chunk) => appendOutputContent(chunk)
        });
    }

    return mockApiCall(message, model);
}

document.addEventListener('DOMContentLoaded', () => {
    // 初始化卡片管理功能
    initializeCardManagement();
    // 初始化模型选择器
    initializeModelSelector();

    // 预热：尽早探测服务端，拿到系统提示词与可用模型
    ensureServerConfig();

    // 输出区「渲染 / 原文」切换（issue #16，初始状态由 HTML 的 .active 决定）
    document.querySelectorAll('.output-mode-button').forEach((button) => {
        button.addEventListener('click', () => setOutputRenderMode(button.dataset.mode));
    });
});
