# DSH Restart · DSH 重启

为 Windows 版 DeepSeek Harness 的「编辑」菜单右侧添加一个重启按钮。按钮随标题栏显示，支持中文和英文。

**请先保存工作。** 确认后插件会强制关闭当前桌面主进程，运行中的任务会中断。Host 退出后，插件按默认启动参数重新打开同一程序。它不会恢复未保存的输入，也不会重放上次的命令行参数。

## 安装

从 [Lyuuu22222/dsh-restart](https://github.com/Lyuuu22222/dsh-restart) 获取插件。安装后可核对包名 `@lyuuu22222/dsh-restart`。请勿用无作用域的 `dsh-restart` 从 npm 安装，那会安装其他作者的同名包。

1. 准备 Windows 桌面版 DSH 和系统自带的 Windows PowerShell 5.1。插件按 DSH `0.3.0-rc.3` 的桌面接口开发。
2. 下载并解压插件，或克隆仓库。将含有 `package.json` 和 `cordis.patch.yml` 的文件夹放在固定位置。
3. 在 DSH 的插件管理页选择从本地目录安装，选中该文件夹，启用「DSH 重启」。如果已经安装同类按钮，请先停用重复项。
4. 初次使用可先点击图标，再按 Esc 检查取消操作。通过本地链接安装时，移动文件夹前请先卸载插件。

无需安装 npm 依赖。普通网页和没有 Windows 菜单栏的客户端不显示按钮。

## 使用

- 点击圆形箭头，或在标题栏菜单中用方向键选中按钮后按 Enter 或空格。
- 确认框默认聚焦「取消」。按 Esc 或选择「取消」均不会发出请求。
- 选择「重启」后请等待。若正在修改插件配置，等安装或更新完成后再试。

若窗口关闭后没有重新打开，请检查桌面程序和 Host 是否已退出，再从开始菜单手动启动。Host 超过 20 秒未退出时，插件会停止等待，避免重复打开实例。

## 实现与测试

[客户端](client.js) 在桌面菜单中注册按钮和确认框。[Host](host.js) 使用 DSH 认证，仅接受来自回环地址、具有所有者身份和确认标记的 POST 请求。它检查桌面运行环境和配置写锁，将本机进程信息交给 [Windows 脚本](relaunch.ps1)。脚本核对程序路径、创建时间和父子关系，收到确认后才执行关闭。插件不访问登录数据，不修改系统执行策略。

在仓库根目录用 Node.js 22 或更高版本执行 `node --test`。自动测试模拟重启操作，不会关闭正在使用的应用。参见[验证记录](docs/项目日志.md)。

## English

On Windows, install the extracted folder as a local DSH bundle and enable **DSH Restart**. Use the circular arrow beside **Edit**. Press Esc to cancel. **Save your work first.** Confirming forcibly closes the desktop app and interrupts running tasks. The same executable reopens with default arguments after the Host exits. If the Host takes more than 20 seconds to exit, start DSH manually once it has stopped.

[MIT License](LICENSE)
