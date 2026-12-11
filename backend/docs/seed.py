"""Demo accounts and a starter document so reviewers can test sharing immediately."""

from django.contrib.auth import get_user_model
from django.db import transaction

from .models import Document, DocumentShare, Role

DEMO_PASSWORD = "demo1234"
DEMO_USERS = [
    ("alice@ajaia.demo", "Alice", "Owner"),
    ("bob@ajaia.demo", "Bob", "Editor"),
    ("carol@ajaia.demo", "Carol", "Viewer"),
]

WELCOME_HTML = """
<h1>Welcome to Ajaia Docs</h1>
<p>This document is owned by <strong>Alice</strong> and shared with <strong>Bob</strong> (can edit)
and <strong>Carol</strong> (can view). Sign in as each of them to see the difference.</p>
<h2>Try this</h2>
<ul>
  <li>Format text with <strong>bold</strong>, <em>italic</em>, <u>underline</u>, headings and lists.</li>
  <li>Import a <code>.txt</code>, <code>.md</code> or <code>.docx</code> file from the dashboard.</li>
  <li>Open the same document as two users at once and edit both: the second save is caught, not lost.</li>
</ul>
"""


@transaction.atomic
def seed_demo_data() -> bool:
    """Create demo users/document if missing. Returns True if anything was created."""
    User = get_user_model()
    if User.objects.filter(username="alice@ajaia.demo").exists():
        return False
    users = {}
    for email, first, last in DEMO_USERS:
        user = User.objects.create_user(username=email, email=email, password=DEMO_PASSWORD, first_name=first, last_name=last)
        users[first] = user
    doc = Document.objects.create(
        owner=users["Alice"], title="Welcome to Ajaia Docs", content=WELCOME_HTML.strip(), updated_by=users["Alice"]
    )
    DocumentShare.objects.create(document=doc, user=users["Bob"], role=Role.EDITOR)
    DocumentShare.objects.create(document=doc, user=users["Carol"], role=Role.VIEWER)
    return True
