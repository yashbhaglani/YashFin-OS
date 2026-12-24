"""
YashFin OS — Optional Encrypted Sync Server (FastAPI)
Stores ONLY opaque AES-GCM encrypted blobs — never sees plaintext data.
"""

from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, Optional
import json
import re
import secrets

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="YashFin OS Sync Server", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

SYNC_DIR = Path(__file__).parent / "sync_data"
SYNC_DIR.mkdir(parents=True, exist_ok=True)
OTP_STORE: Dict[str, Dict[str, Any]] = {}


class SyncEnvelope(BaseModel):
    app: str = "YashFinOS"
    version: int = 1
    mobile: str = ""
    salt: str
    iv: str
    ct: str
    iter: int = 120000
    updatedAt: Optional[str] = None


class OTPReq(BaseModel):
    mobile: str


class OTPVerify(BaseModel):
    mobile: str
    otp: str


def safe_id(raw: str) -> str:
    sid = re.sub(r"[^0-9a-zA-Z_-]", "", raw)[:40]
    if not sid:
        raise HTTPException(400, "Invalid sync ID")
    return sid


@app.get("/health")
def health():
    return {"status": "ok", "service": "YashFin OS Sync"}


@app.put("/api/sync/{vault_id}")
def push_sync(vault_id: str, env: SyncEnvelope):
    sid = safe_id(vault_id)
    path = SYNC_DIR / f"{sid}.json"
    incoming = env.model_dump()
    incoming_ts = incoming.get("updatedAt") or datetime.utcnow().isoformat()
    incoming["updatedAt"] = incoming_ts
    if path.exists():
        existing = json.loads(path.read_text("utf-8"))
        if existing.get("updatedAt", "") > incoming_ts:
            return {"synced": False, "reason": "server_newer", "serverUpdatedAt": existing["updatedAt"]}
    path.write_text(json.dumps(incoming, indent=2), "utf-8")
    return {"synced": True, "updatedAt": incoming_ts}


@app.get("/api/sync/{vault_id}")
def pull_sync(vault_id: str):
    sid = safe_id(vault_id)
    path = SYNC_DIR / f"{sid}.json"
    if not path.exists():
        raise HTTPException(404, "No remote snapshot yet.")
    return json.loads(path.read_text("utf-8"))


@app.post("/api/otp/request")
def otp_request(req: OTPReq):
    m = re.sub(r"\D", "", req.mobile)
    if len(m) < 8:
        raise HTTPException(400, "Invalid mobile number.")
    code = f"{secrets.randbelow(1000000):06d}"
    OTP_STORE[m] = {"otp": code, "exp": datetime.utcnow() + timedelta(minutes=5), "tries": 0}
    print(f"[YashFin OS DEV OTP] {m} -> {code}")
    return {"ok": True}


@app.post("/api/otp/verify")
def otp_verify(req: OTPVerify):
    m = re.sub(r"\D", "", req.mobile)
    rec = OTP_STORE.get(m)
    if not rec or datetime.utcnow() > rec["exp"] or rec["tries"] >= 5:
        OTP_STORE.pop(m, None)
        raise HTTPException(400, "OTP expired or locked.")
    rec["tries"] += 1
    if not secrets.compare_digest(rec["otp"], req.otp.strip()):
        raise HTTPException(400, "Wrong OTP.")
    OTP_STORE.pop(m, None)
    return {"verified": True}
