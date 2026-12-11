from django.contrib.auth import authenticate, get_user_model
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from . import access
from .content import ContentImportError, file_to_html, sanitize_html
from .models import Document, DocumentShare
from .serializers import (
    DocumentCreateSerializer,
    DocumentSummarySerializer,
    DocumentUpdateSerializer,
    LoginSerializer,
    ShareCreateSerializer,
    ShareSerializer,
    user_payload,
)

User = get_user_model()


# --- Auth -------------------------------------------------------------------


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response({"status": "ok"})


@api_view(["GET"])
@permission_classes([AllowAny])
def demo_users(request):
    """Seeded accounts shown on the login screen so reviewers can switch users quickly."""
    users = User.objects.filter(username__endswith="@ajaia.demo").order_by("id")
    return Response({"users": [user_payload(u) for u in users], "password": "demo1234"})


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    body = LoginSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    user = User.objects.filter(email__iexact=body.validated_data["email"]).first()
    if not user or not authenticate(username=user.username, password=body.validated_data["password"]):
        return Response({"detail": "Incorrect email or password."}, status=status.HTTP_400_BAD_REQUEST)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": user_payload(user)})


@api_view(["GET"])
def me(request):
    return Response({"user": user_payload(request.user)})


# --- Documents --------------------------------------------------------------


def _document_payload(doc: Document, role: str) -> dict:
    payload = {
        "id": str(doc.id),
        "title": doc.title,
        "content": doc.content,
        "version": doc.version,
        "role": role,
        "owner": user_payload(doc.owner),
        "updated_at": doc.updated_at,
        "updated_by": user_payload(doc.updated_by) if doc.updated_by else None,
    }
    if role == access.OWNER:
        shares = doc.shares.select_related("user")
        payload["shares"] = ShareSerializer(shares, many=True).data
    return payload


@api_view(["GET", "POST"])
def documents(request):
    if request.method == "POST":
        body = DocumentCreateSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        doc = Document.objects.create(
            owner=request.user, title=body.validated_data.get("title", "").strip() or "Untitled document",
            updated_by=request.user,
        )
        return Response(_document_payload(doc, access.OWNER), status=status.HTTP_201_CREATED)

    docs = access.visible_documents(request.user).select_related("owner")
    roles = dict(DocumentShare.objects.filter(user=request.user).values_list("document_id", "role"))
    data = DocumentSummarySerializer(docs, many=True, context={"roles": roles}).data
    return Response(
        {
            "owned": [d for d in data if d["role"] == access.OWNER],
            "shared": [d for d in data if d["role"] != access.OWNER],
        }
    )


@api_view(["GET", "PATCH", "DELETE"])
def document_detail(request, doc_id):
    doc, role = access.get_document(request.user, doc_id)

    if request.method == "GET":
        return Response(_document_payload(doc, role))

    if request.method == "DELETE":
        if role != access.OWNER:
            raise PermissionDenied("Only the owner can delete this document.")
        doc.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    if role not in access.CAN_EDIT:
        raise PermissionDenied("You have view-only access to this document.")
    body = DocumentUpdateSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    data = body.validated_data
    now = timezone.now()

    if "content" in data:
        # Optimistic concurrency: only save if nobody else saved since this client loaded.
        fields = {"content": sanitize_html(data["content"]), "version": F("version") + 1}
        if "title" in data:
            fields["title"] = data["title"]
        saved = Document.objects.filter(pk=doc.pk, version=data["version"]).update(
            **fields, updated_at=now, updated_by=request.user
        )
        if not saved:
            doc.refresh_from_db()
            return Response(
                {
                    "detail": "This document was changed by someone else. Reload to see the latest version.",
                    "current_version": doc.version,
                    "updated_by": user_payload(doc.updated_by) if doc.updated_by else None,
                },
                status=status.HTTP_409_CONFLICT,
            )
    else:
        Document.objects.filter(pk=doc.pk).update(title=data["title"], updated_at=now, updated_by=request.user)

    doc.refresh_from_db()
    return Response(_document_payload(doc, role))


@api_view(["POST"])
@parser_classes([MultiPartParser])
def import_document(request):
    upload = request.FILES.get("file")
    if upload is None:
        raise ValidationError({"file": "Choose a file to upload."})
    try:
        title, content = file_to_html(upload.name, upload.read())
    except ContentImportError as exc:
        raise ValidationError({"file": str(exc)})
    doc = Document.objects.create(owner=request.user, title=title, content=content, updated_by=request.user)
    return Response(_document_payload(doc, access.OWNER), status=status.HTTP_201_CREATED)


# --- Sharing ----------------------------------------------------------------


def _owned_document(request, doc_id) -> Document:
    doc, role = access.get_document(request.user, doc_id)
    if role != access.OWNER:
        raise PermissionDenied("Only the owner can manage sharing.")
    return doc


@api_view(["POST"])
def shares(request, doc_id):
    doc = _owned_document(request, doc_id)
    body = ShareCreateSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    target = body.validated_data["email"]
    if target == doc.owner:
        raise ValidationError({"email": "You already own this document."})
    share, _ = DocumentShare.objects.update_or_create(
        document=doc, user=target, defaults={"role": body.validated_data["role"]}
    )
    return Response(ShareSerializer(share).data, status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
def share_detail(request, doc_id, user_id):
    doc = _owned_document(request, doc_id)
    get_object_or_404(DocumentShare, document=doc, user_id=user_id).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)
