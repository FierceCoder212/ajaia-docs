"""Vercel entry point: Django as a serverless function.

On a cold start it applies migrations and seeds the demo accounts, so a fresh
Postgres database is ready without any manual step.
"""

import logging
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django  # noqa: E402

django.setup()

from django.core.management import call_command  # noqa: E402
from django.core.wsgi import get_wsgi_application  # noqa: E402

from docs.seed import seed_demo_data  # noqa: E402

try:
    call_command("migrate", interactive=False, verbosity=0)
    seed_demo_data()
except Exception:  # keep serving; the error surfaces on the first DB request
    logging.getLogger(__name__).exception("Startup migrate/seed failed")

app = get_wsgi_application()
