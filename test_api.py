import requests

BASE_URL = "http://127.0.0.1:8000"

def test_registration():
    data = {
        "first_name": "Test",
        "last_name": "User",
        "email": "testuser4@example.com",
        "password": "password123",
        "role": "user"
    }
    r = requests.post(f"{BASE_URL}/register", json=data)
    print(f"Register status: {r.status_code}")
    print(f"Register response: {r.text}")
    return r.status_code

def test_login():
    data = {
        "email": "testuser4@example.com",
        "password": "password123"
    }
    r = requests.post(f"{BASE_URL}/login", json=data)
    print(f"Login status: {r.status_code}")
    print(f"Login response: {r.text}")
    return r.status_code

if __name__ == "__main__":
    if test_registration() in [200, 400]: # 400 if already exists
        test_login()
