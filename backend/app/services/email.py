"""Outbound email via SMTP (Phase 2).

If SMTP_HOST is not configured, sending is disabled: the attempt is logged
as a warning and ``False`` is returned. Auth flows never fail (and never
pretend to succeed) because mail is unavailable — callers log and continue
with a generic response, per anti-enumeration practice.
"""

import logging
import smtplib
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger("scgs.email")


def send_email(to: str, subject: str, body: str) -> bool:
    if not settings.SMTP_HOST.strip():
        logger.warning("SMTP_HOST not configured; email to %s (%s) not sent", to, subject)
        return False
    message = EmailMessage()
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as smtp:
            if settings.SMTP_TLS:
                smtp.starttls()
            if settings.SMTP_USERNAME:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            smtp.send_message(message)
    except Exception:
        logger.exception("Failed to send email to %s (%s)", to, subject)
        return False
    logger.info("Email sent to %s (%s)", to, subject)
    return True
