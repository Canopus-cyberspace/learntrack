const CHAT_BY_COURSE = {
  数据结构: [
    '我是计算机大一学生，想从链表开始学习数据结构',
    '指针和引用我总是搞混，帮我分析一下',
    '给我出几道链表的练习题',
  ],
  操作系统: [
    '我在学操作系统，想先搞懂进程和线程的区别',
    '虚拟内存和物理内存的关系我总是理不清',
    '给我讲讲死锁的四个必要条件',
  ],
  计算机网络: [
    '我在复习计网，TCP 三次握手想彻底搞懂',
    'HTTP 和 HTTPS 的区别能举例说明吗',
    '子网划分我总是算错，帮我理一下思路',
  ],
  数据库系统: [
    '我是数据库初学者，事务 ACID 各是什么意思',
    '索引为什么能加快查询，能结合例子讲吗',
    '第一范式到第三范式能帮我串讲一下吗',
  ],
  软件工程: [
    '我想了解敏捷开发和瀑布模型的区别',
    '需求分析阶段一般怎么做，有例子吗',
    '单元测试和集成测试怎么区分',
  ],
  编译原理: [
    '词法分析和语法分析分别是干什么的',
    '中间代码生成这块我没太搞懂，能讲讲吗',
    'LR 和 LL 分析分别适合什么场景',
  ],
}

const TUTOR_BY_COURSE = {
  数据结构: ['链表插入的时间复杂度是多少？', '快排为什么不稳定？', '二叉树前序遍历怎么实现？'],
  操作系统: ['进程和线程有什么区别？', '什么是死锁？如何预防？', '虚拟内存的作用是什么？'],
  计算机网络: ['TCP 和 UDP 的区别？', '三次握手的过程？', 'HTTP 和 HTTPS 有何不同？'],
  数据库系统: ['什么是事务的 ACID？', '索引为什么能加快查询？', '第一范式是什么？'],
  软件工程: ['敏捷和瀑布各适合什么项目？', '用例图和需求规格说明有什么关系？', '白盒测试和黑盒测试的区别？'],
  编译原理: ['词法分析器怎么识别 token？', 'LL(1) 和 LR(1) 有何不同？', '什么是语法制导翻译？'],
}

const DEFAULT_CHAT = [
  '说说我的学习基础和当前目标',
  '这门课里我最容易混淆的概念有哪些？',
  '给我出几道练习题检验一下',
]

const DEFAULT_TUTOR = [
  '这门课最核心的知识点是什么？',
  '能举一个通俗的例子帮我理解吗？',
  '常见考点和易错点有哪些？',
]

function promptsFor(map, courseId, fallback) {
  if (!courseId) return fallback
  if (map[courseId]) return map[courseId]
  return [
    `我正在学《${courseId}》，想梳理一下核心知识框架`,
    `《${courseId}》里有哪些容易混淆的概念？`,
    `给我出几道《${courseId}》相关的练习题`,
  ]
}

export function getChatSuggestions(courseId = '') {
  return promptsFor(CHAT_BY_COURSE, courseId, DEFAULT_CHAT)
}

export function getTutorPrompts(courseId = '') {
  return promptsFor(TUTOR_BY_COURSE, courseId, DEFAULT_TUTOR)
}
