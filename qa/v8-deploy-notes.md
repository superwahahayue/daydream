# v8部署说明
顺序(新配音资产先GitHub后Space,避免CDN引用不存在资产):
1. GitHub daydream: 用 ~/workspace/daydream-v8-changed.zip 在Codespace解压覆盖+按 DELETIONS.txt 删除188个旧配音文件,commit/push。zip含代码/944节点数据/865条新配音/脚本/QA报告。
2. Meta Space wo-yue-ju-jue-ta-men-yue-ai-wo: artifact.edit 同步代码(index/css/js/data,资产走CDN引用)。子代理工具集只有artifact.restore/share/unshare,无edit——需父级执行edit。
3. artifact.share 分享卡待用户批准,未批准不发布;Space未同步前线上仍是v7,daydream.superwahaha.xyz 未推GitHub前仍是v7。
