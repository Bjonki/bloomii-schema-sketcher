"""Job orchestration transport.

Enqueues background jobs to Azure Service Bus (preferred) or Azure Storage
Queue. When neither is configured, jobs run in-process via the local job runner
(local-first). This keeps ingestion / long-running work off the request path
while still working offline.
"""

from __future__ import annotations

from typing import Any

from ..config import get_settings
from .credentials import get_credential


class JobQueue:
    def __init__(self) -> None:
        self.settings = get_settings()

    @property
    def configured(self) -> bool:
        return self.settings.messaging_configured

    @property
    def transport(self) -> str:
        if self.settings.azure_service_bus_namespace:
            return "service_bus"
        if self.settings.azure_storage_account:
            return "storage_queue"
        return "in_process"

    def enqueue(self, job_id: str, payload: dict[str, Any]) -> bool:
        """Send a job message. Returns True if handed to a real queue."""
        message = {"jobId": job_id, **payload}
        if self.settings.azure_service_bus_namespace:
            return self._send_service_bus(message)
        if self.settings.azure_storage_account:
            return self._send_storage_queue(message)
        return False  # caller runs the job in-process

    def _send_service_bus(self, message: dict[str, Any]) -> bool:
        cred = get_credential()
        if cred is None:
            return False
        try:
            import json

            from azure.servicebus import ServiceBusClient, ServiceBusMessage  # type: ignore

            fqns = f"{self.settings.azure_service_bus_namespace}.servicebus.windows.net"
            with ServiceBusClient(fqns, cred) as client:
                sender = client.get_queue_sender(self.settings.azure_service_bus_queue)
                with sender:
                    sender.send_messages(ServiceBusMessage(json.dumps(message)))
            return True
        except Exception:
            return False

    def _send_storage_queue(self, message: dict[str, Any]) -> bool:
        cred = get_credential()
        if cred is None:
            return False
        try:
            import base64
            import json

            from azure.storage.queue import QueueClient  # type: ignore

            url = (
                f"https://{self.settings.azure_storage_account}"
                f".queue.core.windows.net/{self.settings.azure_storage_queue_name}"
            )
            client = QueueClient.from_queue_url(url, credential=cred)
            body = base64.b64encode(json.dumps(message).encode()).decode()
            client.send_message(body)
            return True
        except Exception:
            return False


_queue: JobQueue | None = None


def get_job_queue() -> JobQueue:
    global _queue
    if _queue is None:
        _queue = JobQueue()
    return _queue
