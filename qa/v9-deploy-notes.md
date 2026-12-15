# v9部署说明
顺序(新配音资产先GitHub后Space,避免CDN引用不存在资产):
1. GitHub daydream: 用 ~/workspace/daydream-v9-changed.zip 在Codespace解压覆盖,DELETIONS.txt注明无删除,commit `v9: true choice branching` 后push。zip含代码/1367节点数据/432条新配音/脚本/QA报告与截图。
2. Meta Space wo-yue-ju-jue-ta-men-yue-ai-wo: artifact.edit 同步本地 index/css/js/data(资产走jsDelivr @main+兜底),探针验证选项hint/memory/章节门/隐藏选项/手机390。
3. artifact.share 分享卡待用户批准,未批准不发布;批准前公开链接仍是v8。daydream.superwahaha.xyz 域名部署平台未明,仍旧版。
