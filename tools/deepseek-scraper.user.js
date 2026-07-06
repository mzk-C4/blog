// ==UserScript==
// @name         DeepSeek 对话抓取器 (博客导出版)
// @namespace    https://mzk-C4.github.io/blog
// @version      1.2.0
// @description  抓取 DeepSeek 网页版对话,导出为 Markdown / JSON,并可直接生成适配个人博客的 posts/*.md + manifest 格式
// @author       马兆坤
// @match        https://www.deepseek.com/*
// @match        https://chat.deepseek.com/*
// @match        https://deepseek.com/*
// @icon         https://www.google.com/s2/favicons?domain=deepseek.com
// @grant        GM_setClipboard
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-idle
// ==/UserScript==

/* eslint-disable no-undef */
(function () {
    'use strict';

    /* ============================================================
     * 配置区
     * ============================================================ */
    const CONFIG = {
        // 导出的 markdown 中,默认作者署名
        author: '马兆坤',
        // 博客文章默认分类
        defaultCat: 'idea',
        // 默认标签
        defaultTags: ['DeepSeek', 'AI对话'],
        // 抓取间隔(毫秒),避免页面未渲染完
        pollInterval: 300,
        // 等待元素出现的最大次数
        maxPoll: 30,
    };

    /* ============================================================
     * 存储:用 GM_setValue 跨页面缓存已抓取的对话
     * ============================================================ */
    const Store = {
        KEY: 'ds_scraper_cache_v1',
        load() {
            try {
                return GM_getValue(this.KEY, { conversations: {} });
            } catch (e) {
                return { conversations: {} };
            }
        },
        save(data) {
            GM_setValue(this.KEY, data);
        },
        add(conv) {
            const data = this.load();
            data.conversations[conv.id] = conv;
            this.save(data);
            return data;
        },
        all() {
            return Object.values(this.load().conversations);
        },
        clear() {
            this.save({ conversations: {} });
        },
        remove(id) {
            const data = this.load();
            delete data.conversations[id];
            this.save(data);
        },
    };

    /* ============================================================
     * DOM 选择器:集中管理,deepseek 改版时只改这里
     * 兼容多套选择器,任一命中即可
     * ============================================================ */
    const SEL = {
        // 单条消息容器(用户/助手通用)
        messageRow: [
            '.ds-message',
            '[class*="message"]',
            '[class*="Message"]',
            'div[class*="rounded"]',
        ],
        // 一条消息内的正文区域
        messageContent: [
            '.ds-markdown',
            '.markdown-body',
            '[class*="markdown"]',
            '[class*="content"]',
        ],
        // 用户消息特有标识(用于区分角色)
        userMarker: [
            '[class*="user"]',
            '[class*="User"]',
        ],
        // 对话标题
        conversationTitle: [
            '.ds-chat-title',
            'header h1',
            'h1',
            '[class*="title"]',
        ],
        // 侧边栏对话列表项
        sidebarItem: [
            '[class*="chat-item"]',
            '[class*="history"] [class*="item"]',
            'a[href*="/chat/"]',
            'a[href*="/a/chat/"]',
        ],
    };

    function pickSelector(list, root = document) {
        for (const sel of list) {
            try {
                if (root.querySelector(sel)) return sel;
            } catch (e) { /* 选择器无效,跳过 */ }
        }
        return null;
    }

    function waitFor(selectorFn, { timeout = 8000, interval = 200 } = {}) {
        return new Promise((resolve) => {
            const start = Date.now();
            (function check() {
                const result = selectorFn();
                if (result) return resolve(result);
                if (Date.now() - start > timeout) return resolve(null);
                setTimeout(check, interval);
            })();
        });
    }

    /* ============================================================
     * 核心:从当前页面抓取一个完整对话
     * ============================================================ */
    async function scrapeCurrentConversation() {
        // 等待消息容器出现
        const rowSel = await waitFor(() => pickSelector(SEL.messageRow));
        if (!rowSel) {
            throw new Error('未找到消息容器,请确认当前在对话页且已加载完成');
        }

        // 拿标题
        const titleSel = pickSelector(SEL.conversationTitle);
        let title = '未命名对话';
        if (titleSel) {
            const el = document.querySelector(titleSel);
            if (el) title = el.textContent.trim();
        }
        // 标题兜底:取第一条用户消息的前若干字
        const rows = Array.from(document.querySelectorAll(rowSel));
        const messages = [];

        for (const row of rows) {
            const role = detectRole(row);
            const content = extractText(row);
            if (!content || !content.trim()) continue;
            messages.push({ role, content: content.trim() });
        }

        if (messages.length === 0) {
            throw new Error('抓取到的消息为空,DOM 结构可能已变化');
        }

        // 标题兜底
        if (title === '未命名对话') {
            const firstUser = messages.find(m => m.role === 'user');
            if (firstUser) {
                title = firstUser.content.slice(0, 24).replace(/\n+/g, ' ');
            }
        }

        const id = (() => {
            // 优先用 URL 里的对话 id
            const m = location.pathname.match(/(?:chat|a\/chat)\/([a-zA-Z0-9-]+)/);
            if (m) return m[1];
            // 否则用标题 slug
            return slugify(title) + '-' + messages.length;
        })();

        const conv = {
            id,
            title,
            url: location.href,
            capturedAt: new Date().toISOString(),
            messages,
            meta: {
                turnCount: messages.filter(m => m.role === 'user').length,
                wordCount: messages.reduce((s, m) => s + m.content.length, 0),
            },
        };

        Store.add(conv);
        return conv;
    }

    function detectRole(row) {
        // 启发式判断角色
        // 1. 看自身或祖先 class
        const cls = (row.className || '') + ' ' +
            (row.closest('[class*="user"], [class*="User"]')?.className || '');
        // 2. 看有无"用户头像/你"标识
        const text = row.textContent.slice(0, 50);
        if (/你[:：]|\bYou\b|^(用户|我)/.test(text)) return 'user';
        // 3. 助手标记:有 markdown 渲染、代码块,或 class 含 assistant/bot
        if (/assistant|bot|ai|model/i.test(cls)) return 'assistant';
        if (row.querySelector('pre code, .ds-markdown--block')) return 'assistant';
        // 4. 默认:奇数轮(按顺序)通常为 user
        return 'unknown';
    }

    function extractText(row) {
        // 优先取 markdown 渲染区域的 innerText
        const contentSel = pickSelector(SEL.messageContent, row);
        let target = contentSel ? row.querySelector(contentSel) : row;
        if (!target) target = row;
        // innerText 保留换行,比 textContent 更贴近渲染
        let text = target.innerText || target.textContent || '';
        // 去掉角色前缀(如 "你:" / "DeepSeek:")
        text = text.replace(/^(你|You|用户|DeepSeek|Assistant|助手)\s*[:：]\s*/i, '');
        return text;
    }

    /* ============================================================
     * 格式转换
     * ============================================================ */
    function toMarkdown(conv) {
        const lines = [];
        lines.push(`# ${conv.title}`);
        lines.push('');
        lines.push(`> 抓取自 DeepSeek 对话 · ${conv.meta.turnCount} 轮 · ${conv.meta.wordCount} 字`);
        lines.push('');
        for (const m of conv.messages) {
            const label = m.role === 'user' ? '🧑 我' :
                          m.role === 'assistant' ? '🤖 DeepSeek' : '💬';
            lines.push(`## ${label}`);
            lines.push('');
            lines.push(m.content);
            lines.push('');
        }
        return lines.join('\n');
    }

    // 直接生成适配博客的 posts/*.md 文件内容(带 frontmatter-less 风格,匹配现有文章)
    function toBlogMarkdown(conv, { excerpt } = {}) {
        const lines = [];
        // 简短引子(可选)
        if (excerpt) {
            lines.push(excerpt);
            lines.push('');
            lines.push('---');
            lines.push('');
        }
        // 把第一轮用户提问作为文章开头的引子,后续以问答结构组织
        lines.push(`# ${conv.title}`);
        lines.push('');
        lines.push(`> 这篇整理自一段我和 DeepSeek 的对话(共 ${conv.meta.turnCount} 轮)。原文较长,这里保留关键问答。`);
        lines.push('');
        let turn = 0;
        for (let i = 0; i < conv.messages.length; i++) {
            const m = conv.messages[i];
            if (m.role === 'user') {
                turn++;
                lines.push(`## Q${turn} · 我的疑问`);
                lines.push('');
                lines.push(m.content);
                lines.push('');
            } else if (m.role === 'assistant') {
                lines.push(`### A${turn} · DeepSeek`);
                lines.push('');
                lines.push(m.content);
                lines.push('');
            } else {
                lines.push(m.content);
                lines.push('');
            }
        }
        return lines.join('\n');
    }

    // 生成 manifest 条目(JSON 片段字符串,方便粘贴)
    function toManifestEntry(conv) {
        const date = conv.capturedAt.slice(0, 10);
        const readMin = Math.max(1, Math.round(conv.meta.wordCount / 400));
        const entry = {
            id: 'ds-' + slugify(conv.title).slice(0, 30),
            file: 'ds-' + slugify(conv.title).slice(0, 30) + '.md',
            title: conv.title,
            desc: '整理自一段 DeepSeek 对话(' + conv.meta.turnCount + ' 轮)。',
            cat: CONFIG.defaultCat,
            date,
            tags: CONFIG.defaultTags,
            read: readMin + ' min',
        };
        return entry;
    }

    function toJSON(conv) {
        return JSON.stringify(conv, null, 2);
    }

    /* ============================================================
     * 工具函数
     * ============================================================ */
    function slugify(text) {
        // 中文/英文混合 → 拼音化的简易处理:保留字母数字,中文转 -
        // (博客 id 用英文更稳,这里给个 fallback)
        const en = text.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
        if (en) return en;
        // 全中文:用 hash 兜底
        let h = 0;
        for (let i = 0; i < text.length; i++) {
            h = ((h << 5) - h + text.charCodeAt(i)) | 0;
        }
        return 'conv-' + Math.abs(h).toString(36);
    }

    function copy(text) {
        if (typeof GM_setClipboard !== 'undefined') {
            GM_setClipboard(text);
            return true;
        }
        // 后备:用 navigator.clipboard
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        return true;
    }

    function download(filename, text) {
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    /* ============================================================
     * UI:浮动面板
     * ============================================================ */
    let panelEl = null;
    let logEl = null;

    function ensurePanel() {
        if (panelEl && document.body.contains(panelEl)) return;

        panelEl = document.createElement('div');
        panelEl.id = 'ds-scraper-panel';
        panelEl.innerHTML = `
            <style>
                #ds-scraper-panel {
                    position: fixed; top: 80px; right: 20px; z-index: 99999;
                    width: 340px; max-height: 80vh; overflow: auto;
                    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
                    background: #1a1a1a; color: #e8e8e8;
                    border: 1px solid #3a3a3a; border-radius: 10px;
                    box-shadow: 0 8px 32px rgba(0,0,0,.4);
                    font-size: 13px; line-height: 1.5;
                }
                #ds-scraper-panel * { box-sizing: border-box; }
                #dsp-header {
                    display: flex; justify-content: space-between; align-items: center;
                    padding: 10px 12px; cursor: move; user-select: none;
                    background: linear-gradient(135deg,#4d6bfe,#7b5cff); border-radius: 10px 10px 0 0;
                    font-weight: 600;
                }
                #dsp-close { cursor: pointer; opacity: .8; font-size: 16px; }
                #dsp-close:hover { opacity: 1; }
                #dsp-body { padding: 10px 12px; }
                .dsp-btn {
                    display: block; width: 100%; margin: 6px 0;
                    padding: 8px 10px; border: none; border-radius: 6px;
                    font-size: 13px; cursor: pointer; text-align: left;
                    background: #2a2a2a; color: #e8e8e8; border: 1px solid #3a3a3a;
                    transition: all .15s;
                }
                .dsp-btn:hover { background: #3a3a3a; border-color: #4d6bfe; }
                .dsp-btn.primary { background: linear-gradient(135deg,#4d6bfe,#7b5cff); border: none; }
                .dsp-btn.primary:hover { opacity: .9; }
                #dsp-log {
                    margin-top: 8px; padding: 8px; max-height: 200px; overflow: auto;
                    background: #0d0d0d; border-radius: 6px; font-size: 12px;
                    font-family: ui-monospace, "Cascadia Code", monospace; color: #9eca9e;
                    white-space: pre-wrap; word-break: break-all;
                }
                .dsp-list { margin-top: 8px; }
                .dsp-item {
                    padding: 6px 8px; margin: 4px 0; background: #222;
                    border-radius: 5px; border-left: 3px solid #4d6bfe;
                }
                .dsp-item .t { font-weight: 600; color: #fff; }
                .dsp-item .m { font-size: 11px; color: #888; margin-top: 2px; }
                .dsp-item-actions { margin-top: 4px; }
                .dsp-item-actions a {
                    color: #4d6bfe; cursor: pointer; margin-right: 10px; font-size: 12px;
                    text-decoration: none;
                }
                .dsp-item-actions a:hover { text-decoration: underline; }
            </style>
            <div id="dsp-header">
                <span>🤖 DS 抓取器</span>
                <span id="dsp-close">✕</span>
            </div>
            <div id="dsp-body">
                <button class="dsp-btn primary" id="dsp-scrape">📥 抓取当前对话</button>
                <button class="dsp-btn" id="dsp-scrape-md">📄 导出当前为 Markdown (复制)</button>
                <button class="dsp-btn" id="dsp-scrape-md-dl">⬇️ 导出当前为 Markdown (下载 .md)</button>
                <button class="dsp-btn" id="dsp-blog-pkg">📦 生成博客文件包 (md + manifest 条目)</button>
                <button class="dsp-btn" id="dsp-export-all">🗂️ 导出全部缓存为 JSON</button>
                <button class="dsp-btn" id="dsp-clear" style="color:#ff8888;">🗑️ 清空缓存</button>
                <div class="dsp-list" id="dsp-list"></div>
                <pre id="dsp-log"></pre>
            </div>
        `;
        document.body.appendChild(panelEl);
        logEl = panelEl.querySelector('#dsp-log');

        // 关闭
        panelEl.querySelector('#dsp-close').onclick = () => panelEl.remove();
        // 拖动
        makeDraggable(panelEl, panelEl.querySelector('#dsp-header'));
        // 绑定按钮
        bindButtons();
        refreshList();
    }

    function makeDraggable(el, handle) {
        let dx = 0, dy = 0, dragging = false;
        handle.addEventListener('mousedown', (e) => {
            if (e.target.id === 'dsp-close') return;
            dragging = true;
            const rect = el.getBoundingClientRect();
            dx = e.clientX - rect.left;
            dy = e.clientY - rect.top;
            e.preventDefault();
        });
        document.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            el.style.left = (e.clientX - dx) + 'px';
            el.style.top = (e.clientY - dy) + 'px';
            el.style.right = 'auto';
        });
        document.addEventListener('mouseup', () => dragging = false);
    }

    function log(msg) {
        const time = new Date().toLocaleTimeString();
        const line = `[${time}] ${msg}`;
        console.log('[DS抓取]', msg);
        if (logEl) {
            logEl.textContent = line + '\n' + logEl.textContent;
        }
    }

    function bindButtons() {
        const $ = (id) => panelEl.querySelector('#' + id);

        $('dsp-scrape').onclick = async () => {
            try {
                log('开始抓取...');
                const conv = await scrapeCurrentConversation();
                log(`✅ 抓取成功: ${conv.title} (${conv.messages.length} 条消息)`);
                refreshList();
            } catch (e) {
                log('❌ ' + e.message);
            }
        };

        $('dsp-scrape-md').onclick = async () => {
            try {
                const conv = await scrapeCurrentConversation();
                const md = toMarkdown(conv);
                copy(md);
                log(`✅ 已复制 Markdown (${md.length} 字符): ${conv.title}`);
            } catch (e) {
                log('❌ ' + e.message);
            }
        };

        $('dsp-scrape-md-dl').onclick = async () => {
            try {
                const conv = await scrapeCurrentConversation();
                const md = toMarkdown(conv);
                download(slugify(conv.title) + '.md', md);
                log(`✅ 已下载 .md: ${conv.title}`);
            } catch (e) {
                log('❌ ' + e.message);
            }
        };

        $('dsp-blog-pkg').onclick = async () => {
            try {
                const conv = await scrapeCurrentConversation();
                const entry = toManifestEntry(conv);
                const md = toBlogMarkdown(conv);
                // 下载 md 文件
                download(entry.file, md);
                // 同时复制 manifest 条目到剪贴板
                const manifestStr = '  ' + JSON.stringify(entry, null, 2)
                    .replace(/\n/g, '\n  '); // 缩进对齐
                copy(manifestStr);
                setTimeout(() => {
                    alert('已生成博客文件!\n\n1. .md 文件已下载 → 移动到 posts/ 目录\n2. manifest 条目已复制 → 粘贴到 posts/manifest.json 的 items 数组最前面');
                }, 300);
                log(`✅ 博客文件包已生成: ${entry.file}`);
            } catch (e) {
                log('❌ ' + e.message);
            }
        };

        $('dsp-export-all').onclick = () => {
            const all = Store.all();
            if (all.length === 0) {
                log('缓存为空,请先抓取对话');
                return;
            }
            const json = JSON.stringify(all, null, 2);
            download('deepseek-conversations.json', json);
            log(`✅ 已导出 ${all.length} 条对话为 JSON`);
        };

        $('dsp-clear').onclick = () => {
            if (confirm('确定清空所有已缓存的对话?此操作不可撤销。')) {
                Store.clear();
                refreshList();
                log('已清空缓存');
            }
        };
    }

    function refreshList() {
        const listEl = panelEl.querySelector('#dsp-list');
        if (!listEl) return;
        const all = Store.all();
        if (all.length === 0) {
            listEl.innerHTML = '<div style="color:#666;font-size:12px;padding:4px 0;">暂无已抓取的对话</div>';
            return;
        }
        listEl.innerHTML = all.map(c => `
            <div class="dsp-item">
                <div class="t">${escapeHtml(c.title)}</div>
                <div class="m">${c.meta.turnCount} 轮 · ${c.meta.wordCount} 字 · ${c.capturedAt.slice(0,16).replace('T',' ')}</div>
                <div class="dsp-item-actions">
                    <a data-act="md" data-id="${escapeHtml(c.id)}">复制MD</a>
                    <a data-act="blog" data-id="${escapeHtml(c.id)}">博客包</a>
                    <a data-act="del" data-id="${escapeHtml(c.id)}" style="color:#ff8888;">删除</a>
                </div>
            </div>
        `).join('');
        // 绑定列表内动作
        listEl.querySelectorAll('a[data-act]').forEach(a => {
            a.onclick = () => {
                const id = a.dataset.id;
                const act = a.dataset.act;
                const conv = Store.load().conversations[id];
                if (!conv) return;
                if (act === 'md') {
                    copy(toMarkdown(conv));
                    log(`已复制: ${conv.title}`);
                } else if (act === 'blog') {
                    const entry = toManifestEntry(conv);
                    download(entry.file, toBlogMarkdown(conv));
                    copy(JSON.stringify(entry, null, 2));
                    log(`博客包已生成: ${entry.file}`);
                } else if (act === 'del') {
                    Store.remove(id);
                    refreshList();
                    log(`已删除: ${conv.title}`);
                }
            };
        });
    }

    /* ============================================================
     * 入口:注入按钮到页面
     * ============================================================ */
    function injectToggle() {
        if (document.getElementById('ds-scraper-toggle')) return;
        const btn = document.createElement('div');
        btn.id = 'ds-scraper-toggle';
        btn.innerHTML = '🤖抓';
        btn.title = 'DeepSeek 对话抓取器';
        btn.style.cssText = `
            position: fixed; bottom: 24px; right: 24px; z-index: 99998;
            width: 48px; height: 48px; border-radius: 50%;
            background: linear-gradient(135deg,#4d6bfe,#7b5cff);
            color: #fff; font-size: 16px; font-weight: 700;
            display: flex; align-items: center; justify-content: center;
            cursor: pointer; box-shadow: 0 4px 16px rgba(77,107,254,.5);
            transition: transform .2s;
        `;
        btn.onmouseenter = () => btn.style.transform = 'scale(1.1)';
        btn.onmouseleave = () => btn.style.transform = 'scale(1)';
        btn.onclick = ensurePanel;
        document.body.appendChild(btn);
    }

    // 启动
    function init() {
        waitFor(() => document.body).then(() => {
            injectToggle();
            console.log('%c[DS抓取器] 已加载,点右下角按钮开始使用', 'color:#4d6bfe;font-weight:bold;');
        });
    }

    init();
})();
