from django.contrib.auth import get_user_model
from rest_framework import serializers

from .content import MAX_CONTENT_CHARS, plain_preview
from .models import Document, DocumentShare, Role

User = get_user_model()


def user_payload(user) -> dict:
    return {"id": user.id, "name": user.get_full_name() or user.username, "email": user.email}


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(max_length=128)


class DocumentSummarySerializer(serializers.ModelSerializer):
    owner = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    preview = serializers.SerializerMethodField()
    share_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Document
        fields = ["id", "title", "owner", "role", "preview", "share_count", "updated_at"]

    def get_preview(self, doc):
        return plain_preview(doc.content)

    def get_owner(self, doc):
        return user_payload(doc.owner)

    def get_role(self, doc):
        return self.context["roles"].get(doc.id, "owner")


class DocumentCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200, required=False, allow_blank=True)


class DocumentUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200, required=False, error_messages={"blank": "Title can't be empty."})
    content = serializers.CharField(max_length=MAX_CONTENT_CHARS, required=False, allow_blank=True, trim_whitespace=False)
    # Required with content: the version the client edited, for conflict detection.
    version = serializers.IntegerField(min_value=1, required=False)

    def validate_title(self, value):
        if not value.strip():
            raise serializers.ValidationError("Title can't be empty.")
        return value.strip()

    def validate(self, attrs):
        if "title" not in attrs and "content" not in attrs:
            raise serializers.ValidationError("Nothing to update.")
        if "content" in attrs and "version" not in attrs:
            raise serializers.ValidationError("version is required when saving content.")
        return attrs


class ShareSerializer(serializers.ModelSerializer):
    user = serializers.SerializerMethodField()

    class Meta:
        model = DocumentShare
        fields = ["user", "role", "created_at"]

    def get_user(self, share):
        return user_payload(share.user)


class ShareCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=Role.choices, default=Role.EDITOR)

    def validate_email(self, value):
        try:
            return User.objects.get(email__iexact=value)
        except User.DoesNotExist:
            raise serializers.ValidationError("No user with that email. Try one of the demo accounts.")


class PresenceSerializer(serializers.Serializer):
    editing = serializers.BooleanField(default=False)
    leaving = serializers.BooleanField(default=False)
