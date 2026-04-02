"""
face_search.py — Fast DeepFace Suspect Search
==============================================
Strategy:
  1. When a suspect is ADDED → compute face embedding once → store in MongoDB
  2. When searching by image  → compute query embedding → cosine similarity vs stored
  3. Result: millisecond search vs minutes of reprocessing every time

Model: Facenet512 (best accuracy for faces, 512-d vectors)
Backend: opencv (fastest, no extra deps)
"""

import os
import logging
import numpy as np

logger = logging.getLogger(__name__)

# ── Global model cache (loaded once per Flask session) ──────────────────────
_model_loaded = False


def _load_model():
    """Warm up the DeepFace Facenet512 model so it's ready quickly."""
    global _model_loaded
    if _model_loaded:
        return
    try:
        from deepface import DeepFace
        # Trigger model download/load with a tiny dummy call
        import tempfile
        from PIL import Image
        tmp = tempfile.NamedTemporaryFile(suffix='.jpg', delete=False)
        Image.new('RGB', (160, 160), color=(100, 100, 100)).save(tmp.name)
        try:
            DeepFace.represent(tmp.name, model_name='Facenet512',
                               enforce_detection=False, detector_backend='opencv')
        except Exception:
            pass
        os.unlink(tmp.name)
        _model_loaded = True
        logger.info("DeepFace Facenet512 model loaded and cached.")
    except Exception as e:
        logger.warning(f"DeepFace model warm-up skipped: {e}")


def extract_embedding(image_path: str) -> list | None:
    """
    Extract a 512-d face embedding from an image file.
    Returns a plain Python list (JSON-serialisable) or None on failure.
    """
    try:
        from deepface import DeepFace
        results = DeepFace.represent(
            img_path=image_path,
            model_name='Facenet512',
            enforce_detection=False,   # don't fail if no clear face box
            detector_backend='opencv', # fastest detector
        )
        if results:
            emb = results[0]['embedding']
            arr = np.array(emb, dtype=np.float32)
            arr = arr / (np.linalg.norm(arr) + 1e-9)    # L2-normalise
            return arr.tolist()
    except Exception as e:
        logger.warning(f"extract_embedding failed for {image_path}: {e}")
    return None


def extract_embedding_from_bytes(image_bytes: bytes) -> list | None:
    """Extract embedding from raw image bytes (uploaded file)."""
    import tempfile
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as tmp:
            tmp.write(image_bytes)
            tmp_path = tmp.name
        return extract_embedding(tmp_path)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)


def cosine_similarity(a: list, b: list) -> float:
    """Cosine similarity between two L2-normalised vectors."""
    va = np.array(a, dtype=np.float32)
    vb = np.array(b, dtype=np.float32)
    return float(np.dot(va, vb))


def search_suspects_by_image(query_embedding: list, suspects: list,
                              top_k: int = 10, threshold: float = 0.35) -> list:
    """
    Fast similarity search using pre-stored embeddings.

    Args:
        query_embedding: 512-d list from extract_embedding_from_bytes()
        suspects:        List of suspect dicts from MongoDB (must include 'face_embedding')
        top_k:           Max results to return
        threshold:       Min cosine similarity to include (0–1). 0.35 ≈ same person

    Returns sorted list of result dicts with 'match_score' and 'match_confidence' fields.
    """
    results = []
    for s in suspects:
        stored_emb = s.get('face_embedding')
        if not stored_emb:
            continue   # no embedding stored — skip (photo not yet processed)

        sim = cosine_similarity(query_embedding, stored_emb)
        if sim < threshold:
            continue

        # Map cosine similarity [0.35–1.0] → confidence % [0–100]
        confidence = int(min(100, max(0, (sim - 0.35) / 0.65 * 100)))

        results.append({
            'suspect_id':          str(s.get('_id', '')),
            'name':                s.get('name', 'Unknown'),
            'crime_type':          s.get('crime_type', ''),
            'description':         s.get('description', ''),
            'last_known_location': s.get('last_known_location', ''),
            'photo_path':          s.get('photo_path', ''),
            'status':              s.get('status', 'active'),
            'added_at':            s['created_at'].isoformat() if s.get('created_at') else '',
            # Match metadata
            'match_score':         confidence,
            'cosine_sim':          round(sim, 4),
            'match_confidence':    f"{confidence}%",
            'search_type':         'face_embedding',
        })

    results.sort(key=lambda x: x['match_score'], reverse=True)
    return results[:top_k]
