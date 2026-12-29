import sqlite3
import json

db_path = r'D:\Local Mind Ai\LocalMindAI-backend\backend\app\localmind.db'
conn = sqlite3.connect(db_path)
c = conn.cursor()

c.execute("SELECT _id, email, data FROM users LIMIT 5;")
rows = c.fetchall()
print("Sample users:")
for r in rows:
    data = json.loads(r[2]) if r[2] else {}
    print(f"ID: {r[0]}, Email: {r[1]}, Username: {data.get('username')}, Name: {data.get('full_name')}")

c.execute("SELECT _id, data FROM workspaces LIMIT 5;")
ws_rows = c.fetchall()
print("\nSample workspaces:")
for w in ws_rows:
    data = json.loads(w[1]) if w[1] else {}
    print(f"Workspace ID: {w[0]}, Name: {data.get('name')}, Docs: {data.get('document_count')}")

conn.close()
