import os
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import DateTime, Integer, Text, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker


def _database_url() -> str:
    value = os.getenv("DATABASE_URL")
    if value:
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value
    data_dir = Path(os.getenv("WPT_DATA_DIR", "data"))
    data_dir.mkdir(parents=True, exist_ok=True)
    return f"sqlite:///{(data_dir / 'wpt_lab.sqlite3').as_posix()}"


class Base(DeclarativeBase):
    pass


class Experiment(Base):
    __tablename__ = "experiments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True
    )
    model_id: Mapped[str] = mapped_column(Text, nullable=False)
    config_json: Mapped[str] = mapped_column(Text, nullable=False)
    result_json: Mapped[str] = mapped_column(Text, nullable=False)


_url = _database_url()
_engine = create_engine(
    _url,
    connect_args={"check_same_thread": False} if _url.startswith("sqlite") else {},
    pool_pre_ping=True,
)
_session_factory = sessionmaker(bind=_engine, expire_on_commit=False)


def initialize_database() -> None:
    Base.metadata.create_all(_engine)


def create_experiment(
    name: str, model_id: str, config_json: str, result_json: str
) -> Experiment:
    with Session(_engine) as session:
        experiment = Experiment(
            name=name,
            model_id=model_id,
            config_json=config_json,
            result_json=result_json,
        )
        session.add(experiment)
        session.commit()
        session.refresh(experiment)
        return experiment


def get_experiment(experiment_id: int) -> Experiment | None:
    with Session(_engine) as session:
        return session.get(Experiment, experiment_id)


def list_experiments(limit: int = 100) -> list[Experiment]:
    with Session(_engine) as session:
        statement = select(Experiment).order_by(Experiment.created_at.desc()).limit(limit)
        return list(session.scalars(statement))
