# 用 WebDAV 在设备之间恢复导航

打开设置，在「数据备份」中展开「加密云备份 · WebDAV」。你需要一个自己有读写权限的 WebDAV 服务和一个已存在的目录。

1. 填写完整的 HTTPS 文件地址，例如 `https://dav.example.com/backups/comecome.bin`。首次保存会创建文件。
2. 服务要求 Basic 认证时，填写 WebDAV 账号和应用密码。
3. 设置一个独立的加密口令，点击「保存到云端」。请自行保管口令。ComeCome 没有找回功能。
4. 在另一台设备打开同一栏，输入相同的文件地址、账号和加密口令，点击「从云端恢复」。核对个人站点数后确认恢复。ComeCome 会替换该设备上的个人目录，并恢复备份中选择的来源和偏好。

ComeCome 在浏览器里使用 PBKDF2-SHA-256 和 AES-256-GCM 加密文件。账号、应用密码和加密口令只在本次设置页面使用。普通 JSON 导出是明文，适合本地备份或迁移旧版数据。

选择内置目录时，备份仍会保留你单独保存的个人目录。没有个人目录时，恢复操作会提示是否清除目标设备的个人目录。导入旧版备份会将其中的全部站点保存为个人目录，并切换到该目录。

## 配置跨域访问

当 WebDAV 服务与 ComeCome 使用不同的源时，在服务或反向代理上为 ComeCome 的实际源配置 CORS。预检、文件不存在的响应和成功响应都需要带上对应的跨域响应头。

| 响应头 | 值 |
| --- | --- |
| `Access-Control-Allow-Origin` | ComeCome 的实际源，包含协议和非默认端口 |
| `Access-Control-Allow-Methods` | `GET, PUT, OPTIONS` |
| `Access-Control-Allow-Headers` | `Authorization, Content-Type, If-Match, If-None-Match` |
| `Access-Control-Expose-Headers` | `ETag` |

覆盖文件时，服务需要提供强 ETag 并支持条件 PUT。两台设备同时保存时，较晚提交的设备会收到冲突提示，可以先读取云端内容。文件地址应直接指向可读写的资源。正式使用时，ComeCome 和 WebDAV 都应使用 HTTPS。
