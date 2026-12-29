import os
import re
import shutil
from pymongo import MongoClient

app_dir = os.path.dirname(os.path.abspath(__file__))
db = MongoClient("mongodb://localhost:27017", serverSelectionTimeoutMS=5000)["localmind_ai"]

test_docs = list(db.documents.find({"original_filename": {"$regex": "^(react_notes|ml_notes|dbg)"}}))
for d in test_docs:
    did = str(d["_id"])
    vdir = os.path.join(app_dir, "vector_store", did)
    if os.path.isdir(vdir):
        shutil.rmtree(vdir, ignore_errors=True)
    fp = d.get("file_path")
    if fp:
        p = os.path.join(app_dir, fp)
        if os.path.exists(p):
            os.remove(p)
    db.documents.delete_one({"_id": d["_id"]})

wdir = os.path.join(app_dir, "vector_store", "workspaces")
if os.path.isdir(wdir):
    for n in os.listdir(wdir):
        shutil.rmtree(os.path.join(wdir, n), ignore_errors=True)
    try:
        os.rmdir(wdir)
    except OSError:
        pass

uploads = os.path.join(app_dir, "uploads", "documents")
if os.path.isdir(uploads):
    for fn in os.listdir(uploads):
        if re.match(r"^[0-9a-f]{32}\.txt$", fn):
            try:
                os.remove(os.path.join(uploads, fn))
            except OSError:
                pass

user_ids = [u["_id"] for u in db.users.find({"email": {"$regex": "^(e2e_|dbg)"}})]
db.users.delete_many({"email": {"$regex": "^(e2e_|dbg)"}})
for uid in user_ids:
    db.workspaces.delete_many({"user_id": uid})
    db.chat_sessions.delete_many({"user_id": uid})
    db.chat_messages.delete_many({"user_id": uid})
    db.automation_logs.delete_many({"user_id": uid})

print("docs removed:", len(test_docs), "| users removed:", len(user_ids))