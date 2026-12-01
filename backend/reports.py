from datetime import datetime, timezone
from io import BytesIO
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


def create_pdf_report(name: str, result: dict[str, Any]) -> BytesIO:
    stream = BytesIO()
    document = SimpleDocTemplate(
        stream,
        pagesize=letter,
        rightMargin=42,
        leftMargin=42,
        topMargin=42,
        bottomMargin=42,
    )
    styles = getSampleStyleSheet()
    metrics = result["metrics"]
    rows = [
        ["Metric", "Calculated result"],
        ["Grid active power", f"{metrics['grid_active_power_w']:.2f} W"],
        ["Power factor", f"{metrics['power_factor']:.4f}"],
        ["Input current THD", f"{metrics['current_thd_percent']:.3f}%"],
        ["Estimated coupling", f"{metrics['estimated_coupling']:.4f}"],
        ["Primary coil current", f"{metrics['primary_coil_current_rms_a']:.3f} A RMS"],
        ["Secondary coil current", f"{metrics['secondary_coil_current_rms_a']:.3f} A RMS"],
        ["Battery charge current", f"{metrics['battery_current_a']:.3f} A"],
        ["Battery SOC at end", f"{metrics['battery_soc'] * 100:.2f}%"],
        ["Modelled coil copper loss", f"{metrics['coil_copper_loss_w']:.2f} W"],
        ["Power balance error", f"{metrics['power_balance_error_w']:.5f} W"],
    ]
    table = Table(rows, colWidths=[230, 250], repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#15354a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#aab7c4")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f2f6f8")]),
                ("PADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story = [
        Paragraph("WPT-PFC Project — Simulation Report", styles["Title"]),
        Spacer(1, 8),
        Paragraph(f"Experiment: {name}", styles["Heading2"]),
        Paragraph(
            "Generated "
            + datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
            styles["Normal"],
        ),
        Spacer(1, 16),
        Paragraph("Model boundary", styles["Heading2"]),
        Paragraph(result["model_boundary"], styles["BodyText"]),
        Spacer(1, 12),
        table,
        Spacer(1, 16),
        Paragraph("Limitations and safety", styles["Heading2"]),
        Paragraph(
            "All results are software simulations. The coil coupling estimate is "
            "uncalibrated. The integrated converter is represented by a "
            "fundamental-frequency equivalent; topology-specific switching, "
            "semiconductor losses, ngspice validation, physical measurements, "
            "mains connection, and safety certification are not provided.",
            styles["BodyText"],
        ),
    ]
    document.build(story)
    stream.seek(0)
    return stream
