#!/usr/bin/env python3
"""v14 100人优化团队落地: style后果门/后三位伏笔与日常/情敌赢一局/终集去同构/梗降频/集名路线中立。
AI模拟100人评估驱动,非真人。旧节点id全保留,新增v14*节点,旧存档兼容。"""
import json, copy
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
p=ROOT/'data/story.json'; d=json.loads(p.read_text(encoding='utf-8')); N=d['nodes']
SP={'shen':'沈清晏','lin':'林晚晴','tang':'唐小棠','gu':'顾令仪','jiang':'姜星遥','su':'苏小满','xu':'许曼柔','buddy':'陈大炮','lu':'陆天骄','zhang':'章韦碣','sys':'','none':''}
def node(nid,who,tx,bg,nxt,expr='normal'):
    N[nid]={'who':who,'sp':SP[who],'tx':tx,'bg':bg,'expr':expr,'next':nxt}
def gate(gid,anchor,bg,gate_tx,branches,target):
    """anchor.next -> gate(routes by dominant style) -> 3-node branch -> target"""
    node(gid,'sys',gate_tx,bg,branches['cold'][0][0])
    N[gid]['routes']=[
        {'if':{'dominant':['style_cold','style_tease','style_flirt'],'eq':'style_cold'},'next':branches['cold'][0][0]},
        {'if':{'dominant':['style_cold','style_tease','style_flirt'],'eq':'style_tease'},'next':branches['tease'][0][0]},
        {'if':{'dominant':['style_cold','style_tease','style_flirt'],'eq':'style_flirt'},'next':branches['flirt'][0][0]},
        {'if':{'default':True},'next':target}]
    for style,lines in branches.items():
        for i,(nid,who,tx) in enumerate(lines):
            nxt=lines[i+1][0] if i+1<len(lines) else target
            node(nid,who,tx,bg,nxt,'shy' if who not in ('zhang','sys','none','buddy') else 'normal')
    N[anchor]['next']=gid

# 1) style后果门 x4: 冷处理有真实代价(她退半步/消息变短/换他主动),挑逗/反撩各有回收
gate('v14g1','c1247','living','交割周结束，手机安静了两天。',{
 'cold':[('v14g1c1','shen','文件发你了。没别的事。'),('v14g1c2','zhang','想约个早餐，字打了又删。'),('v14g1c3','none','第二天豆浆摊前，没人等他。')],
 'tease':[('v14g1t1','shen','你逗人的本事，收一收。'),('v14g1t2','zhang','收了，怕你无聊。'),('v14g1t3','shen','……明早六点，老地方。')],
 'flirt':[('v14g1f1','shen','你那句我养你，我记账了。'),('v14g1f2','zhang','三块钱，记一辈子？'),('v14g1f3','shen','利息另算。明早见。')]},'c201')
gate('v14g2','c3158','living','竞业案的事，先放一放。',{
 'cold':[('v14g2c1','lin','夜班忙，先不聊了。'),('v14g2c2','none','保温桶空着还回来，洗得很干净。'),('v14g2c3','zhang','冷着冷着，冷的是自己。')],
 'tease':[('v14g2t1','lin','你逗我，我可记仇。'),('v14g2t2','zhang','记吧，汤我还喝。'),('v14g2t3','lin','下次夜班，你来送。')],
 'flirt':[('v14g2f1','lin','查岗式送我，你认真的？'),('v14g2f2','zhang','认真的，养生先行。'),('v14g2f3','lin','那……我等你下班。')]},'c401')
gate('v14g3','c5103','living','邀约一条接一条，手机发烫。',{
 'cold':[('v14g3c1','tang','你最近回消息，好慢啊。'),('v14g3c2','lin','早点睡。'),('v14g3c3','zhang','原来冷过头，人会退半步。')],
 'tease':[('v14g3t1','tang','逗我上瘾了是吧？'),('v14g3t2','zhang','茶馆的茶，越逗越香。'),('v14g3t3','tang','贫嘴。明天来扶招牌。')],
 'flirt':[('v14g3f1','shen','邀约这么多，你选哪个？'),('v14g3f2','zhang','选离家近的那个。'),('v14g3f3','shen','那就是我这边。记住了。')]},'c601')
gate('v14g4','c7144','living','旅行定不下来，群里先静了。',{
 'cold':[('v14g4c1','buddy','哥，你冷过头了。'),('v14g4c2','buddy','人家不追了，你慌不慌？'),('v14g4c3','zhang','慌。这次换我主动。')],
 'tease':[('v14g4t1','buddy','哥，你逗谁谁上头。'),('v14g4t2','zhang','低调，我不炫耀这个。'),('v14g4t3','buddy','你这叫躺平？我叫躺枪。')],
 'flirt':[('v14g4f1','buddy','哥，反撩过头了吧？'),('v14g4f2','zhang','过头了，就收不住。'),('v14g4f3','buddy','行，伴郎我先预订。')]},'c801')

# 2) 第六集: 后三位媒体伏笔(未认识,只擦肩)+陆天骄赢一局(抬租成功,主角付代价)
seq=[('v14f1','sys','刷手机，直播片段跳出来。','living'),
     ('v14f2','su','家人们，今天不卖货，唱歌！','living'),
     ('v14f3','zhang','声音挺甜。划过去了。','living'),
     ('v14f4','sys','商场大屏，巡演海报换了新。','living'),
     ('v14f5','jiang','如何呢，又能怎。','living'),
     ('v14f6','sys','民宿广告里，海岛的茉莉开了。','beach'),
     ('v14f7','lu','老街铺面，我先签了隔壁！','restaurant'),
     ('v14f8','lu','租金我抬三成，你跟不跟？','restaurant'),
     ('v14f9','zhang','跟。多付三个月，记你账上。','restaurant'),
     ('v14f10','buddy','哥，这局他真赢了。','restaurant'),
     ('v14f11','zhang','赢一局而已。日子长着呢。','restaurant')]
for i,(nid,who,tx,bg) in enumerate(seq):
    node(nid,who,tx,bg,seq[i+1][0] if i+1<len(seq) else 'c5103')
N['c5102']['next']='v14f1'

# 3) 第九集末: 已认识的后三位日常补戏(条件生成,没认识不出现)
node('v14x0','sys','晚宴前一晚，手机亮了一下。','living','v14x1')
N['v14x0']['routes']=[
 {'if':{'flag':'met_xu'},'next':'v14x1'},
 {'if':{'flag':'met_jiang'},'next':'v14j1'},
 {'if':{'flag':'met_su'},'next':'v14s1'},
 {'if':{'default':True},'next':'c8167'}]
for lines in [[('v14x1','xu','茉莉开了，拍给你看。'),('v14x2','zhang','好看。明天带一枝来？'),('v14x3','xu','嗯。别迟到，小章。')],
              [('v14j1','jiang','巡演间隙，明晚我到。'),('v14j2','zhang','接机牌写小点，放心。'),('v14j3','jiang','哼。写大点也行。')],
              [('v14s1','su','明晚不直播，陪你吃饭。'),('v14s2','zhang','家人们知道了，不炸？'),('v14s3','su','炸就炸，这波我站你。')]]:
    for i,(nid,who,tx) in enumerate(lines):
        node(nid,who,tx,'living',lines[i+1][0] if i+1<len(lines) else 'c8167','shy' if who!='zhang' else 'normal')
N['c8166']['next']='v14x0'

# 4) 集名路线中立(宅家线无卡座/姜线无榜一/游艇线无海岛)
ren={'第七集《误入卡座》':'第七集《今晚去哪》','第八集《榜一掉马》':'第八集《晚宴与后台》','第九集《海岛来信》':'第九集《远方来信》'}
for n in N.values():
    if n.get('chapter') in ren: n['chapter']=ren[n['chapter']]
    cc=n.get('chapterCard')
    if cc and cc.get('title') in ren: cc['title']=ren[cc['title']]

# 5) 说话人误标 + 梗降频/旁白去结论/终集去同构(落选者先沉默再祝福,结局收束句各异)
N['c464'].update({'who':'none','sp':''})
REWRITE={
 'c1247':'她合上合同，脚步慢了半拍。','c2151':'茶香里，她把杯子推近了一点。',
 'c6166':'旧人都在，日子照样有滋味。','c7141':'问题留着，明天再答。',
 'c8165':'她打了又删，最后只发了个句号。','c8166':'明晚的晚宴，谁都不想缺席。',
 'c963':'全场安静，等他开口。','c966':'今晚，我给一个答案。','c967':'想好了。今晚，给一个答案。',
 'c937':'别急，一个个说，我都听。','c939':'谢谢大家，陪我慢慢来。',
 'c6196':'六点，迟到你请早餐。','c806':'省下的，够请你吃早餐。','c821':'八块省得漂亮，早餐我请。',
 'c822':'不用，省下的就是早餐钱。','c8106':'能省则省，早餐钱就有了。',
 'c949':'豆浆凉了。……我再去买。','c976':'拎菜我专业，早餐你买。',
 'c983':'……豆浆我包了。先让我缓缓。','c994':'豆浆我包了。老街，我常来坐坐。',
 'c9105':'海岛的早餐，我请。砍价成功。','c9116':'庆功宴我订好了，不许缺席。','c9138':'早餐我包了。合伙愉快。',
 'c9153':'豆浆，茶，汤，茉莉，都在桌上。',
 'c978':'女王的家，灯亮了一整夜。','c989':'热汤上桌，围裙还没解。','c9100':'老街的茶，守住了。',
 'c9111':'茉莉小筑，有了新盼头。','c9122':'歌声回来那天，他在接机口。','c9133':'工作室官宣，弹幕刷了整夜。',
 'c9144':'终身条文，签了。','c9145':'不想辜负谁，就一起过日子。','c9155':'慢慢来的人，慢慢把家坐满。',
 'c9130':'先把工作室做大。别的，以后再说。'}
for k,tx in REWRITE.items():
    assert k in N,k; N[k]['tx']=tx


# 6) 复测P0再修: c590假分支做实(旗标回收)/错过提示/章节目标去排班/旧人跨集推进/关键长句
node('v14r0','buddy','哥，上次说去哪来着？','living','v14r1')
N['v14r0']['routes']=[{'if':{'flag':'go_bar'},'next':'v14r1'},{'if':{'flag':'go_art'},'next':'v14r2'},{'if':{'flag':'stay_home'},'next':'v14r3'},{'if':{'default':True},'next':'c609'}]
node('v14r1','zhang','酒吧。包厢我订好了，今晚见分晓。','living','c609')
node('v14r2','zhang','艺术展。白天没看懂，晚上接着看。','living','c609')
node('v14r3','zhang','宅家。游戏开黑，谁都别想拉我出门。','living','c609')
N['c608']['next']='v14r0'
for o in N['c830']['choices']:
    o['hint']='慢热 · 会认识新的人' if '海岛' in o['label'] else '上流 · 错过海岛那个人'
GOALS={'第二集《交割周》':'核完交割的账，查清恩人旧事','第三集《老街的茶》':'守住老街茶馆，租金谈下来','第四集《一碗丝瓜汤》':'熬过夜班，把报告乌龙说清','第九集《远方来信》':'去远方，或留在名流局'}
for n in N.values():
    cc=n.get('chapterCard')
    if cc and cc['title'] in GOALS: cc['goal']=GOALS[cc['title']]
# 旧人跨集推进: 三集沈电话(交割后续),五集林/唐消息(各自线推进)
node('v14o1','shen','交割尾款到了。还有，恩人的事，我还在查。','restaurant','v14o2','cool')
node('v14o2','zhang','查到了，记得请我喝茶。','restaurant','c2151')
N['c2150']['next']='v14o1' if 'c2150' in N and N['c2150'].get('next')=='c2151' else N['c2150']['next']
node('v14o3','lin','胃药吃了吗？拍卖行空调冷，记得添衣。','auction','v14o4','shy')
node('v14o4','tang','茶馆租金谈下来了！回来请你喝新茶！','auction','c4115')
# insert before c4115: find its prev in current graph
for k,n in list(N.items()):
    if n.get('next')=='c4115' and not k.startswith('v14o'): n['next']='v14o3'
LONG={'c928':'收购你，一辈子。……这句话，我练了很久，敢签吗。',
 'c931':'回家吃饭，一辈子。汤我熬，你只管回来，行吗。',
 'c932':'茶泡一辈子，你敢喝吗？老街的店，缺个陪我守的人。'}
for k,tx in LONG.items(): N[k]['tx']=tx

d['chapter']='全本（十集事件分集）v14'
p.write_text(json.dumps(d,ensure_ascii=False,indent=1),encoding='utf-8')
print('nodes',len(N))
