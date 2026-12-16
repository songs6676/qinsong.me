"""The static examples and local exports never share an output directory."""
import os
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
WEB = SITE / "web"
CONTENT = SITE / "content"
OUTPUT = SITE / "output"
LIBRARY = OUTPUT / "reader" / "workbench"
QUARTZ = SITE / ".cache" / "quartz"
VAULT = Path(os.environ.get("QINSONG_VAULT") or CONTENT / "example").expanduser().resolve()
WORKBENCH = VAULT / "Workbench"
