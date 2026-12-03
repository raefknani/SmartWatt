from datetime import datetime

from sqlalchemy import Boolean, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Room(Base):
    __tablename__ = "rooms"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    devices: Mapped[list["Device"]] = relationship(back_populates="room")


class Device(Base):
    __tablename__ = "devices"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    category: Mapped[str] = mapped_column(String, nullable=False)
    room_id: Mapped[int | None] = mapped_column(ForeignKey("rooms.id"), nullable=True)
    plug_id: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    nominal_power_w: Mapped[float] = mapped_column(Float, nullable=False)
    profile: Mapped[str] = mapped_column(String, nullable=False)
    is_on: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    shiftable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    max_power_w: Mapped[float | None] = mapped_column(Float, nullable=True)

    room: Mapped[Room | None] = relationship(back_populates="devices")
    measurements: Mapped[list["DeviceMeasurement"]] = relationship(
        back_populates="device",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class DeviceMeasurement(Base):
    __tablename__ = "device_measurements"

    id: Mapped[int] = mapped_column(primary_key=True)
    device_id: Mapped[int] = mapped_column(
        ForeignKey("devices.id", ondelete="CASCADE"),
        nullable=False,
    )
    ts: Mapped[datetime] = mapped_column(nullable=False)
    power_w: Mapped[float] = mapped_column(Float, nullable=False)
    energy_wh: Mapped[float] = mapped_column(Float, nullable=False)

    device: Mapped[Device] = relationship(back_populates="measurements")


Index("ix_device_measurements_device_ts", DeviceMeasurement.device_id, DeviceMeasurement.ts)
Index("ix_device_measurements_ts", DeviceMeasurement.ts)


class EnergySnapshot(Base):
    __tablename__ = "energy_snapshots"

    id: Mapped[int] = mapped_column(primary_key=True)
    ts: Mapped[datetime] = mapped_column(nullable=False, unique=True, index=True)
    pv_w: Mapped[float] = mapped_column(Float, nullable=False)
    load_w: Mapped[float] = mapped_column(Float, nullable=False)
    battery_w: Mapped[float] = mapped_column(Float, nullable=False)
    grid_import_w: Mapped[float] = mapped_column(Float, nullable=False)
    grid_export_w: Mapped[float] = mapped_column(Float, nullable=False)
    soc_pct: Mapped[float] = mapped_column(Float, nullable=False)
    cloud_cover: Mapped[float] = mapped_column(Float, nullable=False)
    weather: Mapped[str] = mapped_column(String, nullable=False)


class Setting(Base):
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[str] = mapped_column(String, nullable=False)


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    ts: Mapped[datetime] = mapped_column(nullable=False)
    type: Mapped[str] = mapped_column(String, nullable=False)
    severity: Mapped[str] = mapped_column(String, nullable=False)
    message: Mapped[str] = mapped_column(String, nullable=False)
    device_id: Mapped[int | None] = mapped_column(
        ForeignKey("devices.id", ondelete="SET NULL"),
        nullable=True,
    )
    value_w: Mapped[float] = mapped_column(Float, nullable=False)
    threshold_w: Mapped[float] = mapped_column(Float, nullable=False)
    culprits: Mapped[str] = mapped_column(Text, nullable=False, default="")
    acknowledged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
