# DSH Restart · DSH 重启

在 Windows 版 DeepSeek Harness 的标题栏里，**「编辑」右侧的空心圆形箭头**就是重启按钮。箭头跟随标题栏文字颜色。下图展示旧版位置，新版已去掉箭头中央的竖线并更新确认框。鼠标和键盘都能操作，重启请求由 DSH 验证身份。

| 鼠标悬停 | 键盘聚焦 |
| --- | --- |
| ![鼠标悬停在「编辑」右侧的圆形箭头上，提示「重启 DeepSeek Harness」](assets/screenshots/titlebar.png) | ![重启按钮获得键盘焦点后显示蓝色轮廓](assets/screenshots/keyboard.png) |
| 点击箭头打开确认框。 | 在「编辑」上按 <kbd>→</kbd> 选中箭头。 |

## 重启前先保存工作

**请等任务完成再重启。** 打开确认框时会检查 Agent、排队消息和后台作业。存在活动时会显示数量和「仍要重启」。检测失败会暂停重启，状态变化需要重新确认。插件通过「应用 → 退出」请求正常退出，请留意 DSH 自己的确认框。继续退出会中断任务，未保存的输入可能丢失。应用将按默认参数重新打开，不会重放上次的命令行参数。

![重启确认框提示任务会中断，键盘焦点默认停在取消按钮上](assets/screenshots/confirm.png)

| 操作 | 按键 |
| --- | --- |
| 在「应用」「编辑」和重启按钮之间循环移动 | <kbd>←</kbd> 或 <kbd>→</kbd> |
| 选中圆形箭头后打开确认框 | <kbd>Enter</kbd> 或 <kbd>Space</kbd> |
| 关闭确认框并返回重启按钮 | <kbd>Esc</kbd> |
| 在「取消」和「重启」之间切换 | <kbd>Tab</kbd> |
| 执行当前选项 | <kbd>Enter</kbd> 或 <kbd>Space</kbd> |

确认框默认选中「取消」。首次使用时，可以按 <kbd>Enter</kbd> 打开确认框，再按 <kbd>Esc</kbd> 退出。取消不会发出重启请求。

## 安装

适用于带有「应用 / 编辑」菜单栏的 **Windows 桌面版 DSH**，需要系统自带的 Windows PowerShell 5.1。普通网页不显示此按钮。以上截图来自 DSH `0.3.0-rc.4`。

1. 将安装包解压到固定位置，或克隆 [Lyuuu22222/dsh-restart](https://github.com/Lyuuu22222/dsh-restart)。如需修复只退出、未重新打开的问题，请核对 `package.json` 版本至少为 `1.0.2`，目录内应有 `supervisor.mjs`。
2. 在 DSH 插件管理页选择从本地目录安装，选中同时包含 `package.json` 和 `cordis.patch.yml` 的文件夹。
3. 核对包名 **`@lyuuu22222/dsh-restart`**，启用「DSH 重启」。如有同类按钮，请先停用重复项。

无需另装 npm 依赖。npm 上的无作用域包 `dsh-restart` 属于其他作者。通过本地链接安装时，请保留安装目录，移动前先卸载插件。

## 谁能发起重启

- [客户端](client.js) 在确认后发出带确认标记的 POST 请求。该标记用于表达操作意图，身份验证由 DSH 完成。
- [Host](host.js) 要求 DSH 认证通过，调用者身份为所有者（`owner`），连接来自本机回环地址。请求携带跨站来源标记时会被拒绝。插件不读取登录凭据。
- [Windows 脚本](relaunch.ps1) 核对桌面程序与 Host 的可执行文件路径、启动时间和父子关系。请求方不能指定要关闭的进程。
- [重启辅助程序](supervisor.mjs) 使用 DSH 自带的运行环境独立运行。Host 确认之前断开连接会取消重启。确认后，辅助程序会等旧桌面和 Host 都退出，再启动同一路径的桌面程序。

如果已有重启请求，或插件配置的写锁仍在，Host 会拒绝本次操作。请等待安装或更新结束后再试。桌面窗口关闭后，脚本最多等待 20 秒让 Host 退出。如果创建新进程失败或新进程在 12 秒内异常退出，[恢复程序](recovery.mjs) 会在 1.5 秒后重试，若仍失败再等 4 秒重试一次。正常退出或进程仍在运行时不会重复启动。若应用没有重新打开，请先确认旧进程已经退出，再从开始菜单启动 DSH。

## 验证

在仓库根目录使用 Node.js 22 或更高版本运行 `node --test`。Windows 测试会退出一个专用的测试进程，检查辅助程序能否继续运行，不会关闭桌面应用。1.1.0 已在 Windows 版 DSH 0.3.0-rc.4 上通过标题栏按钮完成实际重启。详见[项目日志](docs/项目日志.md)。

## English

DSH Restart adds a circular arrow beside **Edit** in the Windows title bar. Install the extracted [repository](https://github.com/Lyuuu22222/dsh-restart) as a local DSH bundle and verify the package name `@lyuuu22222/dsh-restart`. The unscoped npm package belongs to another author.

Use the arrow keys to move through the menu. Press **Enter** or **Space** to open the dialog. **Cancel** has focus by default. Press **Esc** to return without sending a request. The Host accepts only local requests authenticated by DSH as the owner.

**Save your work first.** Check the activity warning before continuing. DSH quits through its own menu, which can interrupt active work. Failed launches and early crashes are retried up to twice. The app reopens with default arguments after the Host exits. If the Host takes more than 20 seconds to exit, start DSH manually once it has stopped.

[MIT License](LICENSE)
