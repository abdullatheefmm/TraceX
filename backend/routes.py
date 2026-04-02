from dotenv import load_dotenv
import os , gridfs , imagehash , io , re , logging , uuid , jwt, requests, csv
from PIL import Image
from bson.objectid import ObjectId
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS, cross_origin
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from datetime import datetime, timedelta
from functools import wraps
from app import app, db


# ==================== SETUP & CONFIGURATION ====================

load_dotenv()

logger = logging.getLogger(__name__)
CORS(app, supports_credentials=True)

# ── FIR Database (loaded from CSV at startup) ──────────────────────────────
def load_fir_database():
    """Load FIR records from CSV into a dict keyed by FIR ID (as string)."""
    fir_db = {}
    csv_path = os.path.join(os.path.dirname(__file__), 'fir_database.csv')
    try:
        with open(csv_path, newline='', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                fid = str(row.get('FIRid', '')).strip()
                if fid:
                    fir_db[fid] = {
                        'name':  row.get('Name', '').strip(),
                        'age':   row.get('Age', '').strip(),
                        'place': row.get('Place', '').strip(),
                    }
        logger.info(f"FIR database loaded: {len(fir_db)} records")
    except Exception as e:
        logger.warning(f"Could not load FIR database: {e}")
    return fir_db

FIR_DATABASE = load_fir_database()

# Face++ API Configuration
FACEPP_API_KEY = os.getenv('FACEPP_API_KEY','gaBhq9u1wvLO-aziPYEKFPnNnFsNX0wd')
FACEPP_API_SECRET = os.getenv('FACEPP_API_SECRET','Rk-7zU7JKwuEmn_ekwUWz9LE3yolsh5O')
FACEPP_API_URL = 'https://api-us.faceplusplus.com/facepp/v3/'

# JWT Configuration
SECRET_KEY = "TraceX"
TOKEN_EXPIRE_HOURS = 24
UPLOAD_FOLDER = "uploads" 

# File upload configuration
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg'}

# Initialize GridFS for image storage
fs = gridfs.GridFS(db)


# ==================== HELPER FUNCTIONS ====================

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization')
        if not token:
            return jsonify({"success": False, "message": "Token is missing!"}), 401

        try:
            data = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data["userid"]})
            if not current_user:
                return jsonify({"success": False, "message": "Invalid token!"}), 401
        except Exception as e:
            return jsonify({"success": False, "message": "Token is invalid!", "error": str(e)}), 401

        return f(current_user, *args, **kwargs)
    return decorated



def validate_aadhaar(aadhaar_id):
    return len(aadhaar_id) == 12 and aadhaar_id.isdigit()

def _build_cors_preflight_response():
    response = jsonify({"success": True, "message": "Preflight OK"})
    response.headers.add("Access-Control-Allow-Origin", "http://localhost:5173")
    response.headers.add("Access-Control-Allow-Headers", "Content-Type, Authorization, x-access-token")
    response.headers.add("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE")
    response.headers.add("Access-Control-Allow-Credentials", "true")  # Allow cookies/auth headers
    return response


def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def save_file(file, subfolder=""):
    """Save uploaded file to the server."""
    if not file or file.filename.strip() == "":
        return None

    filename = secure_filename(f"{uuid.uuid4()}_{file.filename}")
    filepath = os.path.join(UPLOAD_FOLDER, subfolder, filename)
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    file.save(filepath)
    return filepath

def compute_image_hash(image_bytes):
    """Compute perceptual hash of an image for duplicate detection."""
    try:
        image = Image.open(io.BytesIO(image_bytes))
        return str(imagehash.average_hash(image))
    except Exception as e:
        logger.error(f"Error computing image hash: {str(e)}")
        return None

def call_facepp_api(endpoint, data=None, files=None):
    """Make API requests to Face++."""
    try:
        url = f"{FACEPP_API_URL}{endpoint}"
        params = {"api_key": FACEPP_API_KEY, "api_secret": FACEPP_API_SECRET}

        if data:
            params.update(data)

        response = requests.post(url, data=params, files=files)
        return response.json()
    except Exception as e:
        logger.error(f"Face++ API error: {str(e)}")
        return None

def detect_faces(image_path):
    """Detect faces in the given image and return face tokens."""
    try:
        with Image.open(image_path) as img:
            img.verify()  # Validate image file

        response = call_facepp_api("detect", files={"image_file": open(image_path, "rb")})

        if response and "faces" in response and len(response["faces"]) > 0:
            return [face["face_token"] for face in response["faces"]]
        return []

    except Exception as e:
        logger.error(f"Error detecting faces: {str(e)}")
        return []

def get_faceset_token():
    """Retrieve or create a FaceSet token."""
    faceset_record = db.metadata.find_one({"key": "faceset_token"})
    
    if faceset_record:
        return faceset_record["value"]
    
    response = call_facepp_api("faceset/create", {"display_name": "MissingPersons"})
    if response and "faceset_token" in response:
        faceset_token = response["faceset_token"]
        db.metadata.insert_one({"key": "faceset_token", "value": faceset_token})
        return faceset_token
    return None

def add_face_to_set(face_token, faceset_token):
    """Add a face to the Face++ FaceSet only if it is not already added."""
    try:
        faceset_detail = call_facepp_api("faceset/getdetail", {"faceset_token": faceset_token})

        if faceset_detail and "face_tokens" in faceset_detail:
            if face_token in faceset_detail["face_tokens"]:
                logger.info(f"Face token {face_token} already exists in FaceSet. Skipping add.")
                return True  # No need to add, already exists

        response = call_facepp_api("faceset/addface", {
            "faceset_token": faceset_token,
            "face_tokens": face_token
        })

        if response and response.get("face_count", 0) > 0:
            logger.info(f"Successfully added face token {face_token} to FaceSet")
            return True
        else:
            logger.error(f"Failed to add face token {face_token}")
            return False

    except Exception as e:
        logger.error(f"Error adding face to FaceSet: {e}")
        return False

def search_faces(face_token):
    """Search for matching faces in the FaceSet with confidence threshold."""
    try:
        faceset_token = get_faceset_token()
        if not faceset_token:
            return []

        response = call_facepp_api("search", {
            "face_token": face_token,
            "faceset_token": faceset_token,
            "return_result_count": 5,
            "threshold": 70.0  # Minimum confidence threshold
        })

        if response and "results" in response:
            # Filter and sort results by confidence
            results = [
                result for result in response["results"]
                if result.get("confidence", 0) >= 70.0
            ]
            results.sort(key=lambda x: x["confidence"], reverse=True)
            return results

        return []

    except Exception as e:
        logger.error(f"Face search error: {str(e)}")
        return []
    

def delete_face_from_faceset(face_token):
    """Remove a face token from Face++ FaceSet."""
    faceset_token = get_faceset_token()
    if not faceset_token:
        return False

    response = call_facepp_api("faceset/removeface", {
        "faceset_token": faceset_token,
        "face_tokens": face_token
    })

    if response and response.get("face_removed", 0) > 0:
        logger.info(f"Face token {face_token} removed from FaceSet.")
        return True
    return False


def delete_face_from_faceset(face_token):
    """Remove a face token from Face++ FaceSet."""
    # Implement Face++ API call to remove face token
    # This is a placeholder function
    logger.info(f"Simulating deletion of face token: {face_token}")
    return True

def cleanup_missing_person(missing_aadhaar):
    """
    Cleanup associated data (image file, face token) for a missing person.
    """
    try:
        # Find the person in the database
        person = db.missing_persons.find_one({"missing_aadhaar": missing_aadhaar})
        if not person:
            logger.warning(f"Person with Aadhaar {missing_aadhaar} not found in the database.")
            return

        # Remove the image file from the file system
        if 'photo_path' in person and person['photo_path']:
            try:
                os.remove(person['photo_path'])
                logger.info(f"Deleted image file: {person['photo_path']}")
            except FileNotFoundError:
                logger.warning(f"Image file not found: {person['photo_path']}")
            except Exception as e:
                logger.error(f"Error deleting image file: {str(e)}")

        # Remove the face token from Face++ FaceSet
        if 'face_token' in person:
            if delete_face_from_faceset(person['face_token']):
                logger.info(f"Deleted face token: {person['face_token']} from FaceSet")
            else:
                logger.warning(f"Failed to delete face token: {person['face_token']} from FaceSet")

        logger.info(f"Cleanup completed for missing person with Aadhaar: {missing_aadhaar}")

    except Exception as e:
        logger.error(f"Error during cleanup: {str(e)}", exc_info=True)

# ==================== AUTHENTICATION ROUTES ====================

@app.route('/api/register', methods=['POST', 'OPTIONS'])
@cross_origin()
def register():
    if request.method == 'OPTIONS':  
        return jsonify({"success": True, "message": "Preflight OK"}), 200
    
    try:
        data = request.get_json()
        required_fields = ['name', 'dob', 'address', 'phone', 'email', 'aadhaarId', 'password']
        if not all(field in data for field in required_fields):
            return jsonify({"success": False, "message": "Missing required fields"}), 400

        if not validate_aadhaar(data['aadhaarId']):
            return jsonify({"success": False, "message": "Invalid Aadhaar ID (must be 12 digits)"}), 400

        if db.users.find_one({"$or": [{"aadhaarId": data['aadhaarId']}, {"email": data['email']}]}):
            return jsonify({"success": False, "message": "User with this Aadhaar or Email already exists"}), 409

        user = {
            "userid": str(uuid.uuid4()),
            "name": data['name'],
            "dob": datetime.strptime(data['dob'], '%Y-%m-%d'),
            "address": data['address'],
            "phone": data['phone'],
            "email": data['email'],
            "aadhaarId": data['aadhaarId'],
            "password": generate_password_hash(data['password']),
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow()
        }

        db.users.insert_one(user)
        token = jwt.encode({
            "userid": user['userid'], 
            "exp": datetime.utcnow() + timedelta(hours=TOKEN_EXPIRE_HOURS)
        }, SECRET_KEY, algorithm="HS256")
        
        return jsonify({
            "success": True, 
            "message": "User registered successfully", 
            "user": {
                "userid": user['userid'], 
                "name": user['name'], 
                "email": user['email']

            }, 
            "token": token
        }), 201
    
    except Exception as e:
        logger.error(f"Registration error: {str(e)}", exc_info=True)
        return jsonify({"success": False, "message": "Registration failed. Please try again."}), 500

@app.route('/api/login', methods=['POST', 'OPTIONS'])
@cross_origin()
def login():
    if request.method == 'OPTIONS':
        return _build_cors_preflight_response()
    try:
        data       = request.get_json()
        identifier = (data.get('identifier') or '').strip()
        password   = (data.get('password')   or '').strip()

        if not identifier or not password:
            return jsonify({"success": False, "message": "Email/User ID and password are required"}), 400

        # Match by email OR userid, exclude admin accounts
        user = db.users.find_one({
            "$and": [
                {"$or": [{"email": identifier}, {"userid": identifier}]},
                {"role": {"$ne": "admin"}}
            ]
        })

        if not user or not check_password_hash(user['password'], password):
            return jsonify({"success": False, "message": "Invalid email/ID or password"}), 401

        role  = user.get('role', 'user')
        token = jwt.encode({
            "userid": user['userid'],
            "role":   role,
            "exp":    datetime.utcnow() + timedelta(hours=TOKEN_EXPIRE_HOURS)
        }, SECRET_KEY, algorithm="HS256")

        return jsonify({
            "success": True,
            "message": "Login successful",
            "user": {
                "userid": user['userid'],
                "name":   user['name'],
                "email":  user['email'],
                "role":   role
            },
            "token": token
        }), 200

    except Exception as e:
        logger.error(f"Login error: {str(e)}", exc_info=True)
        return jsonify({"success": False, "message": "Login failed. Please try again."}), 500


@app.route('/api/admin/login', methods=['POST', 'OPTIONS'])
@cross_origin()
def admin_login():
    """Admin login — uses userid + password, not Aadhaar."""
    if request.method == 'OPTIONS':
        return _build_cors_preflight_response()
    try:
        data = request.get_json()
        if not data or 'userid' not in data or 'password' not in data:
            return jsonify({"success": False, "message": "User ID and password are required"}), 400

        # Search by short admin_id first, fallback to uuid
        user = db.users.find_one({"admin_id": data['userid'], "role": "admin"})
        if not user:
            user = db.users.find_one({"userid": data['userid'], "role": "admin"})
        if not user or not check_password_hash(user['password'], data['password']):
            return jsonify({"success": False, "message": "Invalid Admin ID or password"}), 401

        token = jwt.encode({
            "userid": user['userid'],
            "role":   "admin",
            "exp":    datetime.utcnow() + timedelta(hours=TOKEN_EXPIRE_HOURS)
        }, SECRET_KEY, algorithm="HS256")

        return jsonify({
            "success": True,
            "message": "Admin login successful",
            "user": {
                "userid": user['userid'],
                "name":   user['name'],
                "email":  user['email'],
                "role":   "admin"
            },
            "token": token
        }), 200

    except Exception as e:
        logger.error(f"Admin login error: {str(e)}", exc_info=True)
        return jsonify({"success": False, "message": "Admin login failed. Please try again."}), 500

# ==================== MISSING PERSON ROUTES ====================

# ── Live FIR duplicate check (called as user types) ───────────────────────
@app.route('/api/check_fir_duplicate', methods=['GET'])
@cross_origin()
def check_fir_duplicate():
    fir_id = request.args.get('fir_id', '').strip()
    if not fir_id:
        return jsonify({'duplicate': False}), 200
    existing = db.missing_persons.find_one({"fir_id": fir_id}, {"_id": 1})
    return jsonify({'duplicate': existing is not None}), 200

@app.route("/api/report_missing", methods=["POST", "OPTIONS"])
@cross_origin()
def report_missing():
    """Report a missing person and store their data."""
    if request.method == "OPTIONS":
        return jsonify({"success": True}), 200

    try:
        if "missingphoto" not in request.files:
            return jsonify({"success": False, "message": "Photo is required"}), 400

        file = request.files["missingphoto"]
        if file.filename.strip() == "":
            return jsonify({"success": False, "message": "No selected file"}), 400

        # Read the file content once
        file_content = file.read()
        
        # Check for duplicates using image hash
        try:
            image = Image.open(io.BytesIO(file_content))
            image_hash = str(imagehash.average_hash(image))
            
            # Check for existing record with same image hash
            existing_record = db.missing_persons.find_one({"image_hash": image_hash})
            if existing_record:
                return jsonify({
                    "success": False,
                    "message": "Duplicate image detected",
                    "person_id": str(existing_record["_id"])
                }), 409
                
        except Exception as e:
            logger.error(f"Error computing image hash: {str(e)}")
            return jsonify({"success": False, "message": "Invalid image format"}), 400

        # Create a new BytesIO object with the content for saving
        file.seek(0)
        
        # Save the file
        filepath = save_file(file, "missing_persons")
        if not filepath:
            return jsonify({"success": False, "message": "Failed to save image"}), 500

        # ── FIR Verification ──────────────────────────────────────────────
        fir_id = request.form.get("fir_id", "").strip()
        fir_status = "to_be_verified"   # default
        fir_matched_data = None
        if fir_id:
            # Block duplicate FIR IDs across reports
            existing_fir = db.missing_persons.find_one({"fir_id": fir_id})
            if existing_fir:
                if filepath:
                    try: os.remove(filepath)
                    except: pass
                return jsonify({
                    "success": False,
                    "message": f"FIR ID '{fir_id}' is already linked to another report. Each FIR can only be used once."
                }), 409

            if fir_id in FIR_DATABASE:
                fir_status = "fir_verified"
                fir_matched_data = FIR_DATABASE[fir_id]
            else:
                fir_status = "to_be_verified"

        report_data = {
            "name": request.form.get("name", "").strip(),
            "age": request.form.get("age", "").strip(),
            "missing_aadhaar": request.form.get("missing_aadhaar", "").strip(),
            "missingdate": request.form.get("missingdate", "").strip(),
            "missingplace": request.form.get("missingplace", "").strip(),
            "contactno":        request.form.get("contactno", "").strip(),
            "email":            request.form.get("email", "").strip(),
            "characteristics":  request.form.get("characteristics", "").strip(),
            "reporter_name":    request.form.get("reporter_name", "").strip(),
            "reward_amount":    request.form.get("reward_amount", "").strip(),
            "reward_status":    "unclaimed" if request.form.get("reward_amount", "").strip() else None,
            "alt_contactno":    request.form.get("alt_contactno", "").strip(),
            "fir_id":           fir_id or None,
            "fir_status":       fir_status if fir_id else "no_fir",
            "fir_matched_name": fir_matched_data["name"]  if fir_matched_data else None,
            "fir_matched_place":fir_matched_data["place"] if fir_matched_data else None,
            "photo_path":       filepath,
            "status":           "missing",
            "created_at":       datetime.utcnow(),
            "image_hash":       image_hash,
            "latitude":         request.form.get("latitude"),
            "longitude":        request.form.get("longitude")
        }

        required_fields = ["name", "age", "missing_aadhaar", "missingdate", "contactno"]
        if any(not report_data[field] for field in required_fields):
            os.remove(filepath)  # Clean up the uploaded file
            return jsonify({"success": False, "message": "Missing required fields"}), 400

        result = db.missing_persons.insert_one(report_data)
        person_id = str(result.inserted_id)

        # Process face detection
        face_tokens = detect_faces(filepath)
        if face_tokens:
            faceset_token = get_faceset_token()
            if faceset_token and add_face_to_set(face_tokens[0], faceset_token):
                db.missing_persons.update_one(
                    {"_id": result.inserted_id},
                    {"$set": {"face_token": face_tokens[0]}}
                )

        return jsonify({
            "success": True, 
            "message": "Report submitted successfully", 
            "person_id": person_id
        }), 201

    except Exception as e:
        logger.error(f"Report submission error: {str(e)}", exc_info=True)
        if 'filepath' in locals() and os.path.exists(filepath):
            os.remove(filepath)  # Clean up file if exists
        return jsonify({
            "success": False, 
            "message": "Failed to submit report", 
            "error": str(e)
        }), 500

@app.route('/api/missing', methods=['GET'])
@cross_origin()
def get_missing_persons():
    # Check if request comes from admin
    is_admin = False
    token = request.headers.get('x-access-token') or request.args.get('token', '')
    if token:
        try:
            data_t = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
            user   = db.users.find_one({"userid": data_t["userid"]})
            is_admin = user and user.get('role') == 'admin'
        except Exception:
            pass

    def mask_aadhaar(a):
        """Show only last 4 digits: XXXX-XXXX-1234"""
        if not a: return None
        a = str(a).replace('-', '').replace(' ', '')
        return f'XXXX-XXXX-{a[-4:]}' if len(a) >= 4 else 'XXXX-XXXX-XXXX'

    try:
        missing_persons = list(db.missing_persons.find({}))
        formatted_persons = []
        for person in missing_persons:
            raw_aadhaar = person.get('missing_aadhaar')
            contact     = person.get('contactno') or person.get('no', '')
            email       = person.get('email', '')
            reward_amt  = person.get('reward_amount', '')

            fp = {
                'missingid':        str(person.get('_id')),
                'name':             person.get('name'),
                'age':              person.get('age'),
                # Mask aadhaar for non-admin
                'missing_aadhaar':  raw_aadhaar if is_admin else mask_aadhaar(raw_aadhaar),
                'missing_date':     person.get('missingdate'),
                'missing_place':    person.get('missingplace'),
                'characteristics':  person.get('characteristics'),
                'reporter_name':    person.get('reporter_name'),
                # Contact visible to everyone
                'contact_number':   contact,
                'alt_contact':      person.get('alt_contactno', ''),
                'reporter_email':   email,
                'contact_masked':   False,
                'status':           person.get('status', 'missing'),
                'missingphoto':     person.get('photo_path'),
                'latitude':         person.get('latitude'),
                'longitude':        person.get('longitude'),
                # Reward — amount is public (motivation), finder only for admin
                'reward_amount':    reward_amt,
                'reward_status':    person.get('reward_status'),
                'reward_finder_name':  person.get('reward_finder_name') if is_admin else None,
                'reward_finder_phone': person.get('reward_finder_phone') if is_admin else None,
                'reward_allocated_at': str(person.get('reward_allocated_at', '')) if is_admin else None,
                'last_sighting': {
                    'location':  person.get('last_found_at'),
                    'latitude':  person.get('last_sighting_lat'),
                } if person.get('status') == 'sighted' else None,
                # FIR Verification
                'fir_id':      person.get('fir_id'),
                'fir_status':  person.get('fir_status', 'no_fir'),
                'fir_matched_name':  person.get('fir_matched_name') if is_admin else None,
                'fir_matched_place': person.get('fir_matched_place') if is_admin else None,
            }
            formatted_persons.append(fp)

        return jsonify({'success': True, 'missing': formatted_persons}), 200

    except Exception as e:
        logger.error(f'Error fetching missing persons: {e}', exc_info=True)
        return jsonify({'success': False, 'message': 'Failed to fetch missing persons'}), 500


# ── Get single missing person by ID (privacy-aware) ──────────────────────
@app.route('/api/missing/<missing_id>', methods=['GET'])
@cross_origin()
def get_missing_person_by_id(missing_id):
    is_admin = False
    token = request.headers.get('x-access-token') or request.args.get('token', '')
    if token:
        try:
            data_t = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
            user   = db.users.find_one({"userid": data_t["userid"]})
            is_admin = user and user.get('role') == 'admin'
        except Exception:
            pass

    def mask_aadhaar(a):
        if not a: return None
        a = str(a).replace('-','').replace(' ','')
        return f'XXXX-XXXX-{a[-4:]}' if len(a) >= 4 else 'XXXX-XXXX-XXXX'

    try:
        person = db.missing_persons.find_one({"_id": ObjectId(missing_id)})
        if not person:
            return jsonify({"success": False, "message": "Person not found"}), 404
        contact = person.get('contactno') or person.get('no', '')
        result = {
            'missingid':        str(person['_id']),
            'name':             person.get('name'),
            'age':              person.get('age'),
            'missing_aadhaar':  person.get('missing_aadhaar') if is_admin else mask_aadhaar(person.get('missing_aadhaar')),
            'missing_date':     person.get('missingdate'),
            'missing_place':    person.get('missingplace'),
            'characteristics':  person.get('characteristics'),
            'reporter_name':    person.get('reporter_name'),
            'contact_number':   contact,
            'alt_contact':      person.get('alt_contactno', ''),
            'reporter_email':   person.get('email'),
            'contact_masked':   False,
            'status':           person.get('status', 'missing'),
            'missingphoto':     person.get('photo_path'),
            'reward_amount':    person.get('reward_amount'),
            'reward_status':    person.get('reward_status'),
            'reward_finder_name':  person.get('reward_finder_name') if is_admin else None,
            'reward_finder_phone': person.get('reward_finder_phone') if is_admin else None,
            # FIR Verification
            'fir_id':      person.get('fir_id'),
            'fir_status':  person.get('fir_status', 'no_fir'),
            'fir_matched_name':  person.get('fir_matched_name') if is_admin else None,
            'fir_matched_place': person.get('fir_matched_place') if is_admin else None,
        }
        return jsonify({'success': True, 'person': result}), 200
    except Exception as e:
        logger.error(f'get_missing_person_by_id error: {e}')
        return jsonify({'success': False, 'message': 'Invalid ID or server error'}), 500


# ── ADMIN: Allocate reward to a finder ────────────────────────────────────
@app.route('/api/admin/reward/<missing_id>', methods=['POST', 'OPTIONS'])
@cross_origin()
def admin_allocate_reward(missing_id):
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    current_user = None
    token = request.headers.get('x-access-token', '')
    if token:
        try:
            data_t = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403
    try:
        body         = request.get_json()
        finder_name  = body.get('finder_name', '').strip()
        finder_phone = body.get('finder_phone', '').strip()
        if not finder_name:
            return jsonify({'success': False, 'message': 'Finder name is required'}), 400
        db.missing_persons.update_one(
            {"_id": ObjectId(missing_id)},
            {"$set": {
                "reward_status":      "allocated",
                "reward_finder_name": finder_name,
                "reward_finder_phone":finder_phone,
                "reward_allocated_at": datetime.utcnow(),
                "reward_allocated_by": current_user.get('name', 'Admin'),
            }}
        )
        return jsonify({'success': True, 'message': f'Reward allocated to {finder_name}'}), 200
    except Exception as e:
        logger.error(f'admin_allocate_reward error: {e}')
        return jsonify({'success': False, 'message': str(e)}), 500




@app.route("/api/face/search", methods=["POST"])
def face_search():
    try:
        if "image" not in request.files:
            return jsonify({"success": False, "message": "No image uploaded"}), 400

        file = request.files["image"]
        temp_path = save_file(file, "temp")

        if not temp_path:
            return jsonify({"success": False, "message": "Failed to process image"}), 500

        face_tokens = detect_faces(temp_path)
        os.remove(temp_path)  # Clean up temp file

        if not face_tokens:
            return jsonify({"success": False, "message": "No faces detected"}), 400

        results = search_faces(face_tokens[0])
        logger.info(f"Face++ Search API Response: {results}")

        matches = []
        # Process each search result
        for result in results:
            face_token = result["face_token"]
            confidence = result["confidence"]
            
            # Find person with this face token
            person = db.missing_persons.find_one({"face_token": face_token})
            
            if person:
                matches.append({
                    "person_id": str(person["_id"]),
                    "name": person.get("name", "Unknown"),
                    "age": person.get("age", "Unknown"),
                    "confidence": confidence,
                    "photo_path": person.get("photo_path"),
                    "face_token": face_token,
                    "reporter_email": person.get("email"),
                    "contact_number": person.get("contactno"),
                    "missing_since": person.get("missingdate")
                })
                logger.info(f"Found match: {person.get('name')} with confidence {confidence}")

        if not matches:
            return jsonify({"success": False, "message": "No matches found"}), 404

        # Sort matches by confidence
        matches.sort(key=lambda x: x["confidence"], reverse=True)

        return jsonify({
            "success": True, 
            "matches": matches,
            "total_matches": len(matches)
        }), 200

    except Exception as e:
        logger.error(f"Face search error: {str(e)}", exc_info=True)
        if 'temp_path' in locals() and os.path.exists(temp_path):
            os.remove(temp_path)
        return jsonify({"success": False, "message": "Face search failed"}), 500

    
@app.route('/api/search_by_aadhaar', methods=['POST'])
def search_by_aadhaar():
    try:
        data = request.get_json()
        aadhaar_number = data.get('aadhaar_number')
        
        if not aadhaar_number:
            return jsonify({"success": False, "message": "Aadhaar number is required"}), 400
        
        person = db.missing_persons.find_one({
            "missing_aadhaar": {'$regex': f'^{aadhaar_number}$', '$options': 'i'}
        })
        
        if not person:
            return jsonify({
                "success": True,
                "status": "neverlost",
                "message": "No missing person record found"
            }), 200

        status = person.get("status", "missing").lower()
        if status == "active":
            status = "missing"

        has_image = 'photo_path' in person or 'photo_hash' in person
        
        formatted_person = {
            "missingid": str(person.get("_id")),
            "name": person.get("name"),
            "age": person.get("age"),
            "missing_aadhaar": person.get("missing_aadhaar"),
            "missing_date": person.get("missingdate"),
            "missing_place": person.get("missingplace"),
            "last_found_at": person.get("last_found_at"),
            "characteristics": person.get("characteristics"),
            "contact_number": person.get("contactno"),
            "reporter_email": person.get("email"),
            "status": status,
            "has_image": has_image,
            "missingphoto": person.get("photo_path") if has_image else None,
            "latitude": person.get("latitude"),
            "longitude": person.get("longitude")
        }
        
        return jsonify({
            "success": True,
            "status": status,
            "message": "Record found",
            "person": formatted_person,
            "has_image": has_image
        }), 200
            
    except Exception as e:
        logger.error(f"Aadhaar search error: {str(e)}")
        return jsonify({"success": False, "message": "Aadhaar search failed"}), 500

# ==================== IMAGE ROUTES ====================


@app.route('/api/image', methods=['GET'])
@cross_origin()
def get_image():
    try:
        img_path = request.args.get('img')
        if not img_path:
            return jsonify({"success": False, "message": "Image path is required"}), 400
        
        # Ensure the image path is safe
        safe_path = secure_filename(img_path)
        directory = os.path.dirname(img_path)
        
        return send_from_directory(directory, os.path.basename(img_path))
    
    except Exception as e:
        logger.error(f"Error serving image: {str(e)}", exc_info=True)
        return jsonify({"success": False, "message": "Failed to serve image"}), 500


@app.route('/api/image/<person_id>', methods=['GET'])
def get_person_image(person_id):
    try:
        person = db.missing_persons.find_one({"_id": ObjectId(person_id)})
        if not person or 'photo_path' not in person:
            return jsonify({"success": False, "message": "No image available"}), 404

        fixed_photo_path = person['photo_path'].replace("\\", "/")
        image_url = f"http://127.0.0.1:5000/{fixed_photo_path}"

        return jsonify({
            "success": True,
            "image_url": image_url
        }), 200

    except Exception as e:
        logger.error(f"Image fetch error: {str(e)}")
        return jsonify({"success": False, "message": "Failed to fetch image"}), 500

@app.route('/uploads/missing_persons/<filename>')
def serve_missing_person_image(filename):
    return send_from_directory('uploads/missing_persons', filename)

# ==================== SIGHTING ROUTES ====================

@app.route('/api/report_sighting', methods=['POST'])
def report_sighting():
    try:
        # Validate content type
        if not request.is_json:
            return jsonify({
                "success": False,
                "message": "Content-Type must be application/json"
            }), 400

        data = request.get_json()
        app.logger.info(f"Received sighting report: {data}")

        # Validate required fields
        required_fields = {
            'missing_id': {'type': str, 'description': 'Missing person ID'},
            'latitude': {'type': (int, float), 'min': -90, 'max': 90},
            'longitude': {'type': (int, float), 'min': -180, 'max': 180},
            'location': {'type': str, 'min_length': 3, 'max_length': 200},
            'lastseen_person_name': {'type': str, 'min_length': 2, 'max_length': 100},
            'lastseen_person_contact': {'type': str, 'min_length': 5, 'max_length': 100}
        }

        errors = []
        for field, rules in required_fields.items():
            if field not in data:
                errors.append(f"Missing required field: {field}")
                continue

            value = data[field]
            
            # Type validation
            if not isinstance(value, rules['type']):
                type_names = [t.name for t in rules['type']] if isinstance(rules['type'], tuple) else rules['type'].name
                errors.append(f"Field '{field}' must be of type {type_names}")
                continue

            # Numeric range validation
            if isinstance(value, (int, float)):
                if 'min' in rules and value < rules['min']:
                    errors.append(f"Field '{field}' must be >= {rules['min']}")
                if 'max' in rules and value > rules['max']:
                    errors.append(f"Field '{field}' must be <= {rules['max']}")

            # String length validation
            if isinstance(value, str):
                if 'min_length' in rules and len(value) < rules['min_length']:
                    errors.append(f"Field '{field}' must be at least {rules['min_length']} characters")
                if 'max_length' in rules and len(value) > rules['max_length']:
                    errors.append(f"Field '{field}' must be at most {rules['max_length']} characters")

        # Validate contact information format
        if 'lastseen_person_contact' in data:
            contact = data['lastseen_person_contact']
            if not (re.match(r'^[^@]+@[^@]+\.[^@]+$', contact) or re.match(r'^\+?[\d\s-]{8,}$', contact)):
                errors.append("Contact must be a valid email or phone number")

        if errors:
            return jsonify({
                "success": False,
                "message": "Validation failed",
                "errors": errors
            }), 400

        # Validate missing_id format
        try:
            missing_id = ObjectId(data['missing_id'])
        except Exception as e:
            return jsonify({
                "success": False,
                "message": "Invalid ID format"
            }), 400

        # Check if person exists
        person = db.missing_persons.find_one({"_id": missing_id})
        if not person:
            return jsonify({
                "success": False,
                "message": "Person not found"
            }), 404

        # Prepare sighting document
        sighting_data = {
            "missing_person_id": missing_id,
            "missing_person_name": person.get('name', 'Unknown'),
            "lastseen_person_name": data['lastseen_person_name'],
            "lastseen_person_contact": data['lastseen_person_contact'],
            "coordinates": {
                "coordinates": [float(data['longitude']), float(data['latitude'])]
            },
            "location": data['location'],
            "details": data.get('details', ''),
            "timestamp": datetime.utcnow(),
            "status": "reported"
        }

        # Insert sighting
        result = db.sightings.insert_one(sighting_data)
        sighting_id = result.inserted_id

        # Update missing person record
        update_data = {
            "$set": {
                "status": "sighted",
                "last_found_at": data['location'],
                "last_sighting_coordinates": {
                    "type": "Point",
                    "coordinates": [float(data['longitude']), float(data['latitude'])]
                },
                "last_sighting_details": data.get('details', ''),
                "last_seen_by": {
                    "name": data['lastseen_person_name'],
                    "contact": data['lastseen_person_contact']
                },
                "last_updated": datetime.utcnow()
            },
            "$push": {
                "sighting_history": {
                    "$each": [{
                        "sighting_id": sighting_id,
                        "timestamp": datetime.utcnow(),
                        "location": data['location'],
                        "reported_by": data['lastseen_person_name'],
                        "coordinates": [float(data['longitude']), float(data['latitude'])],
                        "details": data.get('details', '')
                    }],
                    "$position": 0
                }
            }
        }

        db.missing_persons.update_one({"_id": missing_id}, update_data)

        # ── Auto-notify reporter via WhatsApp ─────────────────────────────
        reporter_phone = person.get('contactno') or person.get('no', '')
        whatsapp_sent = False
        if reporter_phone:
            try:
                wa_msg = (
                    f"🚨 *TraceX Alert — Sighting Reported!*\n\n"
                    f"Hello, someone has reported seeing *{person.get('name', 'your missing person')}*.\n\n"
                    f"📍 *Location:* {data['location']}\n"
                    f"👤 *Reported by:* {data['lastseen_person_name']}\n"
                    f"🕐 *Time:* {datetime.utcnow().strftime('%d %b %Y, %H:%M')} UTC\n"
                    f"📝 *Details:* {data.get('details', 'No details provided')}\n\n"
                    f"Please contact the reporter at: {data['lastseen_person_contact']}\n"
                    f"Login to TraceX for full details."
                )
                # Format phone for WhatsApp link
                phone_clean = re.sub(r'\D', '', reporter_phone)
                if not phone_clean.startswith('91') and len(phone_clean) == 10:
                    phone_clean = '91' + phone_clean
                wa_url = f"https://api.whatsapp.com/send?phone={phone_clean}&text={requests.utils.quote(wa_msg)}"
                db.sightings.update_one({"_id": sighting_id}, {"$set": {"whatsapp_url": wa_url}})
                whatsapp_sent = True
            except Exception as we:
                app.logger.warning(f"WhatsApp notification prep failed: {we}")

        return jsonify({
            "success": True,
            "message": "Sighting reported successfully",
            "sighting_id": str(sighting_id),
            "reporter_notified": whatsapp_sent,
        }), 200

    except Exception as e:
        app.logger.error(f"Error in report_sighting: {str(e)}")
        return jsonify({
            "success": False,
            "message": "Internal server error"
        }), 500


# ── ADMIN: Mark missing person as Found ───────────────────────────────────
@app.route('/api/admin/mark_found/<missing_id>', methods=['POST', 'OPTIONS'])
@cross_origin()
def admin_mark_found(missing_id):
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    token = request.headers.get('x-access-token', '')
    try:
        data_t = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        user   = db.users.find_one({"userid": data_t["userid"]})
    except Exception:
        return jsonify({'success': False, 'message': 'Unauthorized'}), 401
    if not user or user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin only'}), 403
    try:
        body = request.get_json() or {}
        db.missing_persons.update_one(
            {"_id": ObjectId(missing_id)},
            {"$set": {
                "status": "found",
                "found_at": datetime.utcnow(),
                "found_by_admin": user.get('name', 'Admin'),
                "found_notes": body.get("notes", ""),
            }}
        )
        return jsonify({'success': True, 'message': 'Marked as found'}), 200
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@app.route('/api/sightings/<missing_id>', methods=['GET'])

def get_sightings(missing_id):
    try:
        # Validate missing_id format
        try:
            missing_id = ObjectId(missing_id)
        except Exception as e:
            return jsonify({
                "success": False,
                "message": "Invalid ID format"
            }), 400

        # Find all sightings for this missing person
        sightings = list(db.sightings.find(
            {"missing_person_id": missing_id},
            {"_id": 1, "timestamp": 1, "location": 1, "details": 1, 
             "lastseen_person_name": 1, "lastseen_person_contact": 1,
             "coordinates": 1}
        ).sort("timestamp", -1))  # Sort by newest first

        # Convert ObjectId to string and format the response
        formatted_sightings = []
        for sighting in sightings:
            formatted = {
                "_id": str(sighting["_id"]),
                "timestamp": sighting["timestamp"].isoformat() if sighting.get("timestamp") else None,
                "location": sighting.get("location", ""),
                "details": sighting.get("details", ""),
                "lastseen_person_name": sighting.get("lastseen_person_name", ""),
                "lastseen_person_contact": sighting.get("lastseen_person_contact", ""),
                "latitude": sighting["coordinates"]["coordinates"][1] if sighting.get("coordinates") else None,
                "longitude": sighting["coordinates"]["coordinates"][0] if sighting.get("coordinates") else None
            }
            formatted_sightings.append(formatted)

        return jsonify({
            "success": True,
            "sightings": formatted_sightings
        }), 200

    except Exception as e:
        app.logger.error(f"Error in get_sightings: {str(e)}")
        return jsonify({
            "success": False,
            "message": "Internal server error"
        }), 500

# ==================== ADMIN HELPER ====================

def admin_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization')
        if not token:
            return jsonify({"success": False, "message": "Token missing"}), 401
        try:
            data = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data["userid"]})
            if not current_user:
                return jsonify({"success": False, "message": "Invalid token"}), 401
            if current_user.get("role") != "admin":
                return jsonify({"success": False, "message": "Admin access required"}), 403
        except Exception as e:
            return jsonify({"success": False, "message": "Token invalid", "error": str(e)}), 401
        return f(current_user, *args, **kwargs)
    return decorated


# ==================== SUSPECT ROUTES (REDESIGNED) ====================

# ── PUBLIC: View active suspects ──────────────────────────────────────────
@app.route('/api/suspects', methods=['GET'])
@cross_origin()
def get_suspects():
    """Public: get all active suspects only."""
    try:
        suspects = list(db.suspects.find({"status": "active"}).sort('created_at', -1))
        result = []
        for s in suspects:
            result.append({
                'suspect_id':        str(s['_id']),
                'name':              s.get('name', 'Unknown'),
                'description':       s.get('description', ''),
                'appearance':        s.get('appearance', ''),
                'clothing':          s.get('clothing', ''),
                'crime_type':        s.get('crime_type', ''),
                'last_known_location': s.get('last_known_location', ''),
                'photo_path':        s.get('photo_path', ''),
                'status':            'active',
                'added_at':          s['created_at'].isoformat() if s.get('created_at') else None
            })
        return jsonify({'success': True, 'suspects': result}), 200
    except Exception as e:
        logger.error(f'get_suspects error: {e}')
        return jsonify({'success': False, 'message': 'Failed to fetch suspects'}), 500


# ── PUBLIC: View suspect history (released, visible max 90 days) ──────────
@app.route('/api/suspects/history', methods=['GET'])
@cross_origin()
def get_suspect_history():
    """Public: get released suspects within 90-day window."""
    try:
        cutoff = datetime.utcnow() - timedelta(days=90)
        suspects = list(db.suspects.find({
            "status": "history",
            "released_at": {"$gte": cutoff}
        }).sort('released_at', -1))
        result = []
        for s in suspects:
            released = s.get('released_at')
            days_since = (datetime.utcnow() - released).days if released else 0
            days_left  = max(0, 90 - days_since)
            result.append({
                'suspect_id':        str(s['_id']),
                'name':              s.get('name', 'Unknown'),
                'description':       s.get('description', ''),
                'appearance':        s.get('appearance', ''),
                'crime_type':        s.get('crime_type', ''),
                'punishment':        s.get('punishment', ''),
                'released_at':       released.isoformat() if released else None,
                'days_left_visible': days_left,
                'photo_path':        s.get('photo_path', ''),
                'status':            'history'
            })
        return jsonify({'success': True, 'history': result}), 200
    except Exception as e:
        logger.error(f'get_suspect_history error: {e}')
        return jsonify({'success': False, 'message': 'Failed to fetch history'}), 500



# ── PUBLIC: Image-based suspect face search (DeepFace Facenet512) ─────────
@app.route('/api/suspect/face_search', methods=['POST', 'OPTIONS'])
@cross_origin()
def suspect_face_search():
    """
    Upload an image → DeepFace extracts face embedding →
    compare against pre-stored embeddings → return ranked suspects.
    Fast because embeddings are pre-computed and stored in MongoDB.
    """
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    try:
        if 'image' not in request.files:
            return jsonify({'success': False, 'message': 'No image uploaded'}), 400

        img_bytes = request.files['image'].read()
        if not img_bytes:
            return jsonify({'success': False, 'message': 'Empty image'}), 400

        # 1. Extract embedding from uploaded image
        from face_search import extract_embedding_from_bytes, search_suspects_by_image
        query_emb = extract_embedding_from_bytes(img_bytes)
        if query_emb is None:
            return jsonify({
                'success': False,
                'message': 'Could not extract face from image. Please upload a clear, well-lit photo.'
            }), 400

        # 2. Fetch only suspects that HAVE stored embeddings (fast query)
        suspects_raw = list(db.suspects.find(
            {'status': 'active', 'face_embedding': {'$exists': True}},
            {'name':1,'crime_type':1,'description':1,'last_known_location':1,
             'photo_path':1,'status':1,'created_at':1,'face_embedding':1}
        ))

        no_emb_count = db.suspects.count_documents({'status':'active','face_embedding':{'$exists':False}})

        if not suspects_raw:
            return jsonify({
                'success': True,
                'suspects': [],
                'total': 0,
                'message': 'No suspects with stored face data yet. Add suspects first.',
                'search_type': 'face_embedding'
            }), 200

        # 3. Fast cosine similarity — milliseconds
        results = search_suspects_by_image(query_emb, suspects_raw, top_k=10, threshold=0.30)

        # Warn if some suspects lack embeddings
        note = ''
        if no_emb_count > 0:
            note = f'{no_emb_count} older suspect(s) without face data were skipped.'

        return jsonify({
            'success':     True,
            'suspects':    results,
            'total':       len(results),
            'search_type': 'face_embedding',
            'note':        note
        }), 200

    except Exception as e:
        logger.error(f'suspect_face_search error: {e}', exc_info=True)
        return jsonify({'success': False, 'message': 'Face search failed. Please try again.'}), 500


# ── PUBLIC: CLIP Semantic Suspect Search ─────────────────────────────────────
@app.route('/api/search_suspect', methods=['POST'])
@cross_origin()
def search_suspect_by_description():
    """Public: AI-powered semantic search using local CLIP embeddings."""
    try:
        data  = request.get_json()
        query = (data.get('keyword') or data.get('query') or '').strip()
        if not query:
            return jsonify({'success': False, 'message': 'Search query is required'}), 400

        # Fetch all active suspects
        suspects_raw = list(db.suspects.find({'status': 'active'}).sort('created_at', -1))
        if not suspects_raw:
            return jsonify({'success': True, 'suspects': [], 'total': 0,
                            'ai_powered': True,
                            'ai_summary': 'No active suspects in the database yet.'}), 200

        # Run CLIP semantic search with automatic query refinement
        from clip_search import semantic_search, refine_query
        refined_caption, _ = refine_query(query)
        results = semantic_search(query, suspects_raw, top_k=20, threshold=0.10)

        ai_powered = any(r.get('ai_powered', False) for r in results) if results else False
        summary = (
            f"🤖 AI found {len(results)} suspect(s) for: \"{query}\""
            if ai_powered
            else f"🔍 Text search found {len(results)} suspect(s)."
        )

        return jsonify({
            'success':         True,
            'suspects':        results,
            'total':           len(results),
            'ai_powered':      ai_powered,
            'ai_summary':      summary,
            'query':           query,
            'refined_query':   refined_caption[:200],   # show user what was searched
        }), 200

    except Exception as e:
        logger.error(f'search_suspect error: {e}', exc_info=True)
        return jsonify({'success': False, 'message': 'Search failed. Please try again.'}), 500


# ── PUBLIC: File complaint ────────────────────────────────────────────────
@app.route('/api/file_complaint', methods=['POST', 'OPTIONS'])
@cross_origin()
def file_complaint():
    """Public: file a formal complaint."""
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    try:
        data = request.get_json()
        required = ['complainant_name', 'complainant_phone', 'complaint_details', 'incident_location']
        if not all(f in data and data[f] for f in required):
            return jsonify({'success': False, 'message': 'All required fields must be filled'}), 400

        complaint_doc = {
            'complainant_name':  data['complainant_name'],
            'complainant_phone': data['complainant_phone'],
            'complainant_email': data.get('complainant_email', ''),
            'missing_id':        data.get('missing_id', ''),
            'suspect_id':        data.get('suspect_id', ''),
            'complaint_details': data['complaint_details'],
            'incident_location': data['incident_location'],
            'incident_date':     data.get('incident_date', ''),
            'status':            'filed',
            'filed_at':          datetime.utcnow(),
            'authority_notes':   ''
        }
        result  = db.complaints.insert_one(complaint_doc)
        ref_no  = f"TRX-{str(result.inserted_id)[-6:].upper()}"
        return jsonify({
            'success':      True,
            'message':      f'Complaint filed! Reference: {ref_no}',
            'complaint_id': str(result.inserted_id),
            'reference_no': ref_no
        }), 201
    except Exception as e:
        logger.error(f'file_complaint error: {e}', exc_info=True)
        return jsonify({'success': False, 'message': 'Failed to file complaint'}), 500


# ── ADMIN: Add a new suspect ──────────────────────────────────────────────
@app.route('/api/admin/suspects', methods=['POST', 'OPTIONS'])
@cross_origin()
def admin_add_suspect():
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403

    try:
        name          = request.form.get('name', '').strip()
        description   = request.form.get('description', '').strip()
        appearance    = request.form.get('appearance', '').strip()
        clothing      = request.form.get('clothing', '').strip()
        crime_type    = request.form.get('crime_type', '').strip()
        crime_details = request.form.get('crime_details', '').strip()
        last_location = request.form.get('last_known_location', '').strip()
        case_ref      = request.form.get('case_reference', '').strip()

        if not name or not description:
            return jsonify({'success': False, 'message': 'Name and description are required'}), 400

        photo_path = None
        face_token = None
        if 'suspect_photo' in request.files:
            file = request.files['suspect_photo']
            if file and file.filename.strip():
                photo_path = save_file(file, 'suspects')
                if photo_path:
                    tokens = detect_faces(photo_path)
                    if tokens:
                        face_token = tokens[0]

        suspect_doc = {
            'name':               name,
            'description':        description,
            'appearance':         appearance,
            'clothing':           clothing,
            'crime_type':         crime_type,
            'crime_details':      crime_details,
            'last_known_location':last_location,
            'case_reference':     case_ref,
            'photo_path':         photo_path,
            'face_token':         face_token,
            'status':             'active',
            'added_by':           current_user.get('userid'),
            'created_at':         datetime.utcnow(),
            'released_at':        None,
            'punishment':         None,
            'reactivate_count':   0
        }
        result = db.suspects.insert_one(suspect_doc)

        # Compute and store face embedding for fast image search later
        if photo_path and os.path.exists(photo_path):
            try:
                from face_search import extract_embedding
                emb = extract_embedding(photo_path)
                if emb:
                    db.suspects.update_one(
                        {'_id': result.inserted_id},
                        {'$set': {'face_embedding': emb}}
                    )
                    logger.info(f"Face embedding stored for '{name}'")
            except Exception as emb_err:
                logger.warning(f"Face embedding skipped for '{name}': {emb_err}")

        return jsonify({
            'success': True,
            'message': f'Suspect "{name}" added to active list.',
            'suspect_id': str(result.inserted_id)
        }), 201
    except Exception as e:
        logger.error(f'admin_add_suspect error: {e}', exc_info=True)
        return jsonify({'success': False, 'message': 'Failed to add suspect'}), 500


# ── ADMIN: Remove / permanently delete a suspect ─────────────────────────
@app.route('/api/admin/suspects/<suspect_id>', methods=['DELETE', 'OPTIONS'])
@cross_origin()
def admin_delete_suspect(suspect_id):
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403
    try:
        result = db.suspects.delete_one({"_id": ObjectId(suspect_id)})
        if result.deleted_count == 0:
            return jsonify({'success': False, 'message': 'Suspect not found'}), 404
        return jsonify({'success': True, 'message': 'Suspect permanently removed.'}), 200
    except Exception as e:
        logger.error(f'admin_delete_suspect error: {e}')
        return jsonify({'success': False, 'message': 'Failed to delete suspect'}), 500


# ── ADMIN: Mark suspect as released → move to history ────────────────────
@app.route('/api/admin/suspects/<suspect_id>/release', methods=['POST', 'OPTIONS'])
@cross_origin()
def admin_release_suspect(suspect_id):
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403
    try:
        data = request.get_json()
        punishment = data.get('punishment', '').strip()
        db.suspects.update_one(
            {"_id": ObjectId(suspect_id)},
            {"$set": {
                "status":      "history",
                "released_at": datetime.utcnow(),
                "punishment":  punishment
            }}
        )
        return jsonify({
            'success': True,
            'message': 'Suspect moved to history. Will be hidden from public in 90 days.'
        }), 200
    except Exception as e:
        logger.error(f'admin_release_suspect error: {e}')
        return jsonify({'success': False, 'message': 'Failed to update status'}), 500


# ── ADMIN: Reactivate a history suspect back to active ───────────────────
@app.route('/api/admin/suspects/<suspect_id>/reactivate', methods=['POST', 'OPTIONS'])
@cross_origin()
def admin_reactivate_suspect(suspect_id):
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403
    try:
        suspect = db.suspects.find_one({"_id": ObjectId(suspect_id)})
        if not suspect:
            return jsonify({'success': False, 'message': 'Suspect not found'}), 404

        cutoff = datetime.utcnow() - timedelta(days=90)
        if suspect.get('released_at') and suspect['released_at'] < cutoff:
            return jsonify({
                'success': False,
                'message': 'Cannot reactivate — 90-day window has expired. Use Add Suspect instead.'
            }), 400

        db.suspects.update_one(
            {"_id": ObjectId(suspect_id)},
            {"$set": {
                "status":      "active",
                "released_at": None,
                "punishment":  None
            }, "$inc": {"reactivate_count": 1}}
        )
        return jsonify({'success': True, 'message': 'Suspect reactivated to active list.'}), 200
    except Exception as e:
        logger.error(f'admin_reactivate_suspect error: {e}')
        return jsonify({'success': False, 'message': 'Failed to reactivate suspect'}), 500


# ── ADMIN: Get ALL suspects including full history & archived ─────────────
@app.route('/api/admin/suspects', methods=['GET'])
@cross_origin()
def admin_get_all_suspects():
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403
    try:
        status_filter = request.args.get('status', None)
        query = {}
        if status_filter:
            query['status'] = status_filter

        suspects = list(db.suspects.find(query).sort('created_at', -1))
        result = []
        for s in suspects:
            released = s.get('released_at')
            days_since = (datetime.utcnow() - released).days if released else None
            days_left  = max(0, 90 - days_since) if days_since is not None else None
            can_reactivate = (days_left is not None and days_left > 0) if s.get('status') == 'history' else False

            result.append({
                'suspect_id':          str(s['_id']),
                'name':                s.get('name', 'Unknown'),
                'description':         s.get('description', ''),
                'appearance':          s.get('appearance', ''),
                'clothing':            s.get('clothing', ''),
                'crime_type':          s.get('crime_type', ''),
                'crime_details':       s.get('crime_details', ''),
                'last_known_location': s.get('last_known_location', ''),
                'case_reference':      s.get('case_reference', ''),
                'photo_path':          s.get('photo_path', ''),
                'status':              s.get('status', 'active'),
                'punishment':          s.get('punishment', ''),
                'released_at':         released.isoformat() if released else None,
                'days_left_visible':   days_left,
                'can_reactivate':      can_reactivate,
                'reactivate_count':    s.get('reactivate_count', 0),
                'created_at':          s['created_at'].isoformat() if s.get('created_at') else None
            })
        return jsonify({'success': True, 'suspects': result, 'total': len(result)}), 200
    except Exception as e:
        logger.error(f'admin_get_all_suspects error: {e}')
        return jsonify({'success': False, 'message': 'Failed to fetch suspects'}), 500


# ── ADMIN: Get complaints (active OR archived) ───────────────────────────
@app.route('/api/admin/complaints', methods=['GET'])
@cross_origin()
def admin_get_complaints():
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403
    try:
        view = request.args.get('view', 'active')   # 'active' | 'archived'
        if view == 'archived':
            query = {'archived': True}
        else:
            query = {'archived': {'$ne': True}}      # default: hide archived

        complaints = list(db.complaints.find(query).sort('filed_at', -1))
        result = []
        for c in complaints:
            result.append({
                'complaint_id':      str(c['_id']),
                'reference_no':      f"TRX-{str(c['_id'])[-6:].upper()}",
                'complainant_name':  c.get('complainant_name', ''),
                'complainant_phone': c.get('complainant_phone', ''),
                'complainant_email': c.get('complainant_email', ''),
                'missing_id':        c.get('missing_id', ''),
                'suspect_id':        c.get('suspect_id', ''),
                'complaint_details': c.get('complaint_details', ''),
                'incident_location': c.get('incident_location', ''),
                'incident_date':     c.get('incident_date', ''),
                'status':            c.get('status', 'filed'),
                'authority_notes':   c.get('authority_notes', ''),
                'archived':          c.get('archived', False),
                'filed_at':          c['filed_at'].isoformat() if c.get('filed_at') else None
            })
        return jsonify({'success': True, 'complaints': result}), 200
    except Exception as e:
        logger.error(f'admin_get_complaints error: {e}')
        return jsonify({'success': False, 'message': 'Failed to fetch complaints'}), 500


# ── ADMIN: Update complaint status / archive / unarchive ─────────────────
@app.route('/api/admin/complaints/<complaint_id>', methods=['PUT', 'OPTIONS'])
@cross_origin()
def admin_update_complaint(complaint_id):
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403
    try:
        data   = request.get_json()
        action = data.get('action')          # 'archive' | 'unarchive' | None (status update)

        if action == 'archive':
            db.complaints.update_one(
                {"_id": ObjectId(complaint_id)},
                {"$set": {"archived": True, "archived_at": datetime.utcnow()}}
            )
            return jsonify({'success': True, 'message': 'Complaint archived.'}), 200

        elif action == 'unarchive':
            db.complaints.update_one(
                {"_id": ObjectId(complaint_id)},
                {"$set": {"archived": False}, "$unset": {"archived_at": ""}}
            )
            return jsonify({'success': True, 'message': 'Complaint restored.'}), 200

        else:   # regular status update
            db.complaints.update_one(
                {"_id": ObjectId(complaint_id)},
                {"$set": {
                    "status":          data.get('status', 'filed'),
                    "authority_notes": data.get('authority_notes', '')
                }}
            )
            return jsonify({'success': True, 'message': 'Complaint updated.'}), 200

    except Exception as e:
        logger.error(f'admin_update_complaint error: {e}')
        return jsonify({'success': False, 'message': 'Failed to update complaint'}), 500


# ── ADMIN: Permanently delete complaint ───────────────────────────────────
@app.route('/api/admin/complaints/<complaint_id>', methods=['DELETE', 'OPTIONS'])
@cross_origin()
def admin_delete_complaint(complaint_id):
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403
    try:
        result = db.complaints.delete_one({"_id": ObjectId(complaint_id)})
        if result.deleted_count == 0:
            return jsonify({'success': False, 'message': 'Complaint not found'}), 404
        logger.info(f'Complaint {complaint_id} permanently deleted by admin {current_user.get("name")}')
        return jsonify({'success': True, 'message': 'Complaint permanently deleted.'}), 200
    except Exception as e:
        logger.error(f'admin_delete_complaint error: {e}')
        return jsonify({'success': False, 'message': 'Failed to delete complaint'}), 500


# ── ADMIN: Notify Reporter (Email + WhatsApp) ─────────────────────────────
@app.route('/api/admin/notify_reporter', methods=['POST', 'OPTIONS'])
@cross_origin()
def admin_notify_reporter():
    """
    Send a notification to the person who filed a complaint or missing report.
    - method='email'    → sends via Gmail SMTP
    - method='whatsapp' → returns a wa.me deep-link (admin clicks it to open WhatsApp Web)
    """
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200

    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403

    try:
        body          = request.get_json()
        notify_method = body.get('method', 'email')      # 'email' | 'whatsapp'
        recipient_email   = body.get('email', '').strip()
        recipient_phone   = body.get('phone', '').strip()
        subject       = body.get('subject', 'Update from TraceX').strip()
        message_body  = body.get('message', '').strip()
        ref_no        = body.get('reference_no', '')

        if not message_body:
            return jsonify({'success': False, 'message': 'Message body is required'}), 400

        # ── EMAIL ──────────────────────────────────────────────────────────
        if notify_method == 'email':
            if not recipient_email:
                return jsonify({'success': False, 'message': 'Recipient email is required'}), 400

            import smtplib
            from email.mime.multipart import MIMEMultipart
            from email.mime.text import MIMEText

            GMAIL_USER = os.environ.get('TRACEX_GMAIL_USER', '')
            GMAIL_PASS = os.environ.get('TRACEX_GMAIL_PASS', '')

            if not GMAIL_USER or not GMAIL_PASS:
                return jsonify({
                    'success': False,
                    'message': 'Email not configured on server. Set TRACEX_GMAIL_USER and TRACEX_GMAIL_PASS env variables.'
                }), 500

            html_body = f"""
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
              <div style="background:linear-gradient(135deg,#6366F1,#A294F9);padding:20px;border-radius:12px 12px 0 0;text-align:center;">
                <h1 style="color:white;margin:0;font-size:24px;">🔍 TraceX Update</h1>
                <p style="color:rgba(255,255,255,0.8);margin:4px 0 0;">Official Notification</p>
              </div>
              <div style="background:#f9f9f9;padding:24px;border-radius:0 0 12px 12px;border:1px solid #e5e7eb;">
                {f'<p style="color:#6b7280;font-size:12px;margin-bottom:16px;">Reference: <strong>{ref_no}</strong></p>' if ref_no else ''}
                <div style="background:white;border-left:4px solid #6366F1;padding:16px;border-radius:8px;margin-bottom:16px;">
                  <p style="margin:0;color:#374151;line-height:1.6;">{message_body.replace(chr(10), '<br>')}</p>
                </div>
                <p style="color:#9ca3af;font-size:11px;text-align:center;margin-top:20px;">
                  This is an official message from TraceX — Government Missing Persons & Suspect Registry.
                  Do not reply to this email.
                </p>
              </div>
            </div>
            """

            msg = MIMEMultipart('alternative')
            msg['Subject'] = f"[TraceX] {subject}"
            msg['From']    = f"TraceX Notifications <{GMAIL_USER}>"
            msg['To']      = recipient_email
            msg.attach(MIMEText(html_body, 'html'))

            with smtplib.SMTP_SSL('smtp.gmail.com', 465) as smtp:
                smtp.login(GMAIL_USER, GMAIL_PASS)
                smtp.sendmail(GMAIL_USER, recipient_email, msg.as_string())

            logger.info(f"Email sent to {recipient_email} by admin {current_user.get('name')}")
            return jsonify({
                'success': True,
                'message': f'Email sent successfully to {recipient_email}',
                'method': 'email'
            }), 200

        # ── WHATSAPP via Twilio (direct send — no redirect) ───────────────
        elif notify_method == 'whatsapp':
            if not recipient_phone:
                return jsonify({'success': False, 'message': 'Recipient phone is required'}), 400

            TWILIO_SID   = os.environ.get('TWILIO_ACCOUNT_SID', '')
            TWILIO_TOKEN = os.environ.get('TWILIO_AUTH_TOKEN', '')
            TWILIO_FROM  = os.environ.get('TWILIO_WHATSAPP_FROM', 'whatsapp:+14155238886')

            if not TWILIO_SID or not TWILIO_TOKEN:
                return jsonify({
                    'success': False,
                    'message': (
                        'WhatsApp (direct) not configured yet.\n'
                        'Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and '
                        'TWILIO_WHATSAPP_FROM to your .env file.\n'
                        'Sign up free at twilio.com'
                    )
                }), 500

            from twilio.rest import Client as TwilioClient

            # Normalise phone number → E.164 with country code
            phone = recipient_phone.replace(' ', '').replace('-', '').replace('+', '')
            if not phone.startswith('91') and len(phone) == 10:
                phone = '91' + phone          # assume India (+91)
            to_whatsapp = f'whatsapp:+{phone}'

            # Build message text
            full_message = message_body
            if ref_no:
                full_message = f"[TraceX Ref: {ref_no}]\n\n{message_body}"

            client = TwilioClient(TWILIO_SID, TWILIO_TOKEN)
            msg = client.messages.create(
                from_=TWILIO_FROM,
                to=to_whatsapp,
                body=full_message
            )

            logger.info(
                f"WhatsApp sent to {to_whatsapp} | SID: {msg.sid} "
                f"| by admin {current_user.get('name')}"
            )
            return jsonify({
                'success': True,
                'method':  'whatsapp',
                'message': f'✅ WhatsApp message sent directly to {recipient_phone} (no redirect!)',
                'sid':     msg.sid,
            }), 200

        else:
            return jsonify({'success': False, 'message': 'Invalid method. Use email or whatsapp.'}), 400

    except Exception as e:
        logger.error(f'admin_notify_reporter error: {e}', exc_info=True)
        # Friendly error for common Twilio issues
        err = str(e)
        if 'Authentication' in err or '20003' in err:
            return jsonify({'success': False, 'message': 'Twilio authentication failed. Check your Account SID and Auth Token.'}), 500
        if '63007' in err or 'not a valid WhatsApp' in err:
            return jsonify({'success': False, 'message': 'Recipient has not joined the Twilio WhatsApp sandbox. Ask them to send the join message first.'}), 400
        if 'SMTPAuthenticationError' in err:
            return jsonify({'success': False, 'message': 'Gmail authentication failed. Check TRACEX_GMAIL_USER and TRACEX_GMAIL_PASS.'}), 500
        return jsonify({'success': False, 'message': f'Notification failed: {err}'}), 500


# ── ADMIN: Analytics Dashboard ────────────────────────────────────────────
@app.route('/api/admin/analytics', methods=['GET'])
@cross_origin()
def admin_analytics():
    current_user = None
    token = request.headers.get('Authorization')
    if token:
        try:
            data_t = jwt.decode(token.split()[1], SECRET_KEY, algorithms=["HS256"])
            current_user = db.users.find_one({"userid": data_t["userid"]})
        except Exception:
            pass
    if not current_user or current_user.get('role') != 'admin':
        return jsonify({'success': False, 'message': 'Admin access required'}), 403

    try:
        from datetime import timedelta
        now   = datetime.utcnow()
        day7  = now - timedelta(days=7)
        day30 = now - timedelta(days=30)

        # ── Core Counts ───────────────────────────────────────────────────
        stats = {
            "missing": {
                "total":   db.missing_persons.count_documents({}),
                "missing": db.missing_persons.count_documents({"status": "missing"}),
                "sighted": db.missing_persons.count_documents({"status": "sighted"}),
                "found":   db.missing_persons.count_documents({"status": {"$in": ["found","resolved"]}}),
                "new_7d":  db.missing_persons.count_documents({"created_at": {"$gte": day7}}),
                "new_30d": db.missing_persons.count_documents({"created_at": {"$gte": day30}}),
            },
            "suspects": {
                "total":   db.suspects.count_documents({}),
                "active":  db.suspects.count_documents({"status": "active"}),
                "history": db.suspects.count_documents({"status": "history"}),
                "new_7d":  db.suspects.count_documents({"created_at": {"$gte": day7}}),
            },
            "complaints": {
                "total":    db.complaints.count_documents({}),
                "filed":    db.complaints.count_documents({"status": "filed"}),
                "reviewed": db.complaints.count_documents({"status": "reviewed"}),
                "resolved": db.complaints.count_documents({"status": "resolved"}),
                "rejected": db.complaints.count_documents({"status": "rejected"}),
                "new_7d":   db.complaints.count_documents({"filed_at": {"$gte": day7}}),
            },
            "users": {
                "total":  db.users.count_documents({"role": {"$ne": "admin"}}),
                "admins": db.users.count_documents({"role": "admin"}),
                "new_7d": db.users.count_documents({"role": {"$ne":"admin"}, "created_at": {"$gte": day7}}),
            }
        }

        # ── 30-Day Daily Trend data ────────────────────────────────────────
        trend = []
        for i in range(29, -1, -1):
            day_start = now - timedelta(days=i+1)
            day_end   = now - timedelta(days=i)
            label     = (now - timedelta(days=i)).strftime("%d %b")
            trend.append({
                "date":       label,
                "missing":    db.missing_persons.count_documents({"created_at": {"$gte": day_start, "$lt": day_end}}),
                "complaints": db.complaints.count_documents({"filed_at":  {"$gte": day_start, "$lt": day_end}}),
                "suspects":   db.suspects.count_documents({"created_at":  {"$gte": day_start, "$lt": day_end}}),
                "users":      db.users.count_documents({"created_at":     {"$gte": day_start, "$lt": day_end}}),
            })

        # ── Complaint status pie data ─────────────────────────────────────
        complaint_pie = [
            {"name": "Filed",    "value": stats["complaints"]["filed"],    "color": "#6366F1"},
            {"name": "Reviewed", "value": stats["complaints"]["reviewed"], "color": "#F59E0B"},
            {"name": "Resolved", "value": stats["complaints"]["resolved"], "color": "#10B981"},
            {"name": "Rejected", "value": stats["complaints"]["rejected"], "color": "#EF4444"},
        ]

        # ── Missing status pie data ───────────────────────────────────────
        missing_pie = [
            {"name": "Missing", "value": stats["missing"]["missing"], "color": "#EF4444"},
            {"name": "Sighted", "value": stats["missing"]["sighted"], "color": "#F59E0B"},
            {"name": "Found",   "value": stats["missing"]["found"],   "color": "#10B981"},
        ]

        # ── Recent Activity ───────────────────────────────────────────────
        recent_missing = []
        for p in db.missing_persons.find({}, {"name":1,"status":1,"created_at":1,"missingplace":1}).sort("created_at",-1).limit(8):
            recent_missing.append({
                "id": str(p["_id"]), "name": p.get("name","Unknown"),
                "status": p.get("status","missing"), "place": p.get("missingplace",""),
                "date": p["created_at"].isoformat() if p.get("created_at") else None
            })

        recent_complaints = []
        for c in db.complaints.find({}, {"complainant_name":1,"status":1,"filed_at":1,"incident_location":1}).sort("filed_at",-1).limit(8):
            cid = str(c["_id"])
            recent_complaints.append({
                "id": cid, "ref": f"TRX-{cid[-6:].upper()}",
                "name": c.get("complainant_name","Unknown"), "status": c.get("status","filed"),
                "location": c.get("incident_location",""),
                "date": c["filed_at"].isoformat() if c.get("filed_at") else None
            })

        recent_suspects = []
        for s in db.suspects.find({}, {"name":1,"status":1,"created_at":1,"crime_type":1}).sort("created_at",-1).limit(8):
            recent_suspects.append({
                "id": str(s["_id"]), "name": s.get("name","Unknown"),
                "status": s.get("status","active"), "crime_type": s.get("crime_type",""),
                "date": s["created_at"].isoformat() if s.get("created_at") else None
            })

        return jsonify({
            "success": True,
            "stats":  stats,
            "trend":  trend,
            "charts": {
                "complaint_pie": complaint_pie,
                "missing_pie":   missing_pie,
            },
            "recent": {
                "missing":    recent_missing,
                "complaints": recent_complaints,
                "suspects":   recent_suspects
            }
        }), 200

    except Exception as e:
        logger.error(f"admin_analytics error: {e}", exc_info=True)
        return jsonify({"success": False, "message": "Failed to load analytics"}), 500


@app.route('/uploads/suspects/<filename>')
def serve_suspect_image_v2(filename):
    return send_from_directory('uploads/suspects', filename)


# ── TraceX Intelligent Chatbot (Gemini AI) ────────────────────────────────
TRACEX_SYSTEM_PROMPT = """
You are the official TraceX AI Assistant — a helpful, intelligent, and multilingual chatbot
for the TraceX Government Missing Persons & Suspect Registry System.

ABOUT TRACEX:
TraceX is an AI-powered web application that helps locate missing persons and manage suspect records.
It is used by both the public (citizens) and government authorities (admins).

KEY FEATURES YOU KNOW ABOUT:
1. REPORT MISSING PERSON: Go to "Report" menu → fill name, age, last seen location → upload photo (mandatory) → enter Aadhaar number → submit → get Case ID instantly.
2. SEARCH MISSING PERSONS: Go to "Search" → choose Text Search (describe person) or Face Search (upload photo → AI matches using DeepFace Facenet512).
3. SUSPECT PORTAL: Go to "Suspects" → browse suspects → use AI Text Search (describe suspect using CLIP AI) or Face Photo Search.
4. FILE COMPLAINT: Go to "Suspects" → "File Complaint" tab → fill details → submit → get Reference Number (TRX-XXXXXX) → admin reviews and contacts you via Email or WhatsApp.
5. MISSING PERSON MAP: Go to "Map" → see all sighting locations on interactive map → click pins for details.
6. MISSING PERSONS PAGE: Go to "Missing" → browse all cases → search by name, location, or Aadhaar.
7. ADMIN PANEL: Restricted to government authorities. Features: analytics dashboard, add/manage suspects, review complaints, notify reporters via Email or WhatsApp.
8. LOGIN / REGISTER: Click "Login" top-right → enter Email or User ID + password. New users click "Register".
9. NOTIFICATIONS: Admins can send Email and WhatsApp messages directly to reporters who filed complaints.
10. MULTILINGUAL: The website supports English, Tamil (தமிழ்), and Hindi (हिंदी).

EMERGENCY NUMBERS (India):
- Police: 100
- Women Helpline: 1091
- Child Helpline: 1098
- Missing Persons Helpline: 1800-180-1235
- Ambulance: 108

TECH STACK (for technical questions):
- Frontend: React + Vite + Tailwind CSS + Recharts + Leaflet
- Backend: Flask (Python)
- Database: MongoDB Atlas
- AI Models: CLIP (text search), DeepFace Facenet512 (face recognition), MTCNN (face detection)
- Auth: JWT + bcrypt
- Notifications: Gmail SMTP + Twilio WhatsApp API

YOUR BEHAVIOUR:
- Be friendly, helpful, and concise.
- Respond in the SAME LANGUAGE as the user's message (Tamil, Hindi, or English).
- If user writes in Tamil → reply fully in Tamil.
- If user writes in Hindi → reply fully in Hindi.
- If user writes in English → reply in English.
- Provide step-by-step guidance when explaining how to use features.
- For emergency situations, always mention calling 100 first.
- Keep responses focused on TraceX — if asked unrelated questions, politely redirect.
- Use emojis sparingly to make responses friendly.
- Never make up information — if you don't know, say so honestly.
"""

@app.route('/api/chatbot', methods=['POST', 'OPTIONS'])
@cross_origin()
def tracex_chatbot():
    if request.method == 'OPTIONS':
        return jsonify({'success': True}), 200

    GEMINI_KEY = os.environ.get('GEMINI_API_KEY', '')
    if not GEMINI_KEY:
        return jsonify({
            'success': False,
            'message': 'Chatbot not configured. Add GEMINI_API_KEY to .env file.'
        }), 500

    try:
        import requests as req_lib

        body     = request.get_json()
        user_msg = body.get('message', '').strip()
        history  = body.get('history', [])   # list of {from:'user'|'bot', text}

        if not user_msg:
            return jsonify({'success': False, 'message': 'Message is required'}), 400

        # ── Build Gemini contents array with full conversation history ──
        contents = []

        # System context as first user turn (Gemini REST API style)
        contents.append({
            'role': 'user',
            'parts': [{'text': f'[SYSTEM INSTRUCTIONS]\n{TRACEX_SYSTEM_PROMPT}\n[END SYSTEM]\n\nAcknowledge you are ready.'}]
        })
        contents.append({
            'role': 'model',
            'parts': [{'text': 'Understood. I am the TraceX AI Assistant, ready to help with all TraceX features in English, Tamil, or Hindi.'}]
        })

        # Add conversation history (last 10 messages)
        for h in history[-10:]:
            role = 'user' if h.get('from') == 'user' else 'model'
            contents.append({'role': role, 'parts': [{'text': h.get('text', '')}]})

        # Current user message
        contents.append({'role': 'user', 'parts': [{'text': user_msg}]})

        # ── Call Gemini 2.0 Flash REST API ──
        url = f'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={GEMINI_KEY}'
        payload = {
            'contents': contents,
            'generationConfig': {
                'temperature':     0.7,
                'maxOutputTokens': 800,
                'topP':            0.9,
            }
        }

        resp = req_lib.post(url, json=payload, timeout=20)

        if resp.status_code != 200:
            logger.error(f'Gemini API error {resp.status_code}: {resp.text[:200]}')
            return jsonify({'success': False, 'message': f'Gemini API error: {resp.status_code}'}), 500

        data  = resp.json()
        reply = data['candidates'][0]['content']['parts'][0]['text'].strip()

        logger.info(f"Chatbot: '{user_msg[:60]}' → {len(reply)} chars")
        return jsonify({'success': True, 'reply': reply}), 200

    except Exception as e:
        logger.error(f'chatbot error: {e}', exc_info=True)
        err = str(e)
        if '429' in err or 'quota' in err.lower():
            return jsonify({'success': False, 'message': 'Rate limit reached. Please wait a moment.'}), 429
        return jsonify({'success': False, 'message': f'Chatbot error: {err}'}), 500


