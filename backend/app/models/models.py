from sqlalchemy import Column, DateTime, Float, Integer, JSON, String, Text
from sqlalchemy.sql import func

from app.core.database import Base


class Student(Base):
    __tablename__ = "students"

    id = Column(String(36), primary_key=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(200), nullable=False)
    display_name = Column(String(100), default="")
    created_at = Column(DateTime, server_default=func.now())


class Session(Base):
    __tablename__ = "sessions"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    title = Column(String(200), default="我的学习")
    course = Column(String(100), default="数据结构", index=True)
    created_at = Column(DateTime, server_default=func.now())


class Profile(Base):
    __tablename__ = "profiles"

    id = Column(String(36), primary_key=True)
    session_id = Column(String(36), nullable=False, unique=True, index=True)
    student_id = Column(String(36), nullable=False, index=True)
    knowledge_base = Column(Text, default="")
    cognitive_style = Column(String(100), default="")
    error_patterns = Column(Text, default="")
    learning_goal = Column(String(200), default="")
    learning_progress = Column(String(200), default="")
    interest_direction = Column(String(200), default="")
    completeness = Column(Float, default=0.0)
    full_profile = Column(JSON, default=dict)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String(36), primary_key=True)
    session_id = Column(String(36), nullable=False, index=True)
    student_id = Column(String(36), nullable=False, index=True)
    role = Column(String(20), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class ChatAttachment(Base):
    __tablename__ = "chat_attachments"

    id = Column(String(36), primary_key=True)
    session_id = Column(String(36), nullable=False, index=True)
    student_id = Column(String(36), nullable=False, index=True)
    message_id = Column(String(36), nullable=True, index=True)
    file_name = Column(String(255), nullable=False)
    mime_type = Column(String(100), default="")
    file_size = Column(Integer, default=0)
    kind = Column(String(30), default="other")
    storage_path = Column(String(500), nullable=False)
    status = Column(String(30), default="uploaded")
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime, server_default=func.now())


class Resource(Base):
    __tablename__ = "resources"

    id = Column(String(36), primary_key=True)
    session_id = Column(String(36), nullable=False, index=True)
    student_id = Column(String(36), nullable=False, index=True)
    type = Column(String(50), nullable=False)
    topic = Column(String(200), default="")
    content = Column(Text, default="")
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime, server_default=func.now())


class LearningPath(Base):
    __tablename__ = "learning_paths"

    id = Column(String(36), primary_key=True)
    session_id = Column(String(36), nullable=False, index=True)
    student_id = Column(String(36), nullable=False, index=True)
    path_data = Column(JSON, default=dict)
    progress = Column(Integer, default=0)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class Evaluation(Base):
    __tablename__ = "evaluations"

    id = Column(String(36), primary_key=True)
    session_id = Column(String(36), nullable=False, index=True)
    student_id = Column(String(36), nullable=False, index=True)
    report_data = Column(JSON, default=dict)
    created_at = Column(DateTime, server_default=func.now())


class TutorMessage(Base):
    __tablename__ = "tutor_messages"

    id = Column(String(36), primary_key=True)
    session_id = Column(String(36), nullable=False, index=True)
    student_id = Column(String(36), nullable=False, index=True)
    question = Column(Text, nullable=False)
    answer = Column(Text, default="")
    created_at = Column(DateTime, server_default=func.now())


class QuizRecord(Base):
    __tablename__ = "quiz_records"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    session_id = Column(String(36), nullable=True, index=True)
    topic = Column(String(200), default="")
    quiz_type = Column(String(50), default="")
    difficulty = Column(String(50), default="")
    question = Column(Text, default="")
    student_answer = Column(Text, default="")
    correct_answer = Column(Text, default="")
    is_correct = Column(Integer, default=0)
    created_at = Column(DateTime, server_default=func.now())


class StudentCourse(Base):
    __tablename__ = "student_courses"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    course_name = Column(String(100), nullable=False, index=True)
    created_at = Column(DateTime, server_default=func.now())


class CourseProgress(Base):
    __tablename__ = "course_progress"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    session_id = Column(String(36), nullable=True, index=True)
    course = Column(String(100), default="数据结构")
    current_chapter = Column(Integer, default=1)
    current_topic = Column(String(200), default="")
    completed_chapters = Column(JSON, default=list)
    quiz_scores = Column(JSON, default=dict)
    mastery = Column(JSON, default=dict)
    weak_points = Column(JSON, default=list)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class DeviceSyncState(Base):
    """账号级续学状态，用于手机、平板和 Web 之间恢复学习现场。"""

    __tablename__ = "device_sync_states"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, unique=True, index=True)
    state_data = Column(JSON, default=dict)
    revision = Column(Integer, default=1, nullable=False)
    source_device = Column(String(100), default="")
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class ReviewSchedule(Base):
    """按知识点维护的 SM-2 间隔复习状态。"""

    __tablename__ = "review_schedules"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    session_id = Column(String(36), nullable=True, index=True)
    topic = Column(String(200), nullable=False, index=True)
    repetitions = Column(Integer, default=0, nullable=False)
    interval_days = Column(Integer, default=0, nullable=False)
    ease_factor = Column(Float, default=2.5, nullable=False)
    last_quality = Column(Integer, default=0, nullable=False)
    next_review_at = Column(DateTime, nullable=False, index=True)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
