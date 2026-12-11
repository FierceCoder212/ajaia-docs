"""Access rules in one place.

owner  — everything: edit, rename, share, delete
editor — edit content and rename
viewer — read only
None   — the document is reported as 404 so its existence is not leaked
"""

from django.db.models import Q, QuerySet
from django.http import Http404

from .models import Document, DocumentShare

OWNER = "owner"
EDITOR = "editor"
VIEWER = "viewer"

CAN_EDIT = {OWNER, EDITOR}


def role_for(user, document: Document) -> str | None:
    if document.owner_id == user.id:
        return OWNER
    share = DocumentShare.objects.filter(document=document, user=user).only("role").first()
    return share.role if share else None


def visible_documents(user) -> QuerySet[Document]:
    return Document.objects.filter(Q(owner=user) | Q(shares__user=user)).distinct()


def get_document(user, doc_id) -> tuple[Document, str]:
    """Fetch a document the user may see, with their role, or raise 404."""
    try:
        document = Document.objects.select_related("owner", "updated_by").get(pk=doc_id)
    except (Document.DoesNotExist, ValueError):
        raise Http404
    role = role_for(user, document)
    if role is None:
        raise Http404
    return document, role
