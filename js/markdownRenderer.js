/**
 * 极简 Markdown 渲染器（零依赖）
 *
 * 设计原则：
 * 1. 先转义再渲染 —— 任何来自 AI 或用户的原始文本都不会变成可执行 HTML。
 * 2. 只覆盖写作场景常用的语法：标题、段落、列表、引用、代码块、分割线、
 *    粗体/斜体/删除线/行内代码/链接，不追求完整 CommonMark 兼容。
 * 3. 供输出区预览使用；拖拽与导出仍然使用纯文本，不影响原有编辑流程。
 */

const ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
};

export function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, (char) => ESCAPE_MAP[char]);
}

/** 只允许安全的链接协议，阻断 javascript: / data: 等 */
function sanitizeUrl(url) {
    const trimmed = String(url || '').trim();
    if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
    if (/^[/#.]/.test(trimmed)) return trimmed; // 相对链接
    return '';
}

/** 行内语法：代码、粗体、斜体、删除线、链接 */
function renderInline(text) {
    let html = escapeHtml(text);

    // 行内代码优先，避免其中的 * _ 被当作强调语法
    html = html.replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`);
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    html = html.replace(/(^|[^_\w])_([^_\n]+)_/g, '$1<em>$2</em>');
    html = html.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
        const safeUrl = sanitizeUrl(url);
        return safeUrl
            ? `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${label}</a>`
            : label;
    });

    return html;
}

export function renderMarkdown(markdown) {
    const source = String(markdown ?? '').replace(/\r\n?/g, '\n');
    if (!source.trim()) return '';

    const lines = source.split('\n');
    const html = [];
    let paragraph = [];
    let listType = null; // 'ul' | 'ol'
    let inCodeBlock = false;
    let codeBuffer = [];
    let codeLanguage = '';

    const flushParagraph = () => {
        if (paragraph.length) {
            html.push(`<p>${renderInline(paragraph.join('\n')).replace(/\n/g, '<br>')}</p>`);
            paragraph = [];
        }
    };

    const closeList = () => {
        if (listType) {
            html.push(`</${listType}>`);
            listType = null;
        }
    };

    for (const line of lines) {
        // 代码块
        const fenceMatch = line.match(/^\s*```(\w*)\s*$/);
        if (fenceMatch) {
            if (inCodeBlock) {
                html.push(
                    `<pre><code${codeLanguage ? ` class="language-${escapeHtml(codeLanguage)}"` : ''}>${escapeHtml(codeBuffer.join('\n'))}</code></pre>`
                );
                codeBuffer = [];
                codeLanguage = '';
                inCodeBlock = false;
            } else {
                flushParagraph();
                closeList();
                inCodeBlock = true;
                codeLanguage = fenceMatch[1] || '';
            }
            continue;
        }

        if (inCodeBlock) {
            codeBuffer.push(line);
            continue;
        }

        // 空行
        if (!line.trim()) {
            flushParagraph();
            closeList();
            continue;
        }

        // 标题
        const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
        if (headingMatch) {
            flushParagraph();
            closeList();
            const level = headingMatch[1].length;
            html.push(`<h${level}>${renderInline(headingMatch[2])}</h${level}>`);
            continue;
        }

        // 分割线
        if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
            flushParagraph();
            closeList();
            html.push('<hr>');
            continue;
        }

        // 引用
        const quoteMatch = line.match(/^\s*>\s?(.*)$/);
        if (quoteMatch) {
            flushParagraph();
            closeList();
            html.push(`<blockquote>${renderInline(quoteMatch[1])}</blockquote>`);
            continue;
        }

        // 无序列表
        const ulMatch = line.match(/^\s*[-*+]\s+(.*)$/);
        if (ulMatch) {
            flushParagraph();
            if (listType !== 'ul') {
                closeList();
                html.push('<ul>');
                listType = 'ul';
            }
            html.push(`<li>${renderInline(ulMatch[1])}</li>`);
            continue;
        }

        // 有序列表
        const olMatch = line.match(/^\s*\d+[.)]\s+(.*)$/);
        if (olMatch) {
            flushParagraph();
            if (listType !== 'ol') {
                closeList();
                html.push('<ol>');
                listType = 'ol';
            }
            html.push(`<li>${renderInline(olMatch[1])}</li>`);
            continue;
        }

        // 普通段落
        closeList();
        paragraph.push(line);
    }

    // 收尾：未闭合的结构
    if (inCodeBlock && codeBuffer.length) {
        html.push(`<pre><code>${escapeHtml(codeBuffer.join('\n'))}</code></pre>`);
    }
    flushParagraph();
    closeList();

    return html.join('\n');
}
