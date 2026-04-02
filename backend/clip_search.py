"""
clip_search.py
==============
Offline semantic suspect search using CLIP text embeddings.

Uses HuggingFace CLIP (openai/clip-vit-base-patch32) to encode:
  - A natural-language user query  (e.g. "tall dark man with scar")
  - Each suspect's characteristics (built from structured DB fields)

Cosine similarity is used to rank matches — no API key needed.
Model is cached in-process so it loads only once per Flask session.
"""

import numpy as np
import logging
import os
from PIL import Image

logger = logging.getLogger(__name__)

# ── Global model cache (loaded once) ─────────────────────────────────────────
_clip_model     = None
_clip_processor = None
_clip_device    = None


def _load_model():
    """Load CLIP model (cached globally — loads only once)."""
    global _clip_model, _clip_processor, _clip_device

    if _clip_model is not None:
        return _clip_model, _clip_processor, _clip_device

    logger.info("Loading CLIP model (first-time, ~400 MB download)…")
    try:
        import torch
        from transformers import CLIPModel, CLIPProcessor

        model_name = "openai/clip-vit-base-patch32"
        _clip_processor = CLIPProcessor.from_pretrained(model_name)
        _clip_model     = CLIPModel.from_pretrained(model_name)
        _clip_model.eval()

        _clip_device = "cuda" if torch.cuda.is_available() else "cpu"
        _clip_model  = _clip_model.to(_clip_device)

        logger.info(f"CLIP model loaded on {_clip_device}.")
    except Exception as e:
        logger.error(f"Failed to load CLIP model: {e}")
        raise

    return _clip_model, _clip_processor, _clip_device


# ══════════════════════════════════════════════════════════════════════════════
# QUERY REFINEMENT ENGINE
# ══════════════════════════════════════════════════════════════════════════════

# Abbreviation / slang → full phrase expansions
_EXPANSIONS = {
    # Height
    r'\btall\b':          'tall person, significantly above average height',
    r'\bshort\b':         'short person, significantly below average height, petite',
    r'\bmedium height\b': 'medium height, average height person',

    # Build / body
    r'\bfat\b':           'overweight, heavy-set, obese body type',
    r'\bchubby\b':        'chubby, overweight, heavy body',
    r'\bslim\b':          'slim, thin, lean, slender body type',
    r'\bthin\b':          'thin, slender, lean body frame',
    r'\bfit\b':           'physically fit, athletic, toned body',
    r'\bmuscular\b':      'muscular, strong build, broad shoulders',
    r'\bheavy\b':         'heavy-set, large body frame, overweight',

    # Skin
    r'\bdark skin\b':     'dark complexion, dark-skinned person',
    r'\bdark\b':          'dark complexion, dark skin tone',
    r'\bfair\b':          'fair complexion, light-skinned, pale skin',
    r'\bpale\b':          'very pale skin, light complexion',
    r'\bbrown skin\b':    'medium brown skin tone, brown complexion',
    r'\bwheatish\b':      'wheatish complexion, medium skin tone between fair and dark',

    # Hair
    r'\bbald\b':          'bald, no hair, shaved head, completely hairless head',
    r'\bbeard\b':         'full beard, facial hair on chin and jaw',
    r'\bmustache\b':      'mustache, upper lip facial hair',
    r'\blong hair\b':     'long hair, hair past shoulders',
    r'\bshort hair\b':    'short cropped hair',
    r'\bcurly hair\b':    'curly or wavy hair texture',
    r'\bstraight hair\b': 'straight smooth hair',
    r'\bblack hair\b':    'jet black hair color',
    r'\bbrown hair\b':    'brown hair color',
    r'\bblonde\b':        'blonde hair, golden or yellow hair color',
    r'\bgrey hair\b':     'grey or white hair, older person',
    r'\bdreadlocks\b':    'dreadlocks, matted or braided locks of hair',

    # Face / marks
    r'\bscar\b':          'visible scar on face or body, scarred skin',
    r'\bscars\b':         'multiple scars on face or body',
    r'\btattoo\b':        'visible tattoo marking on skin',
    r'\btattooed\b':      'tattooed, ink markings on body',
    r'\bmole\b':          'mole or birth mark on face',
    r'\bglasses\b':       'wearing spectacles or eyeglasses',
    r'\bspectacles\b':    'wearing spectacles, eyeglasses',

    # Gender
    r'\bman\b':           'adult male person, man',
    r'\bwoman\b':         'adult female person, woman',
    r'\bboy\b':           'young male, boy, teenage male',
    r'\bgirl\b':          'young female, girl, teenage female',
    r'\bmale\b':          'male person, man',
    r'\bfemale\b':        'female person, woman',

    # Clothing
    r'\bblue shirt\b':    'wearing a blue coloured shirt or t-shirt',
    r'\bred shirt\b':     'wearing a red coloured shirt or t-shirt',
    r'\bblack jacket\b':  'wearing a black jacket or coat',
    r'\bhoodie\b':        'wearing a hoodie or hooded sweatshirt',
    r'\bcap\b':           'wearing a cap or baseball hat',
    r'\bjeans\b':         'wearing denim jeans trousers',
    r'\blungi\b':         'wearing a lungi or dhoti, traditional lower garment',
    r'\bsaree\b':         'wearing a saree, traditional Indian female garment',

    # Age
    r'\byoung\b':         'young person, approximately 18 to 30 years old',
    r'\belderly\b':       'elderly person, old, approximately 60 years or above',
    r'\bmiddle.aged\b':   'middle-aged person, approximately 40 to 55 years old',
    r'\bteenager\b':      'teenager, adolescent, approximately 13 to 19 years old',

    # Crime / behaviour
    r'\bwanted\b':        'wanted criminal, dangerous person sought by police',
    r'\bfugitive\b':      'fugitive, person on the run from law enforcement',
    r'\bthief\b':         'theft, robbery, burglar',
    r'\bkidnapper\b':     'kidnapping, abduction suspect',
    r'\btrafficker\b':    'trafficking, smuggling suspect',
}


def _expand_query(raw_query: str) -> str:
    """
    Expand abbreviations, slang and shorthand in the raw user query
    into richer descriptive phrases that CLIP understands better.
    """
    import re
    q = raw_query.strip()
    for pattern, replacement in _EXPANSIONS.items():
        q = re.sub(pattern, replacement, q, flags=re.IGNORECASE)
    return q


def _clip_caption(expanded: str) -> str:
    """
    Wrap the expanded query in a CLIP-optimised image caption template.
    CLIP was trained on captions like "A photo of a person who is..."
    so this format significantly improves text-image alignment.
    """
    return (
        f"A surveillance photograph of a suspect who is {expanded}. "
        f"This person is wanted by law enforcement."
    )


def refine_query(raw_query: str) -> tuple[str, list[str]]:
    """
    Full query refinement pipeline.

    Returns:
        refined_caption (str): Primary CLIP caption (best representation)
        variants (list[str]): Additional semantic variants to average-embed

    The variants help by covering different ways to describe the same person,
    making the search more robust to wording differences.
    """
    expanded = _expand_query(raw_query)
    primary  = _clip_caption(expanded)

    # Additional phrasings for the same description → better embedding avg
    variants = [
        primary,
        f"Photo of a criminal suspect: {expanded}.",
        f"Security camera image of a person who is {expanded}.",
        f"Wanted person description: {raw_query}.",     # original phrasing too
    ]

    return primary, variants


def _text_embedding_avg(texts: list[str]) -> np.ndarray:
    """
    Encode multiple text variants and return their averaged, L2-normalised embedding.
    Averaging multiple phrasings produces a more robust query representation.
    """
    import torch
    model, processor, device = _load_model()

    # Clip each to 77 tokens (CLIP hard limit)
    clipped = [t[:300] for t in texts]   # processor handles tokenisation/truncation

    inputs = processor(
        text=clipped,
        return_tensors="pt",
        padding=True,
        truncation=True,
        max_length=77,
    ).to(device)

    with torch.no_grad():
        features = model.get_text_features(**inputs)   # (N, D)

    # Average across variants, then L2-normalise
    avg = features.mean(dim=0, keepdim=True)
    avg = avg / avg.norm(dim=-1, keepdim=True)
    return avg.cpu().numpy().flatten()


# ──────────────────────────────────────────────────────────────────────────────
# Also update _text_embedding for single texts (used for suspect descriptions)
# ──────────────────────────────────────────────────────────────────────────────

def _text_embedding(text: str) -> np.ndarray:
    """Return L2-normalised CLIP text embedding as a 1-D float32 numpy array."""
    import torch
    model, processor, device = _load_model()

    inputs = processor(
        text=[text[:300]],
        return_tensors="pt",
        padding=True,
        truncation=True,
        max_length=77,
    ).to(device)

    with torch.no_grad():
        features = model.get_text_features(**inputs)

    features = features / features.norm(dim=-1, keepdim=True)
    return features.cpu().numpy().flatten()


def _image_embedding(image_path: str) -> np.ndarray | None:
    """Return L2-normalised CLIP image embedding, or None if image unreadable."""
    import torch
    try:
        img = Image.open(image_path).convert("RGB")
    except Exception:
        return None

    model, processor, device = _load_model()

    inputs = processor(images=img, return_tensors="pt").to(device)
    with torch.no_grad():
        features = model.get_image_features(**inputs)

    features = features / features.norm(dim=-1, keepdim=True)
    return features.cpu().numpy().flatten()


def _build_suspect_description(s: dict) -> str:
    """
    Build a natural-prose image caption describing the suspect.
    CLIP encodes this much better than field:value label format.
    e.g. "A surveillance photo of a tall dark-skinned man with a beard..."
    """
    traits = []

    # Person type
    gender = s.get('gender', '').strip()
    age    = s.get('age', '')
    person = f"{age}-year-old" if str(age).isdigit() else ''
    if gender.lower() in ('male', 'man', 'm'):
        person = f"{person} man".strip()
    elif gender.lower() in ('female', 'woman', 'f'):
        person = f"{person} woman".strip()
    else:
        person = f"{person} person".strip()
    traits.append(person)

    # Physical
    if s.get('height'):          traits.append(f"{s['height']} height")
    if s.get('build'):           traits.append(f"{s['build']} build")
    if s.get('skin_tone'):       traits.append(f"{s['skin_tone']} complexion")
    if s.get('hair_color'):      traits.append(f"with {s['hair_color']} hair")
    if s.get('eye_color'):       traits.append(f"and {s['eye_color']} eyes")
    if s.get('distinguishing_marks'): traits.append(f"with {s['distinguishing_marks']}")
    if s.get('clothing'):        traits.append(f"wearing {s['clothing']}")

    # Compose natural sentence
    physical = ', '.join(traits)
    caption  = f"A surveillance photograph of a wanted criminal: {physical}. "

    if s.get('appearance'):      caption += f"Appearance: {s['appearance']}. "
    if s.get('description'):     caption += f"{s['description']}. "
    if s.get('crime_type'):      caption += f"Wanted for {s['crime_type']}. "
    if s.get('last_known_location'): caption += f"Last seen at {s['last_known_location']}. "

    # Add name as context (lightly — CLIP shouldn't over-weight it)
    if s.get('name') and s['name'].lower() != 'unknown':
        caption += f"Known as {s['name']}."

    return caption.strip() if caption.strip() else "Unknown suspect, no details available."


def _cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Cosine similarity of two L2-normalised vectors (= dot product)."""
    return float(np.dot(a, b))


def semantic_search(query: str, suspects: list[dict], top_k: int = 20,
                    threshold: float = 0.13) -> list[dict]:
    """
    Rank suspects by semantic similarity using the refined query pipeline.

    Steps:
      1. Expand raw query (slang → descriptive phrases)
      2. Wrap in CLIP-optimised caption template
      3. Generate 4 semantic variant phrasings
      4. Average their embeddings → robust query vector
      5. Cosine similarity vs each suspect's description embedding

    Args:
        query:     Raw user description (e.g. "tall dark man with scar")
        suspects:  List of suspect dicts from MongoDB
        top_k:     Maximum results to return
        threshold: Minimum cosine similarity (lowered to 0.13 since refined
                   queries are naturally more descriptive)

    Returns:
        List of ranked result dicts with match_score, matched_on, ai_reason.
    """
    if not suspects:
        return []

    # ── Refine and encode the query ─────────────────────────────────────────
    try:
        refined_caption, variants = refine_query(query)
        logger.info(f"Refined query: {refined_caption[:120]}...")
        query_emb = _text_embedding_avg(variants)
    except Exception as e:
        logger.error(f"CLIP query encode failed: {e}")
        return _fallback_search(query, suspects, top_k)

    results = []

    for s in suspects:
        sid = str(s.get("_id", s.get("suspect_id", "")))

        # ── Text similarity ──────────────────────────────────────────────
        desc_text = _build_suspect_description(s)
        try:
            desc_emb = _text_embedding(desc_text)
            text_sim = _cosine_similarity(query_emb, desc_emb)
        except Exception:
            text_sim = 0.0

        # ── Image similarity (bonus if photo exists) ─────────────────────
        img_sim = 0.0
        photo_path = s.get("photo_path", "")
        if photo_path and os.path.exists(photo_path):
            try:
                img_emb = _image_embedding(photo_path)
                if img_emb is not None:
                    img_sim = _cosine_similarity(query_emb, img_emb)
            except Exception:
                pass

        # Combined score — text 70%, image 30%
        combined = (text_sim * 0.7 + img_sim * 0.3) if img_sim > 0 else text_sim

        if combined < threshold:
            continue

        # Convert to 0–100
        score_pct = int(min(100, max(0, combined * 100)))

        # Identify which characteristics matched
        matched_on = _identify_matches(query.lower(), s)

        results.append({
            "suspect_id":          sid,
            "name":                s.get("name", "Unknown"),
            "description":         s.get("description", ""),
            "appearance":          s.get("appearance", ""),
            "clothing":            s.get("clothing", ""),
            "crime_type":          s.get("crime_type", ""),
            "last_known_location": s.get("last_known_location", ""),
            "photo_path":          photo_path,
            "status":              s.get("status", "active"),
            "age":                 s.get("age", ""),
            "gender":              s.get("gender", ""),
            "height":              s.get("height", ""),
            "build":               s.get("build", ""),
            "skin_tone":           s.get("skin_tone", ""),
            "hair_color":          s.get("hair_color", ""),
            "distinguishing_marks": s.get("distinguishing_marks", ""),
            # AI metadata
            "match_score": score_pct,
            "matched_on":  matched_on,
            "ai_reason":   _build_reason(matched_on, score_pct),
            "ai_powered":  True,
            "added_at":    s.get("created_at", ""),
        })

    results.sort(key=lambda x: x["match_score"], reverse=True)
    return results[:top_k]


def _identify_matches(query_lower: str, s: dict) -> list:
    """Identify which specific fields/keywords appear to match the query."""
    matched = []
    field_map = {
        "height":              ["tall", "short", "medium height", s.get("height", "").lower()],
        "build":               ["slim", "thin", "fat", "muscular", "heavy", s.get("build", "").lower()],
        "skin_tone":           ["dark", "fair", "light", "brown", "pale", s.get("skin_tone", "").lower()],
        "hair_color":          ["black hair", "blonde", "brown hair", "red hair", "bald", s.get("hair_color", "").lower()],
        "distinguishing_marks":["scar", "tattoo", "mole", "birthmark", s.get("distinguishing_marks", "").lower()],
        "clothing":            ["shirt", "jacket", "hoodie", "jeans", s.get("clothing", "").lower()],
        "crime_type":          [s.get("crime_type", "").lower()],
        "location":            [s.get("last_known_location", "").lower()],
        "gender":              ["male", "female", "man", "woman", "boy", "girl", s.get("gender","").lower()],
    }
    for field, keywords in field_map.items():
        if any(kw and kw in query_lower for kw in keywords):
            matched.append(field.replace("_", " "))
    return matched


def _build_reason(matched_on: list, score: int) -> str:
    """Build a plain-English explanation of why this suspect matched."""
    if not matched_on:
        return f"Semantic similarity score: {score}%. Suspect characteristics resemble the description."
    parts = ", ".join(matched_on)
    return f"Matched on: {parts}. Semantic similarity: {score}%."


def _fallback_search(query: str, suspects: list, top_k: int) -> list:
    """Simple keyword fallback if CLIP model fails to load."""
    kws = [w.strip() for w in query.lower().split() if len(w.strip()) > 2]
    results = []
    for s in suspects:
        full_text = " ".join(filter(None, [
            s.get("name",""), s.get("description",""), s.get("appearance",""),
            s.get("clothing",""), s.get("crime_type",""), s.get("last_known_location",""),
            s.get("height",""), s.get("build",""), s.get("skin_tone",""),
            s.get("hair_color",""), s.get("distinguishing_marks",""), s.get("gender",""),
        ])).lower()
        matched = [kw for kw in kws if kw in full_text]
        if matched:
            score = int(len(matched) / max(len(kws), 1) * 80)
            results.append({
                **{k: s.get(k, "") for k in ["name","description","appearance","clothing",
                                              "crime_type","last_known_location","photo_path",
                                              "status","age","gender","height","build"]},
                "suspect_id":  str(s.get("_id", "")),
                "match_score": score,
                "matched_on":  matched,
                "ai_reason":   f"Keyword match on: {', '.join(matched)}.",
                "ai_powered":  False,
                "added_at":    "",
            })
    results.sort(key=lambda x: x["match_score"], reverse=True)
    return results[:top_k]
