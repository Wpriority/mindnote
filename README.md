# MindNote v0.6

本地优先的 Markdown 笔记应用。先把 **Typora 的核心体验**做出来，再叠加"思维导图 + AI"。

## 已实现（v0.6）

- 打开本地文件夹，Markdown 文件树（`.md / .markdown / .mdx / .txt`）
- 即时渲染编辑（Typora 风格，Vditor IR 模式），另含"所见即所得 / 分屏预览"
- **多标签页**：同时打开多个文件、脏标记、关闭前提示保存
- **文件操作**：右键菜单（打开 / 在此新建 / 重命名 / 在文件夹中显示 / 删除）、内联重命名、删除确认、拖拽移动到文件夹
- **查找 / 替换**：Ctrl+F 查找、Ctrl+H 替换；上一个/下一个、匹配计数、正则、区分大小写、替换当前、全部替换
- **导出**：导出 HTML（带样式）和 PDF（A4，图片一并渲染）
- **专注模式 / 打字机模式**：隐藏侧栏只留正文；打字机让光标行保持在编辑区中间
- **自动保存 + 版本历史**：停止输入 1.2 秒自动保存、失焦补存；每次保存生成快照，支持手动版本、历史 diff、一键恢复（恢复前自动留底）
- **历史管理**：全部文件历史、已删除文件入口、清空单文件/全部、按 7/30/90 天清理
- **自定义主题 / CSS**：浅色 / 深色 / 护眼 + 自定义 CSS（持久化）
- **全库搜索**：Ctrl+Shift+G 跨文件搜索，结果按文件分组，点击打开
- **图片管理**：粘贴或拖拽图片，自动保存到文档同级 `assets/`，Markdown 插入相对路径；预览按文档目录解析
- 新建笔记、保存（Ctrl+S）
- 大纲面板（从标题自动生成）
- 字数 / 行数统计、保存状态
- 浅色 / 深色 / 护眼主题
- 记住上次打开的文件夹和文件
- 原生菜单：打开文件夹 / 新建 / 保存 / 查找 / 替换 / 全库搜索 / 导出 / 专注 / 打字机 / 缩放
- Vditor 资源已内置到 `public/vditor`，**离线可用**

## 运行

```bash
pnpm install
pnpm dev          # Vite + Electron 热更新
pnpm build        # 类型检查 + 打包前端
pnpm start        # 用打包产物启动 Electron
```

要求：Node 20.19+（本机 Node 24 已验证），pnpm 10+。

> 在受限容器 / DSH 工作区里运行，需要额外设置 `MINDNOTE_NO_SANDBOX=1`，否则 Chromium 进程沙箱起不来。
> `pnpm dev` 和 `pnpm start` 都会走 `scripts/electron-run.mjs`，它会清掉全局的 `ELECTRON_RUN_AS_NODE` 并按需加 `--no-sandbox`。

`.npmrc` 里固定了两件事：
- `registry=https://registry.npmmirror.com`（国内镜像）
- `node-linker=hoisted`（Windows 下避免 pnpm 符号链接 EBUSY）

> `pnpm-workspace.yaml` 里声明了允许 `electron` / `esbuild` 执行构建脚本，并显式忽略 `electron-winstaller`。pnpm 10+ 默认阻止依赖的 postinstall，删掉这个文件会导致 CI 报 `ERR_PNPM_IGNORED_BUILDS`。
>
> GitHub Actions 里还额外传了 `--config.dangerouslyAllowAllBuilds=true` 作为兜底（依赖都是公开可信包），避免 pnpm 版本/工作区配置读取差异导致安装阶段失败。

## 快捷键

| 快捷键 | 功能 |
|---|---|
| Ctrl+O | 打开文件夹 |
| Ctrl+N | 新建笔记 |
| Ctrl+S | 保存 |
| Ctrl+F | 查找 |
| Ctrl+H | 替换 |
| Ctrl+Shift+F | 专注模式 |
| Ctrl+Shift+T | 打字机模式 |
| Ctrl+Shift+G | 全库搜索 |
| Esc | 关查找 / 退出专注 |
| Ctrl+滚轮 | 缩放（菜单里也有） |

快捷键由 Electron 原生菜单的 accelerator 提供，避免和编辑器自身按键冲突。

## 目录结构

```
electron/main.cjs        主进程：窗口、菜单、文件读写/重命名/删除/移动、查找、最近记录
electron/preload.cjs     contextBridge，只暴露白名单 API
src/App.tsx              状态编排：多标签、脏标记、自动保存、查找/替换
src/components/          Sidebar / TabBar / TopBar / EditorPane / FindBar / Outline / StatusBar
src/types.ts             FileNode、OpenDoc、IPC 类型
public/vditor/           内置的 Vditor 资源（lute / KaTeX / highlight / 图标）
scripts/electron-run.mjs 启动器：清掉 ELECTRON_RUN_AS_NODE 再拉起 Electron
sample-notes/            示例笔记，第一次打开可以直接选它
```

安全约束：
- `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`
- 所有文件读写都校验"必须在已打开的工作区内"，防路径穿越

## 图片管理

- 粘贴或拖拽图片 → 保存到**当前文档同级**的 `assets/` 目录
- Markdown 插入 `![](assets/xxx.png)`，文件可随笔记一起迁移
- 预览通过 `preview.markdown.linkBase` 把相对路径解析为文档目录的 `file://` URL
- 单张上限 20MB，支持 png / jpg / gif / webp / svg / bmp

## 自动保存与版本历史

- **自动保存**：停止输入 1.2 秒写盘；窗口失焦、切换 Tab 前补存一次
- 保存时先写临时文件再替换，降低写一半崩溃导致内容损坏的概率
- 每次保存自动生成快照：内容相同跳过，10 秒内不重复记录
- 顶栏「历史」打开面板：版本列表、手动存版本（＋）、刷新、diff 对比、一键恢复
- 历史存放在工作区 `.mindnote/history/<file-hash>/`，每个文件最多保留 50 个版本
- 恢复前会把当前内容先记成「恢复前」版本，恢复操作本身也可回退
- 重命名 / 移动文件时会迁移对应历史目录

### 历史管理

历史面板右上角「⚙」打开历史管理：

- 左侧列出**所有文件**的历史，已删除的文件会标红「已删除」
- 选中文件后可查看版本、预览内容、恢复到原路径（文件已删除时会重新创建）
- 支持清空单个文件历史、清空全部历史
- 支持清理早于 7 / 30 / 90 天的旧版本
- 清空和清理不可撤销，操作前会二次确认

## 外观 / 自定义 CSS

顶栏「外观」打开设置：

- 主题预设：浅色 / 深色 / 护眼
- 自定义 CSS 文本框，实时注入到整个界面（常用选择器：`.vditor-reset`、`.app`）
- CSS 存在 localStorage，重启后保留
- 「重置」恢复浅色 + 空 CSS

## 全库搜索

- 顶栏「搜索」或 `Ctrl+Shift+G`
- 在工作区内所有 Markdown 中搜索，结果按文件分组
- 显示文件名、行号、匹配行内容；点击结果打开对应文件并尝试高亮
- 支持区分大小写
- 跳过 `.mindnote`、`assets`、`node_modules` 和隐藏目录
- 单文件超过 2MB 跳过，最多返回 300 条结果

## 导出

- 顶栏「导出 ▾」或菜单「文件 → 导出 HTML… / 导出 PDF…」
- HTML：带内联样式，图片通过 `<base>` 指向笔记所在目录
- PDF：隐藏窗口加载同一份 HTML，用 Chromium `printToPDF` 按 A4 打印，图片一并渲染
- 导出不修改原 Markdown；导出前建议先保存（使用编辑器当前渲染内容）

## Vditor 资源

`public/vditor/dist` 是从 `node_modules/vditor/dist` 复制来的（约 22MB），构建时会原样复制到 `dist/`。

升级 Vditor 后重新复制：

```powershell
Copy-Item ".\node_modules\vditor\dist\*" ".\public\vditor\dist" -Recurse -Force
```

## 冒烟测试（可选）

启动一次 Electron、等 4 秒、截图后退出，用来验证"能渲染"：

```powershell
$env:MINDNOTE_SMOKE="1"
$env:MINDNOTE_SMOKE_OUT="$PWD\smoke.png"
$env:MINDNOTE_USERDATA="$PWD\.userdata"
$env:MINDNOTE_SAMPLE="$PWD\sample-notes"
$env:MINDNOTE_NO_SANDBOX="1"
node scripts/electron-run.mjs
```

可选：`MINDNOTE_SMOKE_MENU=replace` 会在截图前触发一次菜单动作；`MINDNOTE_SMOKE_EVAL='...'` 会先执行一段 JS（用于回归测试多标签、右键菜单、查找条）。

## 打包

### Windows

```powershell
pnpm build
pnpm dlx electron-builder@26.18.0 --win --x64
```

产物在 `release/`：

- `MindNote-0.6.0-win-x64-setup.exe`：NSIS 安装版（可选安装目录、桌面/开始菜单快捷方式）
- `MindNote-0.6.0-win-x64-portable.exe`：便携版，双击即用
- `win-unpacked/`：未打包目录，方便调试

安装包**未签名**，Windows SmartScreen 会提示"未知发布者"，点「更多信息 → 仍要运行」即可。

> `release/`、`node_modules/`、`dist/`、`.userdata/` 已加入 `.gitignore`，不会进仓库；安装包只保留在本地。

### macOS

electron-builder **不支持在 Windows 上构建 macOS**（会直接报 "Build for macOS is supported only on macOS"）。需要 macOS 机器或 GitHub Actions。

在 Mac 上：

```bash
bash scripts/build-mac.sh
```

或手动：

```bash
pnpm install --frozen-lockfile
pnpm build
CSC_IDENTITY_AUTO_DISCOVERY=false pnpm dlx electron-builder@26.18.0 --mac --x64 --arm64
```

产物：

- `MindNote-0.6.0-mac-x64.dmg` / `MindNote-0.6.0-mac-arm64.dmg`
- `MindNote-0.6.0-mac-x64.zip` / `MindNote-0.6.0-mac-arm64.zip`

未签名应用首次打开会被 Gatekeeper 拦截：右键 → 打开，或执行 `xattr -cr /Applications/MindNote.app`。

正式对外分发需要 Apple Developer ID 证书 + notarization，配置 `CSC_LINK` / `APPLE_ID` / `APPLE_APP_SPECIFIC_PASSWORD` 后去掉 `identity: null` 即可。

### GitHub Actions

`.github/workflows/build.yml` 提供 Windows + macOS 双平台构建，推送 `v*` tag 或手动触发后，在 Actions 里下载 artifacts。

> CI 里 electron-builder 通过 **npm** 装到 `.packager/`，而不是 `pnpm dlx`：pnpm 的虚拟目录/符号链接会让 Windows 上的 NSIS 找不到 `app-builder-lib/templates/nsis/include/allowOnlyOneInstallerInstance.nsh`。本地仍然可以用 `pnpm dlx`。

> 仓库根目录就是本项目根目录；如果把它放进 monorepo 的 `mindnote/` 子目录，需要给 workflow 加回 `working-directory: mindnote` 和 `cache-dependency-path: mindnote/pnpm-lock.yaml`。

### 个人 / 朋友小范围分发

**不需要买代码签名证书。** 只有公开分发、用户量较大、或者不想让用户每次点警告时，才值得上证书。

未签名会遇到的提示和处理：

1. UAC「未知发布者」→ 点「是」
2. SmartScreen「Windows 已保护你的电脑」→ 更多信息 → 仍要运行
3. Defender 误报/隔离 → Windows 安全中心 → 保护历史记录 → 允许在设备上

校验文件完整性（可选，但建议）：

```powershell
pnpm dist:checksums
Get-FileHash .\release\MindNote-0.6.0-win-x64-setup.exe -Algorithm SHA256
# 与 release\SHA256SUMS.txt 里的值对比
```

macOS：

```bash
cd release
shasum -a 256 -c SHA256SUMS.txt
```

> 校验值只能证明文件没有被改动/损坏，**不能绕过 SmartScreen，也不能替代代码签名**。如果通过聊天工具同时发文件+校验值，两者都可能被替换，校验的防篡改意义有限；把校验值发到另一个渠道（GitHub Release、个人主页）会更有意义。

给朋友的三句话：

> 这是未签名的小工具，Windows 会提示"未知发布者"或"已保护你的电脑"，点「更多信息 → 仍要运行」即可。安装包 SHA-256 在 `SHA256SUMS.txt` 里。数据都存在本地，不联网。

## 和 Typora 的差距（诚实版）

| Typora 能力 | 当前状态 |
|---|---|
| 即时渲染（所见即所得） | ✅ Vditor IR 模式，接近 |
| 文件树 / 多文件 | ✅ 打开 / 新建 / 重命名 / 删除 / 拖拽移动 |
| 多标签页 | ✅ 支持，关闭前提示保存 |
| 大纲 | ✅ 只读展示，暂不支持点击跳转 |
| 数学公式 / 表格 / 代码高亮 / 任务列表 | ✅ Vditor 自带 |
| 查找 / 替换 | ✅ 查找 + 正则 + 区分大小写 + 替换当前 + 全部替换 |
| 自动保存 / 版本历史 | ✅ 自动快照 + 手动版本 + diff + 恢复 |
| 历史管理 | ✅ 全部文件 / 已删除入口 / 清空 / 按时间清理 |
| 图片粘贴上传 | ✅ 粘贴/拖拽自动存 `assets/`，Markdown 用相对路径（≤ 20MB） |
| 导出 PDF / HTML | ✅ HTML 带样式；PDF 按 A4 打印，图片一并渲染 |
| 专注模式 / 打字机模式 | ✅ 已实现 |
| 自定义主题 / CSS | ✅ 浅色 / 深色 / 护眼 + 自定义 CSS |
| 跨文件搜索 | ✅ Ctrl+Shift+G，最多 300 条 |
| 自动更新 / 安装包 | ❌ 未做（下一步 electron-builder） |

## 下一步（按优先级）

1. electron-builder 打包 Windows / macOS
2. 图片压缩与尺寸控制
3. 搜索增强：正则 / 替换 / 索引
4. 然后才是：一键思维导图（markmap）+ AI 总结 / 速记

## 已知问题

- 自动保存是"输入停止 1.2 秒后写盘"，已做临时文件替换；极端情况下（保存瞬间继续输入）仍可能丢最后几个字符。
- 历史按文件路径哈希索引；文件删除后历史仍留在 `.mindnote` 里，但 UI 暂时没有入口。
- 自动快照有 10 秒节流：连续快速保存只保留节流后的版本；需要精确留档时点「＋」存手动版本。
- diff 是行级 LCS，超大文档会退化为整段删除/新增。
- 正则模式只用于计数和替换；↑↓ 导航仍走 Chromium find-in-page，不支持正则，所以正则模式下导航按钮是禁用的。
- 「替换」优先替换编辑器选中的内容；没有选区时替换正文第一处匹配，替换后编辑器会重建（光标不保留）。
- HTML 导出用绝对 `file://` base 指向笔记目录；移动笔记文件夹后，导出的 HTML 里图片会失效。
- PDF 固定 A4、无页眉页脚；超长文档会按内容自动分页。
- 查找用的是 Chromium 的 find-in-page，只能搜当前渲染出来的内容；跨文件搜索还没做。
- 图片固定存到文档同级 `assets/`，暂不支持自定义目录。
- 粘贴图片依赖编辑器当前光标，未聚焦时可能插到文首。
- 删除优先走系统回收站，容器/受限环境没有回收站时会退化为永久删除（UI 已提示）。
- 全库搜索是字面量匹配，最多返回 300 条；单文件超过 2MB 会跳过。
- 自定义 CSS 全局生效，写错可能影响布局，可在「外观 → 重置」恢复。
- 历史管理里的清空 / 清理操作不可撤销。
- 在这个 DSH 工作区里，shell 全局设置了 `ELECTRON_RUN_AS_NODE=1`，直接用 `electron .` 会以 Node 模式启动并报 `app.setPath is undefined`。用 `pnpm dev` / `pnpm start`（内部走 `scripts/electron-run.mjs`）即可，脚本会清掉该变量。
- 在受限沙箱里 `pnpm install` 可能无法执行 Electron 的 postinstall；需要手动运行 `node node_modules/electron/install.js`，并把 `electron_config_cache` 指到可写目录。
