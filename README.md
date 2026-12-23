# magpie-capy-bridge

把本机 [Capy](https://capy.ai) 桌面订阅的模型接入 [Magpie](https://magpie)。

## 原理

Capy 桌面应用在本机暴露网关 `http://127.0.0.1:54190`。插件把该网关注册为
magpie provider，并注入鉴权头（`Origin: capy://app` + `x-capy-binding-id` +
`Bearer`）转发请求。

## 前置条件（缺一不可）

1. **Capy 桌面应用正在运行**（网关随应用启动，端口随机分配后固定为当前会话端口；
   端口变化时需更新插件配置或使用网关端口发现）。
2. **完成终端/CLI 绑定**：在 Capy 应用内执行「连接终端 / Connect CLI」绑定流程。
   绑定后会得到：
   - `Binding ID`（请求头 `x-capy-binding-id`）
   - `Bearer Token`
3. Capy 账号内有可用模型订阅。

## 安装

在 Magpie 的「插件 → 添加插件」填入：

```
github:OWNER/magpie-capy-bridge
```

然后点「填入 Capy 绑定凭证」，粘贴 Binding ID 和 Bearer Token。

## 获取绑定凭证

绑定流程的凭证落盘位置（绑定 CLI 后自动生成）：

- `~/.capy/device/owner.sqlite`（绑定数据库）
- 或 Capy 终端绑定流程直接展示的 token

> 注：owner.sqlite 由 Capy CLI 写入；若该文件为空说明尚未完成绑定。
> 在 Capy 应用内找到「连接终端 / CLI / 配对设备」入口执行绑定。

## 已知边界（当前版本）

- 网关 `/v1/chat/completions` 是否为 OpenAI 兼容端点**未最终验证**——
  全部路径在鉴权层之后，需先完成绑定才能探测。
  若绑定后网关不是 OpenAI 兼容（Capy 内部为 WebSocket 转发协议），
  需要在 `loader.fetch` 里增加协议转换层（参考 doubao-work 插件的做法）。
- 网关端口在 Capy 重启后可能变化：重新在 Capy 内确认端口，或后续版本加入
  自动端口发现（扫描 `127.0.0.1` 上带 `Origin: capy://app` 校验的服务）。

## License

MIT
