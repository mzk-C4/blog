# DeepSeek 对话抓取器 (油猴脚本)

把你在 DeepSeek 网页版的对话抓下来,导出成 Markdown,并**一键生成适配本博客的文件格式**(直接喂给 `posts/` + `manifest.json`)。

---

## 📦 安装

### 方式 1:装 Tampermonkey(推荐)

1. 给浏览器装扩展:[Tampermonkey](https://www.tampermonkey.net/)(Chrome / Edge / Firefox 都有)
2. 装好后,双击项目里的 `tools/deepseek-scraper.user.js` —— 不行的话:
   - 打开 Tampermonkey 管理面板 → 「实用工具」标签
   - 把 `tools/deepseek-scraper.user.js` 的**完整内容**粘贴进「从文本导入」框 → 导入
3. 确认脚本状态为「已启用」

### 方式 2:临时贴到控制台(不想装扩展)

打开 https://chat.deepseek.com 的某个对话页,按 `F12` 打开控制台,把脚本全部内容粘贴进去回车即可(本次刷新前有效)。

---

## 🚀 使用

1. 打开 https://chat.deepseek.com ,进入任意一个你想保存的对话
2. 等对话内容完全加载完(尤其长对话,滚到底确保都渲染了)
3. 点页面**右下角的紫色「🤖抓」按钮**,弹出抓取面板
4. 根据需要点按钮:

| 按钮 | 作用 |
|------|------|
| 📥 **抓取当前对话** | 抓取并存入缓存(不导出) |
| 📄 导出当前为 Markdown (复制) | 抓取 + 转成 Markdown 复制到剪贴板 |
| ⬇️ 导出当前为 Markdown (下载) | 抓取 + 下载一个 `.md` 文件 |
| 📦 **生成博客文件包** | **核心!** 下载适配博客的 `.md` + 复制 manifest 条目 |
| 🗂️ 导出全部缓存为 JSON | 把所有抓过的对话打包成 JSON 下载 |
| 🗑️ 清空缓存 | 清掉所有暂存的对话 |

---

## 🎯 整合进博客的完整流程

针对每一段你想发布的对话:

1. 在 deepseek 对话页 → 点「📦 生成博客文件包」
2. 浏览器会:
   - **下载**一个 `.md` 文件(比如 `ds-关于ai学习的思考.md`)
   - **复制**一段 manifest 条目到你的剪贴板
3. 把下载的 `.md` 文件**移动到** `posts/` 目录
4. 打开 `posts/manifest.json`,把剪贴板里的条目**粘贴到 `items` 数组最前面**
5. (可选)改一下 `title` / `desc` / `tags`,让它更像一篇文章而不是原始对话
6. 本地预览确认无误后:

```bash
git add .
git commit -m "新增文章:DeepSeek 对话整理"
git push
```

> 💡 **建议**:不要原封不动把整段对话塞进博客。挑有意思的几轮,改写标题和摘要,让读者读得下去。脚本生成的 `.md` 已经按 `Q1/A1/Q2/A2` 结构组织好了,方便你删改。

---

## ⚙️ 可调配置

打开 `deepseek-scraper.user.js`,顶部 `CONFIG` 区:

```js
const CONFIG = {
    author: '马兆坤',          // 署名
    defaultCat: 'idea',        // 默认分类: tech / life / idea
    defaultTags: ['DeepSeek', 'AI对话'],  // 默认标签
    // ...
};
```

---

## 🔧 抓不到 / 抓不全?

- **对话太长**:先手动滚到底,让所有消息都渲染出来,再抓
- **DOM 改版**:DeepSeek 前端改版会导致选择器失效。打开 `SEL` 区,补上新选择器即可
- **角色识别错误**:`detectRole()` 是启发式判断,复杂场景可能误判,可手动改 markdown 里的标题
- **看不到按钮**:可能是 z-index 被覆盖,或页面还没加载完。刷新后重试

---

## 📁 文件说明

```
tools/
├── deepseek-scraper.user.js   ← 油猴脚本本体
└── README-使用说明.md          ← 你正在看的这个
```

脚本不依赖任何外部库,纯原生 JS,可在 Tampermonkey / Violentmonkey / Greasemonkey 上运行。
