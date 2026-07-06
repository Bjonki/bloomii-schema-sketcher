"""Azure client accessors."""

from .blob import get_blob_store
from .credentials import get_credential
from .database import get_database
from .document_intelligence import get_document_intelligence
from .keyvault import get_key_vault
from .messaging import get_job_queue
from .openai_client import get_openai_client
from .search import get_search_index

__all__ = [
    "get_blob_store",
    "get_credential",
    "get_database",
    "get_document_intelligence",
    "get_key_vault",
    "get_job_queue",
    "get_openai_client",
    "get_search_index",
]
