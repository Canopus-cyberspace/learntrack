"""
LearnTrack 统一配置中心

所有 API Key、模型路由、功能开关均在此读取 .env。
后续只需编辑 backend/.env 一处，无需改代码。
"""

from __future__ import annotations
from enum import Enum

from pydantic_settings import BaseSettings, SettingsConfigDict


class LLMProvider(str, Enum):
    QWEN = "qwen"            # 阿里千问（默认）
    SPARK = "spark"          # 讯飞星火（软件杯备选）
    DEEPSEEK = "deepseek"    # DeepSeek 备用


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # ── 应用 ──
    APP_NAME: str = "LearnTrack"
    APP_ENV: str = "development"  # development | production

    # ── 大模型路由（改这一个决定用哪家）──
    LLM_PROVIDER: str = "qwen"  # qwen | spark | deepseek
    LLM_FALLBACK_PROVIDER: str = "deepseek"  # 主模型失败时切换到另一真实模型

    # ── 讯飞星火 ──
    IFLYTEK_APP_ID: str = ""
    IFLYTEK_API_KEY: str = ""
    IFLYTEK_API_SECRET: str = ""
    SPARK_API_KEY: str = ""
    SPARK_BASE_URL: str = "https://spark-api-open.xf-yun.com/v1/chat/completions"
    SPARK_MODEL: str = "generalv3.5"
    SPARK_USER_ID: str = "LearnTrack-user"
    SPARK_MAX_TOKENS: int = 4096
    SPARK_TEMPERATURE: float = 0.7
    SPARK_TRUST_ENV_PROXY: bool = False

    # ── DeepSeek 备用 ──
    DEEPSEEK_API_KEY: str = ""
    DEEPSEEK_BASE_URL: str = "https://api.deepseek.com/v1"
    DEEPSEEK_MODEL: str = "deepseek-chat"

    # ── Embedding / RAG ──
    USE_LOCAL_EMBEDDING: bool = True
    IFLYTEK_EMBEDDING_HOST: str = "emb-cn-huabei-1.xf-yun.com"
    IFLYTEK_EMBEDDING_MODEL: str = "paraformer-zh"
    IFLYTEK_EMBEDDING_API_KEY: str = ""
    IFLYTEK_EMBEDDING_API_SECRET: str = ""

    # ── 知识库 / 文档解析 ──
    ENABLE_COURSE_AUTO_CLASSIFY: bool = True
    ENABLE_PDF_OCR: bool = False
    OCR_PROVIDER: str = "none"  # none | baidu | iflytek
    BAIDU_OCR_API_KEY: str = ""
    BAIDU_OCR_SECRET_KEY: str = ""

    # ── 阶段二 C4-AI 多模态（暂留空）──
    ARK_API_KEY: str = ""
    ARK_BASE_URL: str = "https://ark.cn-beijing.volces.com/api/v3"
    DOUBAO_VIDEO_MODEL: str = ""
    DOUBAO_IMAGE_MODEL: str = ""
    DOUBAO_TTS_MODEL: str = ""
    MINIMAX_API_KEY: str = ""
    MINIMAX_BASE_URL: str = "https://api.minimax.io"
    MINIMAX_VIDEO_MODEL: str = "MiniMax-Hailuo-2.3"
    MINIMAX_VIDEO_DURATION: int = 6
    MINIMAX_VIDEO_RESOLUTION: str = "768P"
    MINIMAX_VIDEO_PROMPT_OPTIMIZER: bool = True
    MINIMAX_VIDEO_FAST_PRETREATMENT: bool = False
    VIDEO_OUTPUT_DIR: str = "./data/videos"
    VIDEO_TTS_VOICE: str = "zh-CN-XiaoxiaoNeural"
    # 视频生成：auto（优先 MiniMax）| minimax | wan | seedance
    VIDEO_PROVIDER: str = "auto"
    WAN_VIDEO_MODEL: str = "wan2.6-t2v"
    WAN_VIDEO_SIZE: str = "1280*720"
    WAN_VIDEO_DURATION: int = 10
    WAN_VIDEO_SHOT_TYPE: str = "multi"
    WAN_API_BASE: str = ""  # 留空则从 QWEN_BASE_URL 推断百炼/MaaS 域名

    # ── 千问 / Qwen 多模态 ──
    QWEN_API_KEY: str = ""
    QWEN_BASE_URL: str = "https://dashscope.aliyuncs.com/compatible-mode/v1"
    QWEN_TEXT_MODEL: str = "qwen-plus"
    QWEN_VL_MODEL: str = "qwen-vl-plus"

    # ── 存储 ──
    DATABASE_URL: str = "sqlite+aiosqlite:///./data/LearnTrack.db"
    CHROMA_PERSIST_DIR: str = "./data/chroma"
    KNOWLEDGE_DIR: str = "./knowledge_base"
    ATTACHMENT_DIR: str = "./data/attachments"
    MAX_CHAT_ATTACHMENT_MB: int = 25
    DEFAULT_COURSE: str = "数据结构"

    # ── 服务 ──
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    DEBUG: bool = True
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:5174,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:5174"

    # ── JWT ──
    JWT_SECRET_KEY: str = "LearnTrack-dev-secret-change-me"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 10080

    # ── 功能开关（API 未配齐时可关闭对应模块）──
    ENABLE_RESOURCE_GENERATION: bool = True
    ENABLE_PATH_PLANNING: bool = True
    ENABLE_TUTOR: bool = True
    ENABLE_TUTOR_VIDEO: bool = True
    ENABLE_EVALUATION: bool = True
    ENABLE_KNOWLEDGE_RAG: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def llm_provider(self) -> LLMProvider:
        try:
            return LLMProvider(self.LLM_PROVIDER.lower())
        except ValueError:
            return LLMProvider.QWEN

    @property
    def llm_fallback(self) -> LLMProvider:
        try:
            return LLMProvider(self.LLM_FALLBACK_PROVIDER.lower())
        except ValueError:
            return LLMProvider.DEEPSEEK

    @property
    def spark_configured(self) -> bool:
        return bool(
            self.SPARK_API_KEY.strip()
            or (
                self.IFLYTEK_APP_ID.strip()
                and self.IFLYTEK_API_KEY.strip()
                and self.IFLYTEK_API_SECRET.strip()
            )
        )

    @property
    def deepseek_configured(self) -> bool:
        return bool(self.DEEPSEEK_API_KEY.strip())

    @property
    def ark_configured(self) -> bool:
        return bool(self.ARK_API_KEY.strip())

    @property
    def qwen_configured(self) -> bool:
        return bool(self.QWEN_API_KEY.strip())

    @property
    def wan_configured(self) -> bool:
        return self.qwen_configured and bool(self.WAN_VIDEO_MODEL.strip())

    @property
    def seedance_configured(self) -> bool:
        return self.ark_configured and bool(self.DOUBAO_VIDEO_MODEL.strip())

    @property
    def minimax_configured(self) -> bool:
        return bool(self.MINIMAX_API_KEY.strip() and self.MINIMAX_VIDEO_MODEL.strip())

    def resolve_video_provider(self) -> str:
        preferred = (self.VIDEO_PROVIDER or "auto").strip().lower()
        if preferred == "minimax":
            return "minimax" if self.minimax_configured else "unavailable"
        if preferred == "seedance":
            return "seedance" if self.seedance_configured else "unavailable"
        if preferred == "wan":
            return "wan" if self.wan_configured else "unavailable"
        if self.minimax_configured:
            return "minimax"
        if self.seedance_configured:
            return "seedance"
        if self.wan_configured:
            return "wan"
        return "unavailable"

    def wan_api_base(self) -> str:
        """万相 HTTP API 根路径（与 QWEN_API_KEY 同域）。"""
        if self.WAN_API_BASE.strip():
            return self.WAN_API_BASE.strip().rstrip("/")
        qwen = self.QWEN_BASE_URL.strip()
        if "maas.aliyuncs.com" in qwen:
            from urllib.parse import urlparse

            host = urlparse(qwen).netloc
            return f"https://{host}/api/v1"
        return "https://dashscope.aliyuncs.com/api/v1"

    @property
    def course_catalog_ids(self) -> list[str]:
        import json
        from pathlib import Path

        p = Path(__file__).resolve().parents[2] / "config" / "courses.json"
        if p.exists():
            return [c["id"] for c in json.loads(p.read_text(encoding="utf-8")).get("courses", [])]
        return [self.DEFAULT_COURSE]

    @property
    def embedding_configured(self) -> bool:
        if self.USE_LOCAL_EMBEDDING:
            return True
        return bool(self.IFLYTEK_EMBEDDING_API_KEY.strip())

    @property
    def ocr_configured(self) -> bool:
        if not self.ENABLE_PDF_OCR:
            return False
        if self.OCR_PROVIDER == "baidu":
            return bool(self.BAIDU_OCR_API_KEY.strip() and self.BAIDU_OCR_SECRET_KEY.strip())
        if self.OCR_PROVIDER == "iflytek":
            return self.spark_configured
        return False

    def configured_llm_providers(self) -> list[LLMProvider]:
        """按主选、备选、其余可用模型生成真实故障切换顺序。"""
        configured = {
            LLMProvider.QWEN: self.qwen_configured,
            LLMProvider.SPARK: self.spark_configured,
            LLMProvider.DEEPSEEK: self.deepseek_configured,
        }
        ordered = [self.llm_provider, self.llm_fallback, *LLMProvider]
        result: list[LLMProvider] = []
        for provider in ordered:
            if configured.get(provider) and provider not in result:
                result.append(provider)
        return result

    def resolve_active_provider(self) -> LLMProvider | None:
        providers = self.configured_llm_providers()
        return providers[0] if providers else None

    def config_report(self) -> dict:
        """返回配置状态（不含密钥明文），供 /api/config/status 使用。"""
        active = self.resolve_active_provider()
        return {
            "app_env": self.APP_ENV,
            "llm": {
                "preferred": self.LLM_PROVIDER,
                "fallback": self.LLM_FALLBACK_PROVIDER,
                "active": active.value if active else "unavailable",
                "provider_chain": [p.value for p in self.configured_llm_providers()],
                "qwen_configured": self.qwen_configured,
                "qwen_text_model": self.QWEN_TEXT_MODEL,
                "spark_configured": self.spark_configured,
                "deepseek_configured": self.deepseek_configured,
            },
            "embedding": {
                "use_local": self.USE_LOCAL_EMBEDDING,
                "local_model": "chroma/all-MiniLM-L6-v2-onnx" if self.USE_LOCAL_EMBEDDING else None,
                "iflytek_configured": bool(self.IFLYTEK_EMBEDDING_API_KEY.strip()),
                "active": "chroma-minilm-onnx" if self.USE_LOCAL_EMBEDDING else "provider-default",
            },
            "knowledge": {
                "auto_classify": self.ENABLE_COURSE_AUTO_CLASSIFY,
                "pdf_ocr": self.ENABLE_PDF_OCR,
                "ocr_provider": self.OCR_PROVIDER,
                "ocr_configured": self.ocr_configured,
                "course_catalog": self.course_catalog_ids,
            },
            "multimodal": {
                "provider": "qwen",
                "qwen_configured": self.qwen_configured,
                "qwen_text_model": self.QWEN_TEXT_MODEL,
                "qwen_vl_model": self.QWEN_VL_MODEL,
                "video_provider": self.VIDEO_PROVIDER,
                "video_provider_active": self.resolve_video_provider(),
                "minimax_configured": self.minimax_configured,
                "minimax_base_url": self.MINIMAX_BASE_URL,
                "minimax_video_model": self.MINIMAX_VIDEO_MODEL,
                "minimax_video_resolution": self.MINIMAX_VIDEO_RESOLUTION,
                "minimax_video_duration": self.MINIMAX_VIDEO_DURATION,
                "wan_configured": self.wan_configured,
                "wan_video_model": self.WAN_VIDEO_MODEL,
                "wan_api_base": self.wan_api_base(),
                "ark_configured": self.ark_configured,
                "seedance_configured": self.seedance_configured,
                "video_model_set": bool(
                    self.MINIMAX_VIDEO_MODEL.strip()
                    or self.DOUBAO_VIDEO_MODEL.strip()
                    or self.WAN_VIDEO_MODEL.strip()
                ),
            },
            "storage": {
                "database": self.DATABASE_URL.split("///")[-1],
                "chroma_dir": self.CHROMA_PERSIST_DIR,
                "knowledge_dir": self.KNOWLEDGE_DIR,
                "default_course": self.DEFAULT_COURSE,
            },
            "features": {
                "resource_generation": self.ENABLE_RESOURCE_GENERATION,
                "path_planning": self.ENABLE_PATH_PLANNING,
                "tutor": self.ENABLE_TUTOR,
                "tutor_video": self.ENABLE_TUTOR_VIDEO,
                "evaluation": self.ENABLE_EVALUATION,
                "knowledge_rag": self.ENABLE_KNOWLEDGE_RAG,
            },
        }


settings = Settings()
