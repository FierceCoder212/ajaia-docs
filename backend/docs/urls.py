from django.urls import path

from . import views

urlpatterns = [
    path("health", views.health),
    path("auth/demo-users", views.demo_users),
    path("auth/login", views.login),
    path("auth/me", views.me),
    path("documents", views.documents),
    path("documents/import", views.import_document),
    path("documents/<uuid:doc_id>", views.document_detail),
    path("documents/<uuid:doc_id>/presence", views.presence),
    path("documents/<uuid:doc_id>/shares", views.shares),
    path("documents/<uuid:doc_id>/shares/<int:user_id>", views.share_detail),
]
