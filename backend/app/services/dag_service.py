"""课程知识 DAG：拓扑排序 + 7 天路径切片"""

from __future__ import annotations

import json
from collections import deque
from pathlib import Path

from app.core.config import settings

RESOURCE_CYCLE = ["doc", "mindmap", "quiz", "code", "quiz", "doc", "doc"]
ACTIONS = [
    "阅读讲解文档，建立整体认知",
    "梳理思维导图，明确知识关联",
    "完成基础习题并订正",
    "动手完成代码案例",
    "综合习题巩固",
    "根据视频脚本自讲一遍",
    "整理笔记并完成自测",
]


def _dag_path(course: str) -> Path | None:
    p = Path(settings.KNOWLEDGE_DIR) / course / "knowledge_dag.json"
    return p if p.exists() else None


def load_dag(course: str | None = None) -> dict | None:
    course = course or settings.DEFAULT_COURSE
    path = _dag_path(course)
    if not path:
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def topo_order(dag: dict) -> list[dict]:
    nodes = {n["id"]: n for n in dag.get("nodes", [])}
    indeg = {nid: 0 for nid in nodes}
    adj: dict[str, list[str]] = {nid: [] for nid in nodes}
    for e in dag.get("edges", []):
        f, t = e["from"], e["to"]
        if f in nodes and t in nodes:
            adj[f].append(t)
            indeg[t] += 1
    q = deque([nid for nid, d in indeg.items() if d == 0])
    order: list[dict] = []
    while q:
        nid = q.popleft()
        order.append(nodes[nid])
        for nxt in adj.get(nid, []):
            indeg[nxt] -= 1
            if indeg[nxt] == 0:
                q.append(nxt)
    # 若有环或未覆盖节点，追加剩余
    seen = {n["id"] for n in order}
    for nid, node in nodes.items():
        if nid not in seen:
            order.append(node)
    return order


def _match_weak_nodes(order: list[dict], dag: dict, profile: dict[str, str], goal: str) -> list[dict]:
    """在不破坏先修顺序的前提下覆盖目标与薄弱知识点。"""
    hint = " ".join(
        str(profile.get(k, "")) for k in ("knowledge_base", "error_patterns", "learning_goal", "learning_progress")
    )
    blob = (goal + " " + hint).lower()
    scores: dict[str, int] = {}
    for node in order:
        title = node.get("title", "")
        score = sum(1 for ch in title if ch in blob)
        if title.lower() in blob or any(w in blob for w in title.split() if len(w) > 1):
            score += 3
        scores[str(node.get("id"))] = score

    parents: dict[str, set[str]] = {str(node.get("id")): set() for node in order}
    for edge in dag.get("edges", []):
        source, target = str(edge.get("from")), str(edge.get("to"))
        if target in parents and source in parents:
            parents[target].add(source)

    targets = sorted(order, key=lambda node: scores.get(str(node.get("id")), 0), reverse=True)
    selected: set[str] = set()

    def include_prerequisites(node_id: str) -> None:
        for parent in parents.get(node_id, set()):
            include_prerequisites(parent)
        selected.add(node_id)

    for node in targets:
        if scores.get(str(node.get("id")), 0) <= 0 and selected:
            break
        include_prerequisites(str(node.get("id")))
    prioritized = [node for node in order if str(node.get("id")) in selected]
    prioritized.extend(node for node in order if str(node.get("id")) not in selected)
    return prioritized


def dag_to_path_steps(
    goal: str,
    profile: dict[str, str],
    course: str | None = None,
    days: int = 7,
) -> list[dict] | None:
    dag = load_dag(course)
    if not dag:
        return None
    order = topo_order(dag)
    picked = _match_weak_nodes(order, dag, profile, goal)[:days]
    if len(picked) < days:
        for node in order:
            if node not in picked:
                picked.append(node)
            if len(picked) >= days:
                break
    steps: list[dict] = []
    for i, node in enumerate(picked[:days], start=1):
        rtype = RESOURCE_CYCLE[(i - 1) % len(RESOURCE_CYCLE)]
        steps.append(
            {
                "step": i,
                "day": f"第{i}天",
                "topic": node.get("title", f"知识点{i}"),
                "resource_type": rtype,
                "what_to_do": ACTIONS[(i - 1) % len(ACTIONS)],
                "estimated_time": "45min",
                "dag_node": node.get("id"),
                "difficulty": node.get("difficulty", "medium"),
            }
        )
    return steps
