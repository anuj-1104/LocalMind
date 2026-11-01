import sqlite3
import requests
import json

db_path = r'D:\Local Mind Ai\LocalMindAI-backend\backend\app\localmind.db'
conn = sqlite3.connect(db_path)
c = conn.cursor()

c.execute("SELECT name FROM sqlite_master WHERE type='table';")
tables = [r[0] for r in c.fetchall()]
print('=== Database Tables ===')
print(tables)

users = []
if 'users' in tables:
    c.execute("SELECT id, username, email FROM users LIMIT 5;")
    users = c.fetchall()
    print('\n=== Users in DB ===')
    print(users)

workspaces = []
if 'workspaces' in tables:
    c.execute("SELECT id, user_id, name FROM workspaces LIMIT 5;")
    workspaces = c.fetchall()
    print('\n=== Workspaces in DB ===')
    print(workspaces)

docs = []
if 'documents' in tables:
    c.execute("SELECT id, workspace_id, filename, status FROM documents LIMIT 5;")
    docs = c.fetchall()
    print('\n=== Documents in DB ===')
    print(docs)

conn.close()

# Test API login or inspection
BASE = 'http://127.0.0.1:8000'
print('\n=== API Live Endpoints Test ===')
r = requests.get(f'{BASE}/api/health')
print('Health:', r.status_code, r.json())
