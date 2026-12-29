import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)
r = client.head("/download/apk")
print("HEAD status:", r.status_code)
print("Content-Length:", r.headers.get("content-length"))
print("Content-Disposition:", r.headers.get("content-disposition"))
print("Content-Type:", r.headers.get("content-type"))
