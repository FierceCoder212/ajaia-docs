"""Uniform error responses: every API error is {"detail": "...", ...}."""

import logging

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler

logger = logging.getLogger(__name__)


def _first_message(data) -> str:
    """First human-readable message; field messages are written to stand on their own."""
    if isinstance(data, dict) and data:
        return _first_message(next(iter(data.values())))
    if isinstance(data, list) and data:
        return _first_message(data[0])
    return str(data)


def exception_handler(exc, context):
    response = drf_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API error", exc_info=exc)
        return Response({"detail": "Something went wrong on our side."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    if isinstance(response.data, (dict, list)) and "detail" not in response.data:
        response.data = {"detail": _first_message(response.data), "errors": response.data}
    return response
