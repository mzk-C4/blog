# 马兆坤 // DevLog

一个终端美学的个人数字花园（博客 + 项目 + 历程）。单文件 `index.html` + Markdown 文章，零构建工具，部署到 GitHub Pages 即可访问。

## ✨ 特性

- **零构建**：没有 Node / Webpack / Hugo，只有 `index.html` + `posts/*.md`
- **Markdown 写作**：每篇文章一个 `.md` 文件，自带轻量渲染器 + 代码语法高亮
- **文章详情页**：hash 路由、自动目录 (TOC)、阅读进度条、上下篇导航
- **明暗双主题**：跟随系统 + 手动切换 + 记忆偏好
- **完整板块**：文章 / 项目作品 / 时间轴 / 标签云 / 关于 / 友邻
- **滚动入场动画**：IntersectionObserver，尊重 `prefers-reduced-motion`
- **响应式**：手机 / 平板 / 桌面都好用

---

## 📁 目录结构

```
personal website/
├── index.html              ← 主站（HTML + CSS + JS 全在这里）
├── posts/
│   ├── manifest.json       ← 文章清单（元数据）
│   ├── mathmate-build.md
│   ├── mcm-s-prize.md
│   ├── acm-bronze.md
│   ├── cambridge-ai.md
│   ├── nk-first-year.md
│   ├── high-school-elite.md
│   ├── self-driven-learning.md
│   ├── captain-leadership.md
│   └── night-thinking.md
└── README.md               ← 你正在看的这个文件
```

---

## 🖥 本地预览

> ⚠️ **重要**：因为文章用 `fetch` 异步加载，**不能直接双击 `index.html` 打开**（浏览器会拦截本地文件的 fetch 请求）。需要起一个本地服务器。

### 方法 1：Python（推荐，你已有 Python）

在项目目录下运行：

```bash
cd "D:/AI/personal website"
python -m http.server 8000
```

然后浏览器打开 `http://localhost:8000`

### 方法 2：VS Code

安装 **Live Server** 扩展，右键 `index.html` → "Open with Live Server"。

### 方法 3：Node

```bash
npx serve .
# 或
npx http-server -p 8000
```

---

## 🚀 部署到 GitHub Pages

最终地址会是：**https://mzk-C4.github.io/blog**

### 第 1 步：在 GitHub 创建仓库

1. 打开 https://github.com/new
2. Repository name 填：**`blog`**（必须是这个名字，决定 URL）
3. 选 **Public**
4. **不要**勾选 "Add a README"（我们已经有了）
5. 点 Create repository

### 第 2 步：把本地代码推上去

在项目目录（`D:/AI/personal website`）打开 Git Bash 或终端，依次执行：

```bash
# 初始化 git 仓库
git init
git branch -M main

# 把所有文件加入并提交
git add .
git commit -m "init: 个人博客首版（文章+项目+历程）"

# 关联你的 GitHub 仓库（注意替换用户名）
git remote add origin https://github.com/mzk-C4/blog.git

# 推送到 GitHub
git push -u origin main
```

> 推送时会让你登录 GitHub。用浏览器登录或 Personal Access Token 都行。

### 第 3 步：开启 GitHub Pages

1. 打开你的仓库：`https://github.com/mzk-C4/blog`
2. 点上方 **Settings**（设置）
3. 左侧菜单找 **Pages**
4. **Source** 选 **Deploy from a branch**
5. **Branch** 选 **`main`**，文件夹选 **`/ (root)`**
6. 点 **Save**

等 1-2 分钟，你的网站就上线了：

```
https://mzk-C4.github.io/blog
```

### 第 4 步：以后更新内容

每次改完文章或代码，只要：

```bash
git add .
git commit -m "更新：你的说明"
git push
```

GitHub Pages 会在 1 分钟内自动更新线上版本。

---

## ✍️ 加一篇新文章

只需 3 步，**不用动 `index.html`**：

### 1. 新建 Markdown 文件

在 `posts/` 目录下新建一个 `.md` 文件，比如 `my-new-post.md`，直接写 Markdown：

```markdown
## 我的小标题

正文内容，支持 **粗体**、`行内代码`、[链接](https://example.com)。

- 列表项 1
- 列表项 2

> 引用块

​```python
print("代码块也会高亮")
​```
```

### 2. 在 manifest.json 里登记

打开 `posts/manifest.json`，在 `items` 数组**最前面**加一条（最前的显示在最上面）：

```json
{
  "id": "my-new-post",
  "file": "my-new-post.md",
  "title": "文章标题",
  "desc": "一句话摘要，显示在卡片上",
  "cat": "tech",
  "date": "2026-07-05",
  "tags": ["标签1", "标签2"],
  "read": "5 min"
}
```

**字段说明：**

| 字段 | 说明 | 取值 |
|------|------|------|
| `id` | 唯一标识，用于 URL（`#/post/这里`） | 英文/数字/横杠，不能重复 |
| `file` | 对应的 .md 文件名 | 必须和实际文件一致 |
| `title` | 文章标题 | 任意 |
| `desc` | 卡片摘要 | 一句话 |
| `cat` | 分类 | `tech` / `life` / `idea` 三选一 |
| `date` | 发布日期 | `YYYY-MM-DD` 格式 |
| `tags` | 标签数组 | 自动汇总到标签云 |
| `read` | 阅读时长 | 比如 `5 min` |

### 3. 推送上线

```bash
git add .
git commit -m "新文章：文章标题"
git push
```

搞定！

---

## 🎨 改其他内容

| 想改什么 | 改哪里 |
|---------|--------|
| 个人信息（名字/简介/链接） | `index.html` 里搜「马兆坤」，对应位置改 |
| 项目作品 | `index.html` 里找 `const PROJECTS = [` |
| 时间轴 | `index.html` 里找 `const TIMELINE = [` |
| 友邻 | `index.html` 里找 `const FRIENDS = [` |
| 主题颜色 | `index.html` 顶部 CSS 的 `:root` 和 `[data-theme]` 变量 |

---

## 🐛 常见问题

**Q: 打开是空白页 / 文章加载失败？**
A: 你可能直接双击了 `index.html`。请用本地服务器预览（见「本地预览」章节）。部署到 GitHub Pages 后不会有这问题。

**Q: 推送后网页没更新？**
A: GitHub Pages 有 1-2 分钟延迟。也可以在仓库 Actions 页面看部署状态。浏览器缓存的话，Ctrl+Shift+R 强制刷新。

**Q: 想换成自己的仓库名？**
A: 可以，但 URL 会变。所有内部链接用的是相对路径和 hash 路由，换仓库名不需要改代码。

---

## 📝 技术栈

纯原生 HTML / CSS / JavaScript，零依赖。Markdown 渲染器、语法高亮、hash 路由都是手写的，没有用任何框架。

Built with curiosity & caffeine ☕
