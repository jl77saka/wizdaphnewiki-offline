# 巫术达芙妮 · 离线图鉴

简体中文 | [English](README.en.md)

《巫术达芙妮》（Wizardry Variants Daphne）中文维基数据的**纯离线桌面 / 安卓 / iOS（PWA）图鉴应用**。所有角色、技能、装备、攻略数据、3D 模型与图片均内置于应用，不依赖网络即可使用。

## 下载

前往 **[Releases](https://github.com/jl77saka/wizdaphnewiki-offline/releases/latest)** 下载：

| 平台 | 文件 | 说明 |
|---|---|---|
| Windows | `wizapp.exe` | 双击运行，无需安装 Python；自动在默认浏览器打开 |
| Android | `wizapp-android-v1.3.apk` | Android 7.0+（API 24），安装即可使用（覆盖安装保留本地数据） |
| iPhone / iPad（PWA） | [打开网页版](https://jl77saka.github.io/wizdaphnewiki-offline/) | 无需越狱 / 签名：Safari 打开 → 分享 → **添加到主屏幕** |

> 安卓版与 Windows 版功能一致。首次启动会稍慢（需要解包资源）。

### iPhone / iPad 使用说明（PWA）
1. 用 **Safari** 打开 <https://jl77saka.github.io/wizdaphnewiki-offline/>；
2. 点击底部「分享」→「添加到主屏幕」，桌面会出现「达芙妮图鉴」图标，点开即为全屏独立应用；
3. 首次联网打开后核心页面会缓存到本地，之后可以离线使用；图片/数据页在首次查看后自动缓存；
4. 评级、计时器、成就保存在该主屏幕应用的本地存储中（与 Safari 标签页相互独立，请始终从主屏幕图标打开）；如需备份计时器可用页面右上角「导出 / 导入」。

## 功能

### 角色评级
- S+ / S / A / B / C 评级榜，支持**直接拖动角色卡片**调整评级
- 点击角色头像编写 / 查看该角色的评价：**推荐个体和加点** + **角色评语**
- 支持导出评级 JSON；Windows 版默认评级随 exe 内置，可在 exe 同目录生成 `ratings.json` 并持久化

### 数据查看器（仿 wiki DataSearcherV2，共 14 个页签）
- **角色**：搜索 / 稀有度 / 种族 / 属性 / 性别 / 性格 / 缘分 / 职业筛选
- **技能**：搜索、类型、职业、来源、子效果筛选；详情含每级消耗、威力、数值表、来源角色
- **武器 / 防具**：类型按钮、特性、特典、妖精可用性、满强化 / 满材质补强视图、基准值对比配色
- **妖精 / 杂物 / 成就 / 物品 / 商店 / 遗物 / 敌人 / 地图 / 敌群 / 加护**：对应 wiki 的全部数据页，含筛选、分页与详情弹窗
- 角色列表按上线时间从新到旧排序

### 角色详情页（仿 wiki）
- 基本信息：情报、信息、1 级初始数值、拥有的技能
- **特性/能力值**：等级（1–70）、阶级、个体、意志力、克己、职业、修正值计算器；成长率、特性值、能力值范围表
- **对话**：营地对话 + 酒馆对话（正确选项高亮）
- **画廊**：结缘立绘 / 头像 / 全身立绘、肖像大图 / 肖像画、卡池横幅等
- 角色技能可点击直接查看技能详情；技能、装备、敌人、物品、商店等页面之间均可互相跳转

### 3D 模型查看器
- 顶栏「模型」页：收录 47 个游戏 GLB 模型，分类为 **角色（35）/ NPC（8）/ 敌人（4）**，支持分类筛选与中英文名称搜索
- 自由视角：左键拖动旋转、滚轮缩放、右键平移；手机单指旋转、双指缩放 / 平移
- 预设视角（默认 / 正面 / 背面 / 左侧 / 右侧 / 俯视）、线框模式、地面网格、自动旋转、全屏、保存 PNG 截图
- 详情页显示三角面数、网格 / 材质 / 贴图数量、文件大小与源文件名
- 模型页底部附作者与许可署名（CC BY 4.0）

### 奖励计时器（仿 wiki DropRecorder）
- 临期 / 预设（固定周期 + 6 个区域共 112 条）/ 自定义
- 快速记录、修改记录时间、历史记录（最多 100 条）、最后检查时间、隐藏/显示、隐藏项过滤
- 自定义项目支持新增、编辑、复制、删除、拖动排序、标记为杂物
- 支持导出 / 导入 JSON（覆盖 / 旧数据优先 / 新数据优先）

### 攻略
- 收录 wiki 主命名空间的 363 篇攻略页面（内置于应用，无需联网）
- 分组：入门与导航、迷宫与地图攻略、委托与任务、高难与活动、有缘人、职业与技能、系统与机制、特效装备、成就与其它
- 支持页面内子页面分组折叠、标题搜索、页面内链接跳转、图片查看、Tab 切换、折叠表格等
- 攻略中的物品 / 装备 / 技能 / 角色 / 敌人名称可点击直接打开应用内对应详情

## 模型来源与署名

模型页中的 3D 模型为 Sketchfab 创作者 **fiststate** 的系列作品（例如 "Tessa - Wizardry Variants Daphne"、<https://skfb.ly/pH7X7>，"Savia - Wizardry Variants Daphne"、<https://skfb.ly/pH7WU> 等，各模型有各自的 Sketchfab 页面），均依 **Creative Commons Attribution 4.0（CC BY 4.0）** 许可使用：<http://creativecommons.org/licenses/by/4.0/>。

模型版权归原作者所有，本应用仅作非官方离线图鉴展示；应用内「模型」页底部同样注明了作者与许可署名信息。

## 数据保存说明

| 数据 | Windows 版 | Android 版 |
|---|---|---|
| 角色评级 | exe 同目录 `ratings.json`（首次运行时使用内置默认评级） | 应用内 WebView 本地存储（`localStorage`） |
| 奖励计时器 | 浏览器 `localStorage` | 应用内 WebView 本地存储 |
| 成就完成勾选 | 浏览器 `localStorage` | 应用内 WebView 本地存储 |

> Windows 版关闭浏览器后后台程序会自动退出（EventSource 长连接检测，约 4 秒内退出）。  
> 安卓版正常覆盖安装会保留本机数据；卸载应用或清除应用数据会重置为内置默认内容。

## 项目结构

```
├── app/                  # 离线 Web 应用（HTML/CSS/JS、数据、图片、攻略页面、models/ 模型与缩略图）
├── server.py             # Windows 版本地 HTTP 服务器（纯标准库，PyInstaller 打包入口）
├── default_ratings.json  # 内置默认评级（101 条）
├── android/              # 安卓 WebView 外壳源码（MainActivity / Manifest / 图标）
└── tools/                # 从 wiki 抓取与生成数据的 Python 脚本
```

## 构建

### Windows exe
```bash
pip install pyinstaller
pyinstaller --onefile --noconsole --clean --name wizapp \
  --add-data "app;app" --add-data "default_ratings.json;." server.py
```

### Android APK
使用 Android SDK（platform 34 / build-tools 34.0.0）与 JDK 17：
1. 将 `app/` 复制到 `assets/www/`；
2. `aapt2 compile --dir res -o res.zip`，再 `aapt2 link` 打包 Manifest、资源与 assets；
3. `javac` 编译 `MainActivity.java`（注意包含 `MainActivity$1.class`），`d8` 生成 `classes.dex` 并加入 APK；
4. `zipalign` 对齐后 `apksigner` 签名。

## 数据来源与免责声明

- 数据与图片抓取自 [巫术达芙妮中文维基](https://wizdaphne.huijiwiki.com)（Data 命名空间 + 主页攻略页面）。
- 3D 模型来自 Sketchfab 创作者 **fiststate**，依 CC BY 4.0 许可使用（详见上文「模型来源与署名」）。
- 本项目为爱好者制作的非官方离线工具，与游戏官方及 wiki 无关；游戏内容、图片及相关资料的版权归原权利方所有，仅供学习与交流使用。
