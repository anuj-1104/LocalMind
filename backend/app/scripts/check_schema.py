import sqlite3

db_path = r'D:\Local Mind Ai\LocalMindAI-backend\backend\app\localmind.db'
conn = sqlite3.connect(db_path)
c = conn.cursor()

c.execute("SELECT name FROM sqlite_master WHERE type='table';")
tables = [r[0] for r in c.fetchall()]

for t in tables:
    c.execute(f"PRAGMA table_info({t});")
    cols = [r[1] for r in c.fetchall()]
    c.execute(f"SELECT COUNT(*) FROM {t};")
    count = c.fetchone()[0]
    print(f"Table '{t}' ({count} rows): {cols}")

conn.close()
