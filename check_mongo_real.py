from pymongo import MongoClient
import os

MONGO_DETAILS = os.getenv("MONGO_DETAILS", "mongodb://localhost:27017")
client = MongoClient(MONGO_DETAILS)
db = client.vision_forensics

print(f"Databases: {client.list_database_names()}")
print(f"Collections in 'vision_forensics': {db.list_collection_names()}")
if "users" in db.list_collection_names():
    user_count = db.users.count_documents({})
    print(f"User count: {user_count}")
    if user_count > 0:
        u = db.users.find_one()
        print(f"Sample user hash prefix: {u.get('password')[:10] if u.get('password') else 'No password'}")
else:
    print("Collection 'users' not found!")
