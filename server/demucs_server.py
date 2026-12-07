"""
Optional Local Meta Demucs v4 AI Stems Backend for DDJ Pro Studio.
Separates uploaded audio into 4 neural-network stems: vocals, drums, bass, other.

Run:
  pip install -r server/requirements.txt
  python server/demucs_server.py
"""

import base64
import io
import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import soundfile as sf
import torch
from demucs.apply import apply_model
from demucs.pretrained import get_model

app = FastAPI(title="DDJ Pro Studio - Demucs Stems AI Server")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
_MODEL_CACHE: dict[str, object] = {}


def load_demucs_model(name: str):
    if name not in _MODEL_CACHE:
        model = get_model(name)
        model.to(DEVICE)
        model.eval()
        _MODEL_CACHE[name] = model
    return _MODEL_CACHE[name]


@app.get("/health")
def health():
    return {"ok": True, "model": "htdemucs", "device": DEVICE}


@app.post("/separate")
async def separate(
    file: UploadFile = File(...),
    model: str = Form("htdemucs"),
):
    raw = await file.read()
    with tempfile.NamedTemporaryFile(suffix=Path(file.filename or "track.wav").suffix, delete=False) as tmp:
        tmp.write(raw)
        tmp_path = tmp.name

    try:
        audio_np, sr = sf.read(tmp_path, always_2d=True, dtype="float32")
        # Convert (samples, channels) -> (1, channels, samples)
        wav = torch.from_numpy(audio_np.T).unsqueeze(0).to(DEVICE)

        demucs_model = load_demucs_model(model)
        ref = wav.mean(0)
        wav_norm = (wav - ref.mean()) / (ref.std() + 1e-8)

        with torch.no_grad():
            sources = apply_model(demucs_model, wav_norm, device=DEVICE, split=True, overlap=0.25)[0]
            sources = sources * (ref.std() + 1e-8) + ref.mean()

        source_names = demucs_model.sources  # ['drums', 'bass', 'other', 'vocals']
        result: dict[str, str] = {}

        for idx, stem_name in enumerate(source_names):
            stem_tensor = sources[idx].cpu().numpy().T
            buf = io.BytesIO()
            sf.write(buf, stem_tensor, sr, format="WAV", subtype="PCM_16")
            result[stem_name] = base64.b64encode(buf.getvalue()).decode("ascii")

        return {
            "vocals": result.get("vocals", ""),
            "drums": result.get("drums", ""),
            "bass": result.get("bass", ""),
            "other": result.get("other", ""),
        }
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
