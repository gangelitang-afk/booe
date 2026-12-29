const categories=['全部','交互艺术','长读','工具','游戏']
const works=[
['pond','一池游鱼',1,'水墨互动','轻点水面投食，牵着鱼群游一程，落一方自己的印。','pond.webp','春桃、夏荷、秋枫、冬雪。鱼群追随指尖移动，停在喜欢的一刻，就能把画笺带走。','yunque'],
['axioms','43 条决策公理',2,'鸭哥 · 14 万字','从管理 AI 到管理自己，给日常判断找一把标尺。','axioms.svg','将一段合作中反复说过的话写成文档，下次就有了共同的起点。沿着这个例子，可以从第五条公理进入这部汇编。','agent-memory','收录汇编 · 原作 鸭哥（grapeot / yage.ai）'],
['ink-field','浑天',1,'精密天文机芯','在蓝宝石玻璃罩下，看齿轮如何驱动日月星辰。','clock.webp','把视线从飞行陀飞轮移到天球。放大轮系，观察每一对齿的啮合，再退远去看二十四节气与二十八宿。','pond'],
['lantern','七盏灯',4,'原创 · 人机 · 联机','七盏灯，七张签。你敢把 7 留到最后吗？','lantern.svg','每轮各封一签，大的得灯，唯独 1 能赢 7。同签时灯分滚入下一轮。','gomoku'],
['office-survivor','撑到周五 18:00',4,'职场肉鸽 · 本周工单','群消息、加急单、返工大表。今晚能准点下班吗？','friday.svg','早上九点，三条赛道同时来活。左右切换，躲过老板查岗。冰美式续命，“非我负责”挡刀，带薪如厕留到最忙的时候。','reflex'],
['agent-memory','Agent Memory 体系与原理',2,'Maki · 上下合集','从认知科学到工程实践，AI 如何拥有记忆？','memory.svg','上篇从记忆的定义和分类出发，下篇进入工程实现。读图时可以带着一个问题：哪些信息需要留到下一次对话？','job-radar','收录 · 原作 Maki（@pinkman1893）'],
['job-radar','job-radar',3,'开源 · Agent Skill','从一份简历出发，让 AI 持续追踪适合你的岗位。','radar.svg','拆解履历，把求职意愿和胜率摆进四象限，再按目标公司逐一检查官网职位变化。支持 Agent Skill 和零依赖 Python CLI。','resume-studio'],
['resume-studio','resume-studio',3,'开源 · 简历工程工作台','一份事实母版，五种简历版式，外加一页面试防卫卡。','resume-studio.svg','按岗位挑选证据，核对 PDF 的阅读顺序，再用防卫卡演练简历里每个数字的来历。含五国虚构样张和本地 Python 命令。','job-radar'],
['india','印度社会观察',2,'社会田野 · 24 页','从普通人的讨论出发，理解生活、经济与年轻一代。','india.webp','一份从讨论中整理出的社会切片。读到关于青年人、就业与国家抱负的判断时，也请一起看文末的来源与样本边界。','antigravity'],
['gomoku','五子棋',4,'同屏 · 人机 · 联机','发房间号给朋友，一黑一白，看谁先连成五子。','gomoku.svg','两个人，轮流落子。约朋友开一局，把房间号发给对方。','ludo'],
['yunque','云阙',1,'WebGL 2 · 4K','拖动群山，轻点云海，留下一幅自己的金色山水。','yunque-gallery.webp','轻点楼阁，逐层点亮灯火，惊起白鹭。停在曦光、绛霞或月白之间，给画卷落印，导出 4K 壁纸。','pond'],
['ai-death-stranding','或许正身处死亡搁浅',2,'sallyn · AI 使用史','从 2025 到 2026，一个人和 AI 相处的经历。','history.svg','从亲身体验回看一年里的工具变迁。原帖、追更和社区讨论一起保留，方便对照时间与语境。','agent-memory','收录 · 原作 sallyn（LINUX DO）'],
['antigravity','Google Antigravity 30 天观察',2,'产品观察','从海外社区和小红书的讨论里看产品变化。','antigravity.webp','产品的承诺与日常体验之间有多远？从模型、配额到实际使用边界，回看这三十天。','hermes'],
['procurement','采购机会看板',3,'数据看板','按岗位方向、公司分布和双指标比较采购与供应链机会。','procurement.svg','先选择关心的岗位，再看哪些公司和方向值得进一步研究。快照只反映采集时的情况。','job-radar'],
['zishen','紫神',3,'命理工作台','从《天纪》出发，在十二宫中查看紫微斗数排盘。','zishen.svg','十二宫是阅读的坐标。先看全盘，再进入单宫细读。仅供文化兴趣与娱乐。','ink-field'],
['hermes','Hermes Agent',3,'使用快照','用模型分布与会话统计回看 AI 助手的使用情况。','hermes.svg','这是一个使用记录档案。数据以原页标注的更新时间为准。','reddit'],
['reddit','Reddit 每日情报',3,'情报档案','按时间浏览收录的社区情报摘要。','reddit.svg','按归档日期回溯讨论焦点。这里保留的是快照，未连接实时信息流。','antigravity'],
['twenty-four','24 点',4,'算术 · 五题战书','四张牌，用加减乘除凑出 24。','twenty.svg','先从整除模式开始，逐次选牌合并。也可以选进阶版，发出五题竞速战书。','reflex'],
['reflex','眼明手快',4,'同屏 · 五轮战书','趁手比脑子更快，来一局反应力挑战。','reflex.svg','面对面同屏抢点，或发一封五轮中位数战书。','twenty-four'],
['ludo','飞行棋',4,'单人 · 2–4 人联机','掷一颗骰子，叫上朋友一起起飞。','ludo.svg','开好房间，把房间号发到群里，等好友入座。','gomoku'],
['courtyard','剪纸庭院',1,'旧版首页 · 2026','走进曾经的首页，看看一张书桌怎样长成一座庭院。','court.webp','这座纸雕庭院曾经是数字基地的门厅。沿着旧路牌再走一次，听听庭院里的毛毡钢琴。','ink-field']
].map(([id,title,type,meta,sub,image,note,related,credit])=>({id,title,type,meta,sub,image:'assets/v2/media/'+image,note,related,credit,category:categories[type],link:id+'.html'}))
const work=id=>works.find(x=>x.id===id)
const featured=['yunque','axioms','job-radar','office-survivor'].map(work)
// 题签在句中停顿处分行。
const pauses={yunque:"云海，",axioms:"自己，","job-radar":"出发，","office-survivor":"大表。"}
featured.forEach(item=>{item.breakAfter=pauses[item.id]})
const log=[['12.29','简历工程工作台上线，给每个数字备好追问。','resume-studio'],['12.28','点亮《七盏灯》，约朋友暗出火签。','lantern'],['12.28','放映厅与作品库上线，剪纸庭院留在馆藏里。','booe'],['12.27','《云阙》上线，给群山添了三种天光。','yunque'],['12.26','挖了一方小池，鱼群会跟着手指游。','pond'],['12.19','把书桌折成了可以走进去的剪纸庭院。','courtyard'],['12.13','归档《Agent Memory 体系与原理》上下篇。','agent-memory'],['12.13','《撑到周五 18:00》开工。','office-survivor']]