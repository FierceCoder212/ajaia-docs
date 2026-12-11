import io
import zipfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from docs.models import Document, DocumentShare
from docs.seed import DEMO_PASSWORD, seed_demo_data


class ApiTestCase(TestCase):
    def setUp(self):
        seed_demo_data()
        self.doc = Document.objects.get(title="Welcome to Ajaia Docs")

    def client_for(self, name: str) -> APIClient:
        client = APIClient()
        res = client.post("/api/auth/login", {"email": f"{name}@ajaia.demo", "password": DEMO_PASSWORD}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        client.credentials(HTTP_AUTHORIZATION=f"Token {res.json()['token']}")
        return client

    def url(self, suffix: str = "") -> str:
        return f"/api/documents/{self.doc.id}{suffix}"


class AuthTests(ApiTestCase):
    def test_wrong_password_is_rejected(self):
        res = APIClient().post("/api/auth/login", {"email": "alice@ajaia.demo", "password": "nope"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["detail"], "Incorrect email or password.")

    def test_documents_require_login(self):
        self.assertEqual(APIClient().get("/api/documents").status_code, 401)


class AccessTests(ApiTestCase):
    def test_dashboard_separates_owned_and_shared(self):
        alice = self.client_for("alice").get("/api/documents").json()
        bob = self.client_for("bob").get("/api/documents").json()
        self.assertEqual([d["title"] for d in alice["owned"]], ["Welcome to Ajaia Docs"])
        self.assertEqual(alice["shared"], [])
        self.assertEqual(bob["owned"], [])
        self.assertEqual(bob["shared"][0]["role"], "editor")
        self.assertEqual(bob["shared"][0]["owner"]["name"], "Alice Owner")

    def test_role_matrix(self):
        """owner: edit/share/delete · editor: edit only · viewer: read only · stranger: 404."""
        alice, bob, carol = self.client_for("alice"), self.client_for("bob"), self.client_for("carol")
        save = {"content": "<p>hi</p>", "version": 1}

        self.assertEqual(bob.patch(self.url(), save, format="json").status_code, 200)
        self.assertEqual(carol.get(self.url()).status_code, 200)
        self.assertEqual(carol.patch(self.url(), {"title": "x"}, format="json").status_code, 403)
        self.assertEqual(bob.post(self.url("/shares"), {"email": "carol@ajaia.demo"}, format="json").status_code, 403)
        self.assertEqual(bob.delete(self.url()).status_code, 403)
        self.assertNotIn("shares", bob.get(self.url()).json())  # only the owner sees the share list

        DocumentShare.objects.filter(user__username="carol@ajaia.demo").delete()
        self.assertEqual(carol.get(self.url()).status_code, 404)  # revoked → as if it doesn't exist

        self.assertEqual(alice.delete(self.url()).status_code, 204)

    def test_owner_shares_and_changes_role(self):
        alice = self.client_for("alice")
        res = alice.post(self.url("/shares"), {"email": "CAROL@ajaia.demo", "role": "editor"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(DocumentShare.objects.get(document=self.doc, user__username="carol@ajaia.demo").role, "editor")

    def test_share_validation(self):
        alice = self.client_for("alice")
        unknown = alice.post(self.url("/shares"), {"email": "nobody@example.com"}, format="json")
        self.assertEqual(unknown.status_code, 400)
        self.assertIn("No user with that email", unknown.json()["detail"])
        self_share = alice.post(self.url("/shares"), {"email": "alice@ajaia.demo"}, format="json")
        self.assertEqual(self_share.status_code, 400)


class EditingTests(ApiTestCase):
    def test_create_rename_save_reopen(self):
        alice = self.client_for("alice")
        doc = alice.post("/api/documents", {"title": "Plan"}, format="json").json()
        url = f"/api/documents/{doc['id']}"
        alice.patch(url, {"title": "Q3 plan"}, format="json")
        saved = alice.patch(url, {"content": "<h2>Goals</h2><ul><li><strong>Ship</strong></li></ul>", "version": 1}, format="json")
        self.assertEqual(saved.json()["version"], 2)

        reopened = alice.get(url).json()
        self.assertEqual(reopened["title"], "Q3 plan")
        self.assertEqual(reopened["content"], "<h2>Goals</h2><ul><li><strong>Ship</strong></li></ul>")

    def test_concurrent_save_is_rejected_not_lost(self):
        alice, bob = self.client_for("alice"), self.client_for("bob")
        self.assertEqual(alice.patch(self.url(), {"content": "<p>Alice</p>", "version": 1}, format="json").status_code, 200)
        stale = bob.patch(self.url(), {"content": "<p>Bob</p>", "version": 1}, format="json")
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()["updated_by"]["name"], "Alice Owner")
        self.doc.refresh_from_db()
        self.assertEqual(self.doc.content, "<p>Alice</p>")

    def test_scripts_are_stripped_from_content(self):
        alice = self.client_for("alice")
        res = alice.patch(
            self.url(),
            {"content": '<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:x">l</a></p>', "version": 1},
            format="json",
        )
        content = res.json()["content"]
        self.assertNotIn("script", content)
        self.assertNotIn("onclick", content)
        self.assertNotIn("javascript", content)

    def test_empty_title_is_rejected(self):
        res = self.client_for("alice").patch(self.url(), {"title": "   "}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("Title can't be empty", res.json()["detail"])


def make_docx(paragraphs: list[str]) -> bytes:
    """Smallest valid .docx with the given paragraphs (first one as Heading 1)."""
    body = "".join(
        f'<w:p>{"<w:pPr><w:pStyle w:val=\"Heading1\"/></w:pPr>" if i == 0 else ""}<w:r><w:t>{t}</w:t></w:r></w:p>'
        for i, t in enumerate(paragraphs)
    )
    files = {
        "[Content_Types].xml": '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        "_rels/.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
        "word/document.xml": '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{body}</w:body></w:document>",
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, xml in files.items():
            z.writestr(name, xml)
    return buf.getvalue()


class ImportTests(ApiTestCase):
    def upload(self, name: str, data: bytes):
        return self.client_for("alice").post(
            "/api/documents/import", {"file": SimpleUploadedFile(name, data)}, format="multipart"
        )

    def test_markdown_becomes_formatted_document(self):
        res = self.upload("Meeting notes.md", b"# Agenda\n\n- **Budget**\n- Hiring\n")
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body["title"], "Meeting notes")
        self.assertIn("<h1>Agenda</h1>", body["content"])
        self.assertIn("<li><strong>Budget</strong></li>", body["content"])

    def test_text_paragraphs_are_escaped(self):
        content = self.upload("notes.txt", b"Line <b>one</b>\nline two\n\nSecond para").json()["content"]
        self.assertEqual(content, "<p>Line &lt;b&gt;one&lt;/b&gt;<br>line two</p><p>Second para</p>")

    def test_docx_is_converted(self):
        res = self.upload("Spec.docx", make_docx(["Overview", "Body text"]))
        self.assertEqual(res.status_code, 201, res.content)
        self.assertIn("<h1>Overview</h1>", res.json()["content"])

    def test_rejects_unsupported_and_broken_files(self):
        self.assertIn("Unsupported file type", self.upload("photo.png", b"\x89PNG").json()["detail"])
        self.assertIn("valid Word document", self.upload("bad.docx", b"not a zip").json()["detail"])
        self.assertIn("empty", self.upload("empty.txt", b"   ").json()["detail"])


class PresenceAndPreviewTests(ApiTestCase):
    def test_presence_lists_other_active_users_and_latest_version(self):
        alice, bob = self.client_for("alice"), self.client_for("bob")
        bob.post(self.url("/presence"), {"editing": True}, format="json")
        res = alice.post(self.url("/presence"), {}, format="json").json()
        self.assertEqual([(o["name"], o["editing"]) for o in res["others"]], [("Bob Editor", True)])
        self.assertEqual(res["version"], 1)

        bob.post(self.url("/presence"), {"leaving": True}, format="json")
        self.assertEqual(alice.post(self.url("/presence"), {}, format="json").json()["others"], [])

    def test_presence_requires_access(self):
        DocumentShare.objects.filter(user__username="carol@ajaia.demo").delete()
        self.assertEqual(self.client_for("carol").post(self.url("/presence"), {}, format="json").status_code, 404)

    def test_dashboard_has_preview_and_share_count(self):
        owned = self.client_for("alice").get("/api/documents").json()["owned"][0]
        self.assertTrue(owned["preview"].startswith("Welcome to Ajaia Docs This document is owned by Alice"))
        self.assertEqual(owned["share_count"], 2)
