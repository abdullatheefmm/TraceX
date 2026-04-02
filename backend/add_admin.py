"""
TraceX - Create Admin Account Directly in MongoDB
==================================================
Run this script ONCE to create an admin account.
No web signup needed — admin is added directly to the database.

Usage:
  python add_admin.py

Run from:  D:\Project\TraceX Final\TraceX Final\client\apis\
"""

import uuid
from datetime import datetime
from pymongo import MongoClient
from werkzeug.security import generate_password_hash
from dotenv import load_dotenv
import os

load_dotenv()

# ── MongoDB Connection ────────────────────────────────────────────────────
MONGO_URI = 'mongodb+srv://root:1234@cluster-1.kvzvl.mongodb.net/TraceX?retryWrites=true&w=majority'
DB_NAME   = 'TraceX'
client    = MongoClient(MONGO_URI)
db        = client[DB_NAME]

# ── Admin Details (change these before running) ───────────────────────────
ADMIN_ID       = "admin001"         # ← Short login ID (you choose this!)
ADMIN_NAME     = "Admin"
ADMIN_EMAIL    = "admin@gmail.com"
ADMIN_PASSWORD = "admin@123"        # Change to a strong password!

# ── Check if already exists ───────────────────────────────────────────────
existing = db.users.find_one({
    "$or": [
        {"email": ADMIN_EMAIL},
        {"admin_id": ADMIN_ID}
    ]
})

if existing:
    print(f"⚠️  Admin already exists: {existing.get('name')} ({existing.get('email')})")
    print(f"   Role: {existing.get('role', 'user')}")
    
    # If exists but not admin, upgrade them
    if existing.get('role') != 'admin':
        db.users.update_one(
            {"_id": existing["_id"]},
            {"$set": {"role": "admin"}}
        )
        print("✅ Upgraded existing user to admin role.")
    else:
        print("✅ Already an admin. No changes made.")
else:
    # ── Create admin user ─────────────────────────────────────────────────
    admin_user = {
        "admin_id":   ADMIN_ID,
        "userid":     str(uuid.uuid4()),
        "name":       ADMIN_NAME,
        "email":      ADMIN_EMAIL,
        "password":   generate_password_hash(ADMIN_PASSWORD),
        "role":       "admin",
        "created_at": datetime.utcnow()
    }
    db.users.insert_one(admin_user)
    print("✅ Admin account created successfully!")
    print()
    print("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    print(f"  Admin ID : {ADMIN_ID}")
    print(f"  Name     : {ADMIN_NAME}")
    print(f"  Password : {ADMIN_PASSWORD}")
    print(f"  Role     : admin")
    print("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    print()
    print("  ➡ Login at: http://localhost:5175/login")
    print("  ➡ Click 'Admin Login' tab")
    print(f"  ➡ Admin ID: {ADMIN_ID}  |  Password: {ADMIN_PASSWORD}")
    print()
    print("  ⚠️  IMPORTANT: Change the password after first login!")

client.close()
