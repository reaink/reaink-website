---
title: VScode打开黑屏Typora打开黑屏等Nodejs构建应用打开黑屏问题
date: 2019-11-19 21:26:20
categories: ['其他']
tags: ['记录', '其他']
---

> Windows 中打开 VScode 与其他 Nodejs 构建的程序后黑屏没有正常显示程序界面内容

<!-- more -->

*原截图已失效，文中两幅示意图由 AI 根据原文重绘。*

![VS Code 的标题栏可见，窗口内容区一片黑。](./vscode-open-electron-app-error/window-black-diagram.png)

## 解决方法

右键点击程序，打开「属性」，在「兼容性」选项卡下勾选**以兼容模式运行这个程序**。

![程序属性的「兼容性」选项卡中已勾选「以兼容模式运行这个程序」。](./vscode-open-electron-app-error/compatibility-mode-diagram.png)

其他应用程序同理即可正常显示
