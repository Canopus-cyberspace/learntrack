"""辅导页图形化讲解 — LLM 输出结构化可视化数据"""

from __future__ import annotations

import asyncio
import logging
from typing import Any, AsyncIterator, Callable

from app.core.llm import get_llm_client

logger = logging.getLogger(__name__)

VISUAL_SYSTEM = """你是教学可视化讲解智能体。针对学生问题，只输出 JSON（不要 Markdown 代码块）。
格式：
{
  "title": "讲解标题",
  "subtitle": "一句话副标题",
  "lens": "当前视角名称",
  "lenses": [
    {"id": "compare", "label": "对比理解", "desc": "建立差异感"},
    {"id": "flow", "label": "流程拆解", "desc": "按步骤推进"},
    {"id": "layer", "label": "层次结构", "desc": "自上而下理解"}
  ],
  "metrics": [
    {"label": "核心概念", "value": "3"},
    {"label": "关键步骤", "value": "4"},
    {"label": "易错点", "value": "2"},
    {"label": "掌握预期", "value": "能讲清"}
  ],
  "left": {
    "title": "初学直觉",
    "caption": "容易怎么想",
    "snippet": "简短描述或公式",
    "nodes": [{"id": "a", "label": "节点名", "kind": "concept"}],
    "edges": [{"from": "a", "to": "b", "label": "关系"}]
  },
  "right": {
    "title": "结构化理解",
    "caption": "正确理解方式",
    "snippet": "简洁正确的表述",
    "nodes": [{"id": "x", "label": "节点名", "kind": "process"}],
    "edges": [{"from": "x", "to": "y", "label": "关系"}]
  },
  "bridge": {"label": "认知跳转", "hint": "从直觉到结构的关键一步"},
  "diagram_type": "tree|flowchart|compare",
  "tree": {
    "root": "1",
    "caption": "前序：根→左→右",
    "visit_order": ["1","2","4","3"],
    "nodes": [{"id":"1","label":"1","order":1}],
    "edges": [{"from":"1","to":"2","side":"left"}]
  },
  "mermaid_flow": "flowchart TD\\n    Start([开始]) --> VisitRoot[访问根]\\n    VisitRoot --> RecurseL[递归左子树]\\n    RecurseL --> RecurseR[递归右子树]\\n    RecurseR --> End([结束])",
  "mermaid_compare": "flowchart LR\\n    subgraph naive[初学]\\n      A[记顺序] --> B[背代码]\\n    end\\n    naive -->|重构| structured\\n    subgraph structured[结构化]\\n      C[根] --> D[左] --> E[右]\\n    end",
  "steps": [{"order": 1, "title": "步骤名", "detail": "具体说明"}],
  "takeaway": "一句话总结"
}
要求：
- 二叉树/遍历类问题：diagram_type=tree，必须填 tree（含 visit_order 访问顺序角标）
- mermaid_flow：算法递归/循环流程，flowchart TD，带 classDef 风格，8-15 行
- mermaid_compare：认知对比流程，flowchart LR + subgraph
- nodes 的 kind 只能是 concept|process|result|warning，每侧 3-5 个
- steps 3-5 步，与 mermaid_flow 一致
- 内容贴合课程教材"""

ProgressFn = Callable[[str, str, dict[str, Any] | None], None]

VISUAL_MARKER_START = "<!--lt-visual-->"
VISUAL_MARKER_END = "<!--/lt-visual-->"


def wrap_visual_answer(title: str, payload: dict[str, Any]) -> str:
    import json

    body = json.dumps(payload, ensure_ascii=False)
    return f"## 图形化讲解 · {title}\n\n{VISUAL_MARKER_START}\n{body}\n{VISUAL_MARKER_END}\n"


def _sanitize_mermaid(text: str) -> str:
    chart = str(text or "").strip().replace("\\n", "\n")
    if chart.startswith("```"):
        chart = chart.strip("`").replace("mermaid", "", 1).strip()
    return chart


def _maybe_enrich_tree(data: dict[str, Any], question: str) -> dict[str, Any]:
    q = question + str(data.get("title", ""))
    if not any(k in q for k in ("二叉树", "前序", "中序", "后序", "层序", "遍历")):
        return data
    data["diagram_type"] = data.get("diagram_type") or "tree"
    if not (data.get("tree") or {}).get("nodes"):
        raise ValueError("树类问题必须由模型返回实际 tree 节点")
    if "前序" in q and data.get("tree"):
        data["tree"]["caption"] = data["tree"].get("caption") or "前序遍历：根 → 左 → 右"
    return data


def _ensure_mermaid(data: dict[str, Any], question: str) -> dict[str, Any]:
    for key in ("mermaid_flow", "mermaid_compare", "mermaid"):
        if data.get(key):
            data[key] = _sanitize_mermaid(str(data[key]))
    data = _maybe_enrich_tree(data, question)

    if str(data.get("mermaid_flow", "")).strip():
        if not str(data.get("mermaid", "")).strip():
            data["mermaid"] = data["mermaid_flow"]
        return data

    steps = data.get("steps") or []
    if len(steps) >= 2:
        lines = ["flowchart TD"]
        for i, s in enumerate(steps):
            title = str(s.get("title", f"步骤{i + 1}")).replace('"', "'")[:20]
            lines.append(f'    S{i + 1}["{title}"]')
            if i > 0:
                lines.append(f"    S{i} --> S{i + 1}")
        data["mermaid_flow"] = "\n".join(lines)
        data["mermaid"] = data["mermaid_flow"]
        return data

    right = data.get("right") or {}
    nodes = right.get("nodes") or []
    edges = right.get("edges") or []
    if nodes:
        lines = ["flowchart TD"]
        for n in nodes:
            label = str(n.get("label", "")).replace('"', "'")[:16]
            lines.append(f'    {n["id"]}["{label}"]')
        for e in edges:
            lbl = str(e.get("label", "")).replace('"', "'")[:8]
            arrow = f' -->|{lbl}| ' if lbl else " --> "
            lines.append(f"    {e['from']}{arrow}{e['to']}")
        data["mermaid_flow"] = "\n".join(lines)
        data["mermaid"] = data["mermaid_flow"]
        return data

    raise ValueError("可视化模型未返回可用的流程步骤或结构节点")


def _normalize_visual(raw: dict[str, Any], question: str, course: str) -> dict[str, Any]:
    required = ("title", "left", "right", "bridge", "steps", "takeaway", "lenses", "metrics")
    missing = [key for key in required if not raw.get(key)]
    if missing:
        raise ValueError(f"可视化模型缺少字段：{', '.join(missing)}")
    for side in ("left", "right"):
        panel = raw[side]
        if not isinstance(panel, dict) or not panel.get("nodes"):
            raise ValueError(f"可视化模型的 {side} 面板缺少节点")
    if len(raw.get("steps") or []) < 2:
        raise ValueError("可视化模型至少需要两个讲解步骤")
    raw.setdefault("lens", str(raw["lenses"][0].get("label", "结构化理解")))
    raw.setdefault("subtitle", f"《{course}》可视化讲解")
    data = _ensure_mermaid(raw, question)
    return _maybe_enrich_tree(data, question)


async def generate_visual_explanation(
    *,
    question: str,
    course: str,
    context: str = "",
    on_progress: ProgressFn | None = None,
) -> dict[str, Any]:
    if on_progress:
        on_progress("analyze", "分析问题结构…", None)

    client = get_llm_client()
    prompt = f"课程：{course}\n学生问题：{question}"
    if context:
        prompt = f"参考资料：\n{context}\n\n{prompt}"

    data: dict[str, Any]
    raw = await client.chat_json(prompt, system=VISUAL_SYSTEM)
    data = _normalize_visual(raw, question, course)

    data = _ensure_mermaid(data, question)

    if on_progress:
        on_progress("layout", "构建可视化面板…", {"title": data.get("title")})

    return data


async def generate_visual_explanation_events(
    question: str,
    course: str,
    context: str = "",
) -> AsyncIterator[dict[str, Any]]:
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()

    def on_progress(step: str, message: str, extra: dict[str, Any] | None = None) -> None:
        payload: dict[str, Any] = {"type": "progress", "step": step, "message": message}
        if extra:
            payload.update(extra)
        queue.put_nowait(payload)

    async def run() -> None:
        try:
            visual = await generate_visual_explanation(
                question=question,
                course=course,
                context=context,
                on_progress=on_progress,
            )
            await queue.put({"type": "done", "visual": visual, "provider": "visual"})
        except Exception as exc:  # noqa: BLE001
            await queue.put({"type": "error", "message": str(exc)})

    task = asyncio.create_task(run())
    try:
        while True:
            ev = await queue.get()
            yield ev
            if ev.get("type") in ("done", "error"):
                break
    finally:
        await task
