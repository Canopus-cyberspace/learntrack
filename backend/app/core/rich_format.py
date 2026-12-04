"""对话富交互组件格式说明，供 LLM system prompt 引用。"""

MATH_MARKDOWN_HINT = """
排版要求：
- 数学公式用 LaTeX：行内 $A^T$、独立公式 $$\\det(A)\\neq 0$$
- 表格用标准 Markdown 表格语法，不要用 HTML 标签（禁止 <br>、<table>）
- 矩阵可用 $$\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}$$
"""

RICH_WIDGET_HINT = MATH_MARKDOWN_HINT + """
在摸底、诊断学习水平、分析掌握度、规划路径时，可穿插可交互组件（不要只用 emoji 假装复选框）。使用 Markdown 代码块，语言标记为 learntrack-widget，内容为 JSON（每条回复最多 2 个组件，前后须有说明文字）：

1. 单选/多选 choice：
```learntrack-widget
{"type":"choice","title":"你更熟悉哪种语言？","mode":"single","options":[{"id":"c","label":"C/C++","value":"我主要使用 C/C++"},{"id":"py","label":"Python","value":"我主要使用 Python"}]}
```

2. 图表 chart（bar/line/pie/radar）：
```learntrack-widget
{"type":"chart","chartType":"bar","title":"知识点掌握预估","data":[{"name":"数组","value":80},{"name":"链表","value":35}]}
```

3. 勾选清单 checklist（可提交多选）：
```learntrack-widget
{"type":"checklist","title":"你的学习目标（可多选）","options":[{"id":"exam","label":"通过数据结构考试","value":"目标：通过考试"},{"id":"leetcode","label":"打牢 LeetCode 基础","value":"目标：LeetCode 基础"}]}
```
"""
