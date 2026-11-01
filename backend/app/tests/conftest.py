import os
import sys

# Ensure backend/app root is at the head of sys.path
app_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if app_root not in sys.path:
    sys.path.insert(0, app_root)
