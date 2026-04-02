from flask_pymongo import PyMongo
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime
from app import mongo

class User:
    @staticmethod
    def create(user_data):
        user_data['password'] = generate_password_hash(user_data['password'])
        user_data['created_at'] = datetime.utcnow()
        return mongo.db.users.insert_one(user_data)

    @staticmethod
    def find_by_aadhaar(aadhaar_id):
        return mongo.db.users.find_one({"aadhaarId": aadhaar_id})

    @staticmethod
    def find_by_email(email):
        return mongo.db.users.find_one({"email": email})
    
class MissingPerson:
    @staticmethod
    def create(report_data):
        report_data['created_at'] = datetime.utcnow()
        report_data['status'] = 'active'  # active, found, closed
        return mongo.db.missing_persons.insert_one(report_data)

    @staticmethod
    def find_by_aadhaar(aadhaar_id):
        return mongo.db.missing_persons.find_one({"missing_aadhaar": aadhaar_id})