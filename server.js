const express = require('express');
const cors = require('cors');
const path = require('path');
const { Readable } = require('stream');
const { getServerConfig } = require('./server-config.js');

const app = express();
const port = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const CONFIG = getServerConfig();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

/**
 * 静态资源白名单。
 * 之前使用 express.static(__dirname) 会把 config.js（含 API 密钥）、.env、
 * node_modules 甚至 .git 整个目录暴露在公网，这里只允许前端真正需要的文件。
 * 如需新增静态目录，在此数组中补一条正则即可。
 */
const STATIC_ALLOW_LIST = [
    /^\/$/,
    /^\/index\.html$/,
    /^\/script\.js$/,
    /^\/styles\//,
    /^\/js\//,
    /^\/img\//,
    /^\/icon\//,
    /^\/sample\//
];

app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();

    const pathname = decodeURIComponent(req.path);

    // 接口路由不受静态白名单限制
    if (pathname.startsWith('/api/')) return next();

    const allowed = STATIC_ALLOW_LIST.some((pattern) => pattern.test(pathname));
    if (!allowed) {
        return res.status(403).type('text/plain; charset=utf-8').send('403 Forbidden');
    }
    next();
});

app.use(express.static(path.join(ROOT_DIR, '.'), {
    index: 'index.html',
    extensions: false
}));

/**
 * 下发前端必需的配置。
 * 注意：只返回系统提示词和「哪些模型已配置」，绝不返回任何密钥。
 */
app.get('/api/config', (req, res) => {
    res.json({
        SYSTEM_MESSAGE: CONFIG.SYSTEM_MESSAGE,
        configuredModels: {
            tongyi: Boolean(CONFIG.TONGYI_API_KEY),
            deepseek: Boolean(CONFIG.DEEPSEEK_API_KEY),
            custom: Boolean(CONFIG.CUSTOM_MODEL.BASE_URL && CONFIG.CUSTOM_MODEL.API_KEY)
        }
    });
});

/** 根据 provider 解析上游地址与密钥（密钥只在这里出现，不下发到浏览器） */
function resolveUpstream(provider, requestedModel, override) {
    const overrideData = override && typeof override === 'object' ? override : {};

    if (provider === 'tongyi') {
        if (!CONFIG.TONGYI_API_KEY) throw new Error('服务端未配置 TONGYI_API_KEY');
        return {
            url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
            apiKey: CONFIG.TONGYI_API_KEY,
            model: requestedModel || 'qwen-plus',
            authStyle: 'bearer'
        };
    }

    if (provider === 'deepseek') {
        if (!CONFIG.DEEPSEEK_API_KEY) throw new Error('服务端未配置 DEEPSEEK_API_KEY');
        return {
            url: 'https://api.deepseek.com/v1/chat/completions',
            apiKey: CONFIG.DEEPSEEK_API_KEY,
            model: requestedModel || 'deepseek-chat',
            authStyle: 'bearer'
        };
    }

    if (provider === 'custom') {
        // 自定义模型：优先使用用户在前端填写的配置，
        // 未填写时回退到服务端 config.js / 环境变量里的 CUSTOM_MODEL。
        const baseUrl = overrideData.baseUrl || CONFIG.CUSTOM_MODEL.BASE_URL;
        const apiKey = overrideData.apiKey || CONFIG.CUSTOM_MODEL.API_KEY;
        const model = requestedModel || overrideData.model || CONFIG.CUSTOM_MODEL.MODEL;

        if (!baseUrl || !apiKey || !model) {
            throw new Error('自定义模型未配置（缺少 Base URL / API Key / 模型名称）');
        }

        // 仅允许 http(s)，避免被当成内网探针使用
        let parsed;
        try {
            parsed = new URL(baseUrl);
        } catch (error) {
            throw new Error('自定义模型的 Base URL 无效');
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('自定义模型的 Base URL 必须是 http(s) 地址');
        }

        return {
            url: `${baseUrl.replace(/\/+$/, '')}/chat/completions`,
            apiKey,
            model,
            authStyle: 'bearer'
        };
    }

    throw new Error(`不支持的模型类型：${provider}`);
}

/** 统一转发聊天请求，支持流式（SSE）透传 */
app.post('/api/chat', async (req, res) => {
    const { provider = 'tongyi', model, messages, stream = true, custom } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'messages 不能为空' });
    }

    let upstream;
    try {
        upstream = resolveUpstream(provider, model, custom);
    } catch (error) {
        return res.status(400).json({ error: error.message });
    }

    const payload = {
        model: upstream.model,
        messages,
        stream: Boolean(stream)
    };
    if (stream) payload.stream_options = { include_usage: true };

    try {
        const upstreamResponse = await fetch(upstream.url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${upstream.apiKey}`,
                'Content-Type': 'application/json',
                'Accept': stream ? 'text/event-stream' : 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (!upstreamResponse.ok) {
            const text = await upstreamResponse.text().catch(() => '');
            let message = text;
            try {
                const parsed = JSON.parse(text);
                message = parsed.error?.message || parsed.message || text;
            } catch (error) {
                // 上游返回的不是 JSON，直接使用原始文本
            }
            return res.status(upstreamResponse.status).json({
                error: `上游 API 调用失败：${message || upstreamResponse.statusText}`
            });
        }

        if (!stream) {
            const data = await upstreamResponse.json();
            return res.json(data);
        }

        // 流式：直接把上游的 SSE 透传给浏览器，避免缓冲导致卡顿
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');

        Readable.fromWeb(upstreamResponse.body).pipe(res);
    } catch (error) {
        console.error('[api/chat] 请求失败:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: '服务端转发请求失败：' + error.message });
        } else {
            res.end();
        }
    }
});

app.listen(port, () => {
    console.log(`服务器运行在 http://localhost:${port}`);
    console.log('已配置的模型：', {
        tongyi: Boolean(CONFIG.TONGYI_API_KEY),
        deepseek: Boolean(CONFIG.DEEPSEEK_API_KEY),
        custom: Boolean(CONFIG.CUSTOM_MODEL.BASE_URL && CONFIG.CUSTOM_MODEL.API_KEY)
    });
});
