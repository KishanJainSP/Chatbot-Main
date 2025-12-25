import requests
import sys
import json
import base64
from datetime import datetime
from io import BytesIO
from PIL import Image
import numpy as np

class MedicalAITester:
    def __init__(self, base_url="https://medixpert.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.test_patient_id = None
        self.test_record_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'} if not files else {}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers)
            elif method == 'POST':
                if files:
                    response = requests.post(url, data=data, files=files)
                else:
                    response = requests.post(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Error: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def create_test_image(self):
        """Create a simple test image"""
        # Create a simple 224x224 RGB image
        img = Image.new('RGB', (224, 224), color='white')
        # Add some simple patterns to make it look like a medical image
        pixels = np.array(img)
        # Add some noise and patterns
        pixels[50:150, 50:150] = [200, 200, 200]  # Gray square
        pixels[100:120, 100:120] = [100, 100, 100]  # Darker square
        
        img = Image.fromarray(pixels)
        buffer = BytesIO()
        img.save(buffer, format='PNG')
        buffer.seek(0)
        return buffer

    def test_health_check(self):
        """Test health check endpoint"""
        return self.run_test(
            "Health Check",
            "GET",
            "health",
            200
        )

    def test_dashboard_stats(self):
        """Test dashboard stats endpoint"""
        return self.run_test(
            "Dashboard Stats",
            "GET", 
            "dashboard/stats",
            200
        )

    def test_create_patient(self):
        """Test patient creation"""
        test_patient = {
            "name": f"Test Patient {datetime.now().strftime('%H%M%S')}",
            "age": 45,
            "gender": "male",
            "medical_history": "Test medical history for automated testing"
        }
        
        success, response = self.run_test(
            "Create Patient",
            "POST",
            "patients",
            200,
            data=test_patient
        )
        
        if success and 'id' in response:
            self.test_patient_id = response['id']
            print(f"   Created patient ID: {self.test_patient_id}")
            return True
        return False

    def test_get_patients(self):
        """Test getting all patients"""
        return self.run_test(
            "Get All Patients",
            "GET",
            "patients",
            200
        )

    def test_get_patient_by_id(self):
        """Test getting specific patient"""
        if not self.test_patient_id:
            print("❌ No test patient ID available")
            return False
            
        return self.run_test(
            "Get Patient by ID",
            "GET",
            f"patients/{self.test_patient_id}",
            200
        )

    def test_upload_image_record(self):
        """Test image upload"""
        if not self.test_patient_id:
            print("❌ No test patient ID available")
            return False

        # Create test image
        test_image = self.create_test_image()
        
        form_data = {
            'patient_id': self.test_patient_id,
            'title': 'Test Chest X-Ray',
            'description': 'Automated test image upload'
        }
        
        files = {
            'file': ('test_image.png', test_image, 'image/png')
        }
        
        success, response = self.run_test(
            "Upload Image Record",
            "POST",
            "records/image",
            200,
            data=form_data,
            files=files
        )
        
        if success and 'id' in response:
            self.test_record_id = response['id']
            print(f"   Created record ID: {self.test_record_id}")
            return True
        return False

    def test_create_text_record(self):
        """Test text record creation"""
        if not self.test_patient_id:
            print("❌ No test patient ID available")
            return False

        text_data = {
            "patient_id": self.test_patient_id,
            "title": "Test Clinical Notes",
            "text": "Patient presents with chest pain. Physical examination reveals normal heart sounds. Blood pressure 120/80. Recommend follow-up in 2 weeks."
        }
        
        success, response = self.run_test(
            "Create Text Record",
            "POST",
            "records/text",
            200,
            data=text_data
        )
        
        if success and 'id' in response:
            print(f"   Created text record ID: {response['id']}")
            return True
        return False

    def test_get_patient_records(self):
        """Test getting patient records"""
        if not self.test_patient_id:
            print("❌ No test patient ID available")
            return False
            
        return self.run_test(
            "Get Patient Records",
            "GET",
            f"records/{self.test_patient_id}",
            200
        )

    def test_image_analysis(self):
        """Test image analysis"""
        if not self.test_record_id:
            print("❌ No test record ID available")
            return False
            
        print("⏳ Image analysis may take 10-15 seconds...")
        success, response = self.run_test(
            "Analyze Image",
            "POST",
            f"analyze/image/{self.test_record_id}",
            200
        )
        
        if success:
            print(f"   Risk Score: {response.get('risk_score', 'N/A')}")
            print(f"   Findings: {len(response.get('findings', []))} detected")
            print(f"   Heatmap: {'Generated' if response.get('heatmap') else 'Not generated'}")
        
        return success

    def test_chat_functionality(self):
        """Test chat functionality"""
        if not self.test_patient_id:
            print("❌ No test patient ID available")
            return False

        chat_data = {
            "session_id": f"test-session-{datetime.now().strftime('%H%M%S')}",
            "message": "What are the key findings for this patient?",
            "patient_id": self.test_patient_id,
            "include_records": True
        }
        
        print("⏳ Chat response may take 5-10 seconds...")
        success, response = self.run_test(
            "Chat with AI",
            "POST",
            "chat",
            200,
            data=chat_data
        )
        
        if success:
            print(f"   Response length: {len(response.get('response', ''))} characters")
        
        return success

    def test_report_generation(self):
        """Test report data generation"""
        if not self.test_patient_id:
            print("❌ No test patient ID available")
            return False
            
        return self.run_test(
            "Generate Report Data",
            "GET",
            f"report/{self.test_patient_id}",
            200
        )

def main():
    print("🏥 MedixPert Medical AI Chatbot - Backend API Testing")
    print("=" * 60)
    
    tester = MedicalAITester()
    
    # Core API Tests
    print("\n📋 CORE API TESTS")
    print("-" * 30)
    
    # Health check
    tester.test_health_check()
    
    # Dashboard stats
    tester.test_dashboard_stats()
    
    # Patient management
    print("\n👥 PATIENT MANAGEMENT TESTS")
    print("-" * 30)
    
    tester.test_get_patients()
    
    if tester.test_create_patient():
        tester.test_get_patient_by_id()
        
        # Medical records
        print("\n📄 MEDICAL RECORDS TESTS")
        print("-" * 30)
        
        if tester.test_upload_image_record():
            tester.test_image_analysis()
        
        tester.test_create_text_record()
        tester.test_get_patient_records()
        
        # AI Features
        print("\n🤖 AI FEATURES TESTS")
        print("-" * 30)
        
        tester.test_chat_functionality()
        tester.test_report_generation()
    
    # Print results
    print("\n" + "=" * 60)
    print(f"📊 TEST RESULTS: {tester.tests_passed}/{tester.tests_run} tests passed")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())