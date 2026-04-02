"""
backfill_embeddings.py
======================
Run ONCE to compute face embeddings for all existing suspects in MongoDB
that don't have one yet.

Run from:  D:\Project\TraceX Final\TraceX Final\client\apis\
Command:   .\venv\Scripts\python.exe backfill_embeddings.py
"""

import os, sys
sys.path.insert(0, os.path.dirname(__file__))

from pymongo import MongoClient
from face_search import extract_embedding

MONGO_URI = 'mongodb+srv://root:1234@cluster-1.kvzvl.mongodb.net/TraceX?retryWrites=true&w=majority'
client    = MongoClient(MONGO_URI)
db        = client['TraceX']

suspects = list(db.suspects.find({'face_embedding': {'$exists': False}, 'photo_path': {'$exists': True, '$ne': None}}))
print(f"Suspects without embedding: {len(suspects)}")

success = 0
for s in suspects:
    photo = s.get('photo_path', '')
    if not photo or not os.path.exists(photo):
        print(f"  ⚠️  Photo not found: {photo}  ({s.get('name')})")
        continue
    emb = extract_embedding(photo)
    if emb:
        db.suspects.update_one({'_id': s['_id']}, {'$set': {'face_embedding': emb}})
        print(f"  ✅ {s.get('name')} — embedding stored ({len(emb)}-d)")
        success += 1
    else:
        print(f"  ❌ {s.get('name')} — face not detected in photo")

print(f"\nDone! {success}/{len(suspects)} suspects updated.")
client.close()
