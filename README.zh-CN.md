<p align="center">
  <a href="https://oil-oil.github.io/oil-orca-office/"><img src="./assets/readme/hero.webp" width="100%" alt="Oil Office：给 Orca 里的 Bot 和 Agent 一间实时 3D 办公室"></a>
</p>

<p align="center"><a href="./README.md">English</a> · 简体中文</p>

<p align="center">
  <a href="https://oil-oil.github.io/oil-orca-office/"><b>▶ 在线试玩 3D Demo</b></a><br>
  <sub>不用安装，浏览器里直接玩，手机也行。</sub>
</p>

Oil Office 是一个 [Orca](https://github.com/stablyai/orca) 实时 3D 办公室插件。忙着的 Bot 和编程 Agent 坐在工位上敲键盘，等你拍板的会亮灯举手，闲着的就在两层 Loft 里摸鱼打游戏、溜达喝咖啡。

<p align="center">
  <a href="https://oil-oil.github.io/oil-orca-office/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="./assets/readme/oil-office-demo.webp">
    <img src="./assets/readme/oil-office-demo.gif" width="100%" alt="Oil Office 演示：四套主题与四季切换、下楼开会、请喝咖啡、鞭子督工和角色换装">
  </picture>
  </a>
</p>

## 安装使用

需要 Orca 桌面版 `1.4.315+`。

```sh
orca plugin install oil-oil/oil-orca-office
```

在右侧边栏打开 **Oil Office**。想看宽屏全景，按 `⌘⇧X`（`Ctrl+Shift+X`），或点面板顶部的展开按钮。鼠标悬停在任意角色身上，即可直达对应工作区、换装或单独请咖啡 / 抽一鞭。

## 四套主题，四季常新

<p align="center">
  <img src="./assets/readme/themes.webp" width="100%" alt="美式工业 Loft、加州阳光原木、温暖极简公寓、纽约深夜工作室，以及圣诞、跨年、春节和万圣节布置">
</p>

昼夜光影、春夏秋冬与圣诞、跨年、春节、万圣节装饰默认随本机时间自动切换，也可以在 **主题** 菜单里手动预览。

## 31 个盲盒角色

<p align="center">
  <img src="./assets/readme/cast.webp" width="100%" alt="31 个 3D 盲盒角色：25 个通用 Bot 形象与 6 个编程 Agent 专属形象">
</p>

25 套不重样通用 Bot 形象 + **Claude / Codex / Antigravity / Kimi / OpenCode / Gemini** 6 套专属形象，随时在 **换装** 里自由切换，也支持导入自定义 `.glb` 角色（见 [CONTRIBUTING.md](./CONTRIBUTING.md)）。

## 当一回老板

<p align="center">
  <img src="./assets/readme/perks.webp" width="100%" alt="六样老板道具：咖啡、披萨、奖金、黑胶、鞭子和巡视，以及 60/30/0 帧节能档">
</p>

请喝咖啡、投喂披萨、撒花发奖金、放黑胶、鞭子督工或巡视触发老板键。纯本地零网络请求运行：前台 60 fps、伴随 30 fps、切到后台自动 0 fps 停帧省电。

## 开源协议

[MIT](./LICENSE) · Three.js (MIT) · Draco (Apache 2.0)
