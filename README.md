# 我叫ZWJ

> 我越拒绝，她们越爱我。ZWJ = 章韦碣首字母。

**▶ 在线游玩：https://daydream.superwahaha.xyz**

被美女包围的逆天抽象恋爱视觉小说。主角章韦碣表面工资4800被当屌丝，实际身家50亿卧虎藏龙；魅力溢出系统下，他越拒绝、越躺平，六位大小姐（冷艳总裁沈清晏、温柔医生林晚晴、傲娇明星姜星遥、甜妹主播苏小满、禁欲律师顾令仪、元气青梅唐小棠）和已婚少妇许曼柔越爱他。情敌陆天骄每章装逼破防。

- 全本成人版：序章+六章1367节点（v9选择真分支：39处选择每选项3节点差异段+累计计数器，章节门按冷处理/挑逗/反撩主导风格分流专属事件，累计解锁隐藏选项，终章求婚顺序随累计变化；v8主线脊柱与关系五阶段保留），40处选择零惩罚，47个QTE+8处触摸
- 章节：序章《严肃躺平》/第一章《相亲修罗场》/第二章《拍卖会一个亿》/第三章《酒吧之夜》/第四章《旅游艳遇》/第五章《豪门晚宴》/终章《七人同时求婚》
- 8结局：七位单人结局（含许曼柔带娃）+隐藏全员结局，结局图鉴、章节选择
- 全配音1367条+回调变体+回调变体配音+触摸二段破防配音（成人版固定，无清水版，全员成年），PC横屏+手机竖屏双端

## 运行
```bash
python3 -m http.server 8000   # 打开 http://localhost:8000
```
或直接双击 `index.html`（file:// 可开，剧情数据已嵌入）。

---
# 我叫ZWJ · 序章 + 六章

纯静态站点，无构建步骤。全本成人版已完成：序章+六章共 1367 节点，8结局（七单人+全员，含关灯/空镜/次日三段留白），章节首节点 `p01/c101/c201/c301/c401/c501/c601`。v6起成人版固定，清水版（tx_clean）已砍。终章好感≥30000或救场≥2触发系统过载金色全都要。

## 运行
```bash
cd ~/workspace/meinv-game
python3 -m http.server 8000   # 打开 http://localhost:8000
```
也可以直接双击 `index.html`（file://）：剧情数据已嵌入 `data/story.js`，不依赖 fetch。

## 剧情更新后
```bash
python3 scripts/embed_story.py   # story.json -> data/story.js（勿手改 story.js）
python3 scripts/validate.py      # 校验链接/可达(序章+各章首)/选项/QTE/数值键/年龄/chapter/ending
node scripts/qa-review.mjs          # 评审整改验收：收件箱/存档损坏恢复/回调/救场封顶/触摸只发一次
node scripts/qa.mjs              # Playwright 全流程 QA + qa/ 截图（借用 yelaixiang 的 playwright-core）
python3 scripts/story_rework_v6.py  # v6剧情整改（幂等，输出 qa/v6-voice-todo.json 待重录清单）
python3 scripts/story_rework_v7.py  # v7序章故事化（幂等，输出 qa/v7-voice-todo.json；诊断 qa/prologue-story-diagnosis.md）
node scripts/qa-v7.mjs              # v7三类模拟玩家推序章+双端截图 qa/v7-*.png（AI模拟非真人）
python3 scripts/story_rework_v8.py  # v8整体重构（幂等，输出 qa/v8-voice-todo.json 改词配音+删除清单）
python3 scripts/gen_voices_v8.py    # v8改词同声线快节奏配音（节点+聊天+回调变体）
node scripts/qa-v8.mjs              # v8指标/模拟玩家/收件箱锁定解锁/旧存档/双端截图 qa/v8-*.png（AI模拟非真人）
python3 scripts/story_rework_v9.py  # v9选择真分支（幂等自qa/backup-pre-v9重建，输出qa/v9-voice-todo.json）
python3 scripts/gen_voices_v9.py    # v9分支新节点同声线快节奏配音
node scripts/qa-v9.mjs              # v9路线差异率/章节门/隐藏选项/双端截图 qa/v9-*.png（AI模拟非真人）
node scripts/qa-dual.mjs         # 双端验收：1920/1366/390/360/844x390 截图 qa/dual-*.png + 快捷键实测
```
全本升级冒烟截图在 `qa/full-*.png`（标题/章节选择/结局图鉴/结算，390 + 桌面 + 360 + 横屏）。

## 功能（全本）
- **章节选择**：标题屏 + 菜单抽屉可进，列序章 + 六章标题，从任意章开始（重置数值，保留成人/静音/减弱动效/已读）；当前章高亮，未合并章「待开放」。
- **结局图鉴**：8 结局 `shen/lin/jiang/su/gu/tang/xu/all`，标题屏 + 菜单 + 结算屏可进；到达带 `ending` 字段节点自动解锁，存 `localStorage["meinv.gallery"]`（已解锁 id 数组）；已解锁显示 CG（`ending.cg` 优先，其次 `assets/cg/ending_<id>.jpg`，缺图占位）+ 标题/副题，未解锁显示 `???`。
- **结算屏**：显示当前结局 title/sub/CG（无 ending 时序章结算文案 + 后续预告）；按钮：下一章（按当前章推断，序章→c101，终章无）、章节选择、结局图鉴、回标题、重玩本章。
- **章节名**：HUD 胶囊 + 数值抽屉 + 菜单抽屉显示当前章节（节点 `chapter` 字段出现时更新并存档）；章节切换时大标题 toast。快进已读在章节边界/结局节点自动停。
- 双端质感：PC 横屏全屏舞台 / 手机竖屏触控 / 横屏手机紧凑；快捷键（空格/回车推进、1-8 选项、S 存档、H/B 回看、F 快进已读、M 静音、Esc 菜单/关闭覆盖屏）、成人版固定标识、QTE、配音重播、减弱动效全保留。

## 文件
- `index.html` 页面骨架（标题屏/HUD/抽屉/菜单/回看/QTE/双人CG/结算/章节选择/结局图鉴）
- `css/style.css` 双端样式：粉金奶油玻璃拟态、爱心/光斑粒子、聚光暗角、立绘圆角卡；新背景渐变兜底
- `js/app.js` 引擎：打字机、立绘卡槽位（左/中/右+双人同框）、弹幕、飘字、三种亲密 QTE（tap/hold/swipe，零惩罚）、配音预加载+ducking+重播、双槽自动存档+手动存档、触摸二段破防、章末微信深夜撤回彩蛋、终章系统过载、章节/图鉴/结算、键盘快捷键、减弱动效开关（尊重 prefers-reduced-motion）
- `data/story.json` 剧情源数据（勿由开发组改动）；`data/story.js` 为嵌入生成物
- `scripts/` embed / validate / qa
- `qa/` QA 截图（390×844、桌面、双端 dual-*.png、全本 full-*.png）

## 数据契约（新章节）
- 节点可带 `chapter: "第一章《相亲修罗场》"`（章节名，出现时更新 HUD/抽屉并存档、切换时大标题 toast）。
- 结局节点带 `ending: {id, title, sub, cg?}`，`id` ∈ `shen/lin/jiang/su/gu/tang/xu/all`；终章末节点 `next: "END"`。序章末 `p56.next` 改到 `c101` 后连续进第一章，引擎无需特判。
- 新 `who`：`gold/bro/auctioneer/chairman/singer/tourist/husband/elder`（characters 未合并时引擎有角色名/色兜底）。
- 新 `bg`：`restaurant/auction/bar/beach/onsen/banquet/wedding`（`assets/bg/<bg>.jpg`，缺图渐变兜底）。
- 新 `expr`：`dress/swim/bar/wedding/pregnant`。
- `validate.py`：章节首未合并只警告；全节点须从 p01 或任一章首可达；`next`/选项目标须存在（`END` 除外）；choices/QTE 结构、年龄标注（核心角色必须标成年、新角色建议标）、`tx_clean` 必须不存在（v6成人版固定）。

## 素材契约（缺失自动渐变占位+角色名，不白屏；到位后自动生效）
- `assets/char/<key>.jpg|.png` 日常立绘（jpg 优先）；`expr=gap/cool/dress/swim/bar/wedding` 找 `<key>_<expr>.jpg|.png`（如 `zhang_cool`），`expr=pregnant` 找 `xu_pregnant.jpg|.png`，均回退 `<key>.jpg/.png`
  key: zhang/shen/lin/jiang/su/gu/tang/xu/lu/ex + gold/bro/auctioneer/chairman/singer/tourist/husband/elder
- `assets/bg/<living|breakfast|door|door_night|restaurant|auction|bar|beach|onsen|banquet|wedding>.jpg`；`assets/poster.jpg` 标题海报
- 双人 CG：`double.cg` 优先，其次 `assets/cg/double_<a>_<b>.jpg`；caption 用 `double.caption` 或 `double.pair` 名通用化
- 结局 CG：`ending.cg` 优先，其次 `assets/cg/ending_<id>.jpg`
- `assets/voice/<节点id>.mp3`（成人版）；`assets/touch-voice/touch_<who>_<zone|break>.mp3`；`assets/bgm/main.mp3`、`heartbeat.mp3`、`pop.mp3`

## 数值
好感 favor / 修罗场 xiuluo / 热搜 hot / 含人量 999%（固定梗）/ 情敌破防 lu / 挖墙角进度 wall（许曼柔专属）/ 资产曝光度 asset（分母 /7）。数值条溢出钳制 0–100%。HUD 紧凑条（含当前章节）+「数值」抽屉详情，结算卡全量展示。

## 存档
localStorage 双槽 `meinv.save.main` / `meinv.save.bak`，含节点、数值、静音、回看记录、当前章节（名/序号/章首）、当前结局；visibilitychange/beforeunload 刷盘。
旧序章存档兼容：旧 `finished` 存档打开序章结算屏且可点「下一章」进 c101；旧 `nodeId` 存档照常恢复（章节按节点推断）。
结局图鉴独立存 `meinv.gallery`，重开/换章不清除。

## 评审整改（2026-12-15）
- 第一次拒绝由玩家完成（o30 三种动作，含 o31 原声）；老板三选（o08）后果在 m02 聊天与终章 r10 回调「这句话她居然还记得」。
- 聊天收件箱（v7）：私聊跟随每集当晚一段、群聊序章结尾一次，不连排；收件箱只含已到达未回段（不剧透未来），可先回谁或稍后读（HUD 收件箱补回，回复记录保存、奖励只发一次）；自动/快进避开聊天；存档恢复当前聊天。
- 每章核心动作回调：相亲筷子→r03、拍卖喊停/加码/捐→c249 成交凭证 r04、酒吧饮品→c3113 递杯人扶/可婉拒、旅游合照站位→相册 r07+图鉴、晚宴接汤→c549 救场人 r08、c591 后私下解释对象、终章婚礼方案+安保安排→结局请柬。
- 存档：已读全量保留；自动主槽+上一有效快照备份（main 损坏自动恢复）+手动槽分离显示（章节+角色+台词预览），手动失败明确提示。旧存档兼容（新字段缺省）。
- 数值：修罗场每满 100 记 1 次救场机会、余数 /100 显示（如 c156 召唤最早回复的人转移话题）；好感夸张总分保留；重复触摸数值只发一次（表情/台词/巴掌反馈照常，零惩罚）。
- 会议室背景 assets/bg/office.jpg（晨会不再用拍卖厅）；HUD 只突出本章目标+当前角色+好感，其余进数值抽屉；有存档时「继续游戏」首位；快捷键说明可折叠。

## v7 序章故事化（2026-12-15）
- 一条线性时间线：第1天吊老板辞职+沈清晏收购（私聊当晚），第2-7天林晚晴/姜星遥/苏小满/顾令仪/唐小棠/许曼柔各一集（具体事件冲突→玩家拒绝三选→她上头→钩子引出下一集→当晚私聊），第8-9天豪宅修罗场收束（早餐/验孕棒/前女友陆天骄/QTE/双人包围），群聊「躺平保卫战」只在结尾建一次。
- 全部旧节点 id 保留（旧存档兼容），新增 v201-v704 共 24 节点，总节点 1077→1101，选择 30→36；后续章节与 8 结局不动，tx_clean=0。
- 新增/改词 46 条同声线快节奏配音（-16 LUFS）；无节点删除。
- 诊断 `qa/prologue-story-diagnosis.md`，模拟玩家报告 `qa/prologue-sim-review.md`（AI 模拟，非真人）。

## v8 整体重构（2026-12-15）
- 主线脊柱：辞职清资产→沈清晏收购交割/资产托管→躺平创业计划（餐厅股份/老街铺面/海岛项目）→陆天骄商战线（竞业拱火/抢股权/买水军/抢地/联姻施压），女主因事件自然交汇，中间穿插日常/事业/打脸，不再排队登场。
- 关系五阶段错峰：高冷戒备→好奇→试探拉扯→心动破防→黏人（后期才黏）；同时最多1人破防、2人拉扯。选择三态冷处理/挑逗/反撩差异化反应。好感四级阶梯：登场兴趣+999盯上→+1999/+3999/+5999/+7999→+9999只留五章/终章。许曼柔表白挪五章、林晚晴「归我管」挪四章、顾令仪秘密线挪二章尾、夜袭touch只留沈+顾其余挪主场章（一章林/三章姜/四章苏/五章唐）。
- 瘦身：1101→944节点，主路径878→753点击（序章230→175），对白均长24.9→17.6字，>35字仅1条英文游客句；轮转/章尾结算/配角虚胖删减，章间选择真空补位（拍卖入场/酒吧稳场/海岛规矩/求婚前夜）。
- 收件箱锁定：开局灰锁「还没加任何人微信」，认识并加微信后逐步解锁联系人，群聊建群后出现；旧存档按pending/done/章节/已读推断迁移。
- 改词同声线快节奏配音重录（节点+聊天语音+回调变体，-16 LUFS）；模拟玩家报告 `qa/v8-sim-report.md`（AI模拟，非真人/真机）。
