import os
import sys

# Ensure backend/ is CWD and on sys.path so `main`, `db`, `auth`, `services`, and `.env` resolve
BACKEND_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "backend")
os.chdir(BACKEND_DIR)
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import uvicorn
from main import app as fastapi_app

try:
    import gradio as gr

    with gr.Blocks(title="DevPulse API") as status_ui:
        gr.Markdown("# DevPulse Backend\nFastAPI backend is running. API root is `/` and docs are at `/docs`.")

    app = gr.mount_gradio_app(fastapi_app, status_ui, path="/ui")
except ImportError:
    app = fastapi_app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 7860))
    uvicorn.run(app, host="0.0.0.0", port=port)
