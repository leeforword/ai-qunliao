# AI 群聊 — 跨时空的思想对谈

与孔子、庄子、佛陀、苏格拉底、弗洛伊德、鲁迅同席而谈。每个群聊有一条**主线**，每场讨论只围绕一个**议题**；主持人控场，成员交锋；结束后自动生成纪要、概念卡、自测题与延伸书单。

## 内容

- **10 个群聊**：安身立命、现代人的困境、中国思想源流、认识你自己、小说里的真理、如何面对死亡、先秦诸子、心理学如何解释我、关于爱的对话、现代性与人的处境
- **85 位人物**：儒、道、释、墨、法，西方哲学家、心理学家、文学家；每人含生平、核心主张、盲点、说话方式、语言禁忌、代表作
- 人物与群聊都可以在界面里增删改

## 使用方式

### 1) 在线版（GitHub Pages）

打开：<https://leeforword.github.io/ai-qunliao/>

首次使用：底部「设置」→ 填 API 地址 / 密钥 / 模型 → 测试连接。
数据（场次、纪要、设置、你的修改）只存在浏览器本地（localStorage），密钥不会上传到任何服务器。

### 2) 安装到手机（推荐 APK，无浏览器边框）

- **安卓 / VIVO**：打开在线版 →「设置」→「下载安卓安装包（APK）」→ 下载后点开安装（首次需允许「安装未知应用」）。
  装好后桌面出现「群」字图标，点开就是独立应用：没有浏览器上下边框、没有点击高光、全屏沉浸。
  也可直接下载：<https://github.com/leeforword/ai-qunliao/releases/download/v1.0.0/ai-qunliao.apk>
- **iPhone**：Safari 打开在线版 → 分享 →「添加到主屏幕」。

APK 是极简 WebView 外壳（约 17KB），加载线上页面；源码在 `android/`，用 `bash android/build-apk.sh` 可自行重新打包（需要 Android SDK build-tools 与 JDK）。

### 3) 本地版（Node，手机可局域网访问）

```bash
node server.js      # 或 Windows 双击 启动.bat
```

## 界面

玻璃态圆角设计：光斑渐变背景、毛玻璃卡片、大圆角、自动跟随系统深浅色。
手机端底部三栏导航：**群聊**（选群 / 议题 / 对话）、**纪要**（成员点名 + 学习卡）、**设置**（模型接口 / 安装应用 / 内容管理）。

## 纪要包含什么

- 核心推进、共识、分歧、金句、待续问题、人物档案补记
- **带走**：3 条学习要点
- **概念**：术语 + 大白话解释
- **自测**：3 道选择题，点选项立即看对错与解析
- **延伸阅读**：真书与推荐理由
- 可一键导出 Markdown（APK 内保存到手机「下载」目录）

## 开发

```bash
node tools/build-pages.js                      # 重建 docs/ 静态站点
GITHUB_TOKEN=xxx node tools/deploy-github.js   # 通过 GitHub API 部署
bash android/build-apk.sh                      # 打包 APK 到 android/build/
```

- `shared.js`：Node 与浏览器共用的提示词、模型调用、纪要导出
- `public/`：前端；`public/static-api.js` 在 GitHub Pages 上以 localStorage 模拟后端
- `server.js`：零依赖 Node 服务，提供本地版与局域网访问
- `android/`：WebView 外壳源码（MainActivity.java + 清单 + 资源）
- `seed/`：人物与群聊种子数据

## 史料说明

人物设定基于通行的历史与学术共识整理；年代有争议者标「约」，传说性内容标「据传 / 传统上认为」。
