/**
 * 服务端配置加载（Node 专用，CommonJS）
 *
 * 设计要点：
 * 1. 密钥只存在于服务端，绝不通过静态目录或接口下发到浏览器。
 * 2. 读取优先级：环境变量 > .env 文件 > config.js（兼容历史用法）。
 * 3. config.js 在浏览器里是 ES Module（`export const CONFIG`），Node 无法直接 require，
 *    这里用「去掉 export 关键字后放进函数体」的方式读取，从而同时兼容
 *    `export const CONFIG = {...}` 与 `module.exports = { CONFIG }` 两种写法。
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '.');

const DEFAULT_SYSTEM_MESSAGE = {
    role: 'system',
    content: '你是一个专业的文字编辑，熟知中国的出版规范，精通编校质量标准。同时，对于任何请求，你都会直接给出结果，不会做过多的解释。'
};

/** 极简 .env 解析，避免引入 dotenv 依赖 */
function parseEnvFile(content) {
    const result = {};
    content.split(/\r?\n/).forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const eqIndex = trimmed.indexOf('=');
        if (eqIndex === -1) return;
        const key = trimmed.slice(0, eqIndex).trim();
        let value = trimmed.slice(eqIndex + 1).trim();
        // 去掉成对引号
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (key) result[key] = value;
    });
    return result;
}

function loadEnvFile() {
    const envPath = path.join(ROOT_DIR, '.env');
    if (!fs.existsSync(envPath)) return {};
    try {
        return parseEnvFile(fs.readFileSync(envPath, 'utf8'));
    } catch (error) {
        console.warn('[config] .env 读取失败，已忽略：', error.message);
        return {};
    }
}

/**
 * 读取 config.js。
 * 该文件同时被浏览器当作 ES Module 使用，因此不能用 require 直接加载。
 * 这里以纯文本方式读取并剥离模块语法，效果与 require 等价（都是执行用户自己的本地文件）。
 */
function loadConfigFile() {
    const configPath = path.join(ROOT_DIR, 'config.js');
    if (!fs.existsSync(configPath)) return {};

    try {
        const source = fs.readFileSync(configPath, 'utf8');
        const body = source
            // export const CONFIG = {...}  ->  const CONFIG = {...}
            .replace(/^\s*export\s+(const|let|var|function|class)\b/gm, '$1')
            // export { CONFIG }; -> 移除
            .replace(/^\s*export\s*\{[^}]*\}\s*;?\s*$/gm, '')
            // module.exports = ... -> 移除（我们直接取 CONFIG 变量）
            .replace(/^\s*module\.exports[^\n]*/gm, '');

        const factory = new Function(
            'module',
            `${body}\nreturn typeof CONFIG !== 'undefined' ? CONFIG : (module.exports && module.exports.CONFIG);`
        );

        const config = factory({ exports: {} });
        return config && typeof config === 'object' ? config : {};
    } catch (error) {
        console.warn('[config] config.js 解析失败，已忽略：', error.message);
        return {};
    }
}

/** 合并出最终的服务端配置 */
function getServerConfig() {
    const fileEnv = loadEnvFile();
    const fileConfig = loadConfigFile();

    const env = (key) => process.env[key] || fileEnv[key] || '';

    const customFromFile = fileConfig.CUSTOM_MODEL || {};

    const config = {
        TONGYI_API_KEY: env('TONGYI_API_KEY') || fileConfig.TONGYI_API_KEY || '',
        DEEPSEEK_API_KEY: env('DEEPSEEK_API_KEY') || fileConfig.DEEPSEEK_API_KEY || '',
        CUSTOM_MODEL: {
            BASE_URL: env('CUSTOM_BASE_URL') || customFromFile.BASE_URL || '',
            API_KEY: env('CUSTOM_API_KEY') || customFromFile.API_KEY || '',
            MODEL: env('CUSTOM_MODEL') || customFromFile.MODEL || ''
        },
        SYSTEM_MESSAGE: fileConfig.SYSTEM_MESSAGE || DEFAULT_SYSTEM_MESSAGE
    };

    if (typeof config.SYSTEM_MESSAGE === 'string') {
        config.SYSTEM_MESSAGE = { role: 'system', content: config.SYSTEM_MESSAGE };
    }
    if (!config.SYSTEM_MESSAGE || typeof config.SYSTEM_MESSAGE.content !== 'string') {
        config.SYSTEM_MESSAGE = DEFAULT_SYSTEM_MESSAGE;
    }

    return config;
}

module.exports = { getServerConfig, DEFAULT_SYSTEM_MESSAGE };
