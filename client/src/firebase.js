import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDPNcu1UrIT-cNenshS0J01s93oF7ilxHE",
  authDomain: "reactoauth-5583f.firebaseapp.com",
  projectId: "reactoauth-5583f",
  storageBucket: "reactoauth-5583f.firebasestorage.app",
  messagingSenderId: "384821088917",
  appId: "1:384821088917:web:81800e925a88bb74e9c19c",
  measurementId: "G-95CF6WVK18"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
