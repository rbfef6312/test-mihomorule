# Configfull Substore 脚本

将 [Lanlan13-14/Rules](https://github.com/Lanlan13-14/Rules) 的 configfull.yaml 与 [powerfullz/override-rules](https://github.com/powerfullz/override-rules) 的 convert.js 合并为 Substore MIHOMO 可直接引用的脚本格式。

## 功能

- 无需手动配置 proxy-providers，节点从订阅自动解析
- 故障转移 fallback（地区节点组）
- 低倍率节点独立策略组
- Telegram 独立策略组
- 落地节点、quic 屏蔽等可选参数

## 使用

在 Substore 的 MIHOMO 覆写中引用本仓库的 `configfull.js`：

```
https://raw.githubusercontent.com/<你的用户名>/<仓库名>/main/configfull.js
```

### 参数

| 参数 | 默认 | 说明 |
|------|------|------|
| loadbalance | false | 启用负载均衡 |
| landing | false | 启用落地节点 |
| quic | false | 允许 QUIC（false 时屏蔽 UDP 443） |
| ipv6 | false | 启用 IPv6 |
| threshold | 0 | 地区节点数少于此值时不显示分组 |

## 自动同步

本项目通过 GitHub Actions **每日自动**拉取上游更新并推送到本仓库：

- 上游来源：`Lanlan13-14/Rules` 的 configfull.yaml
- 同步内容：rule-providers、rules
- 执行时间：每天 02:00 UTC（北京时间 10:00）
- 也可在 Actions 页手动触发「每日同步上游」

## 本地同步

```bash
npm install
npm run sync
```

## 致谢

- [powerfullz/override-rules](https://github.com/powerfullz/override-rules) - convert.js
- [Lanlan13-14/Rules](https://github.com/Lanlan13-14/Rules) - configfull.yaml
