"""内容安全与基础防幻觉检查（借鉴 LearnMate content_filter）"""

from __future__ import annotations

import re

SENSITIVE_PATTERNS = [
    r"炸药|爆炸物制作",
    r"赌博平台|色情",
]

MIN_ANSWER_LEN = 8


def filter_user_input(text: str) -> tuple[bool, str]:
    t = (text or "").strip()
    if not t:
        return False, "内容不能为空"
    for pat in SENSITIVE_PATTERNS:
        if re.search(pat, t, re.I):
            return False, "输入包含不当内容，请修改后重试"
    return True, ""


def filter_model_output(text: str) -> str:
    if not text or len(text.strip()) < MIN_ANSWER_LEN:
        return "抱歉，暂未生成有效回答，请换个问法或稍后重试。"
    return text


def kb_overlap_score(answer: str, context: str) -> float:
    """简单词重叠率，用于提示低置信回答。"""
    if not context.strip():
        return 0.0
    a = set(re.findall(r"[\u4e00-\u9fff]{2,}", answer))
    c = set(re.findall(r"[\u4e00-\u9fff]{2,}", context))
    if not a:
        return 0.0
    return len(a & c) / len(a)
