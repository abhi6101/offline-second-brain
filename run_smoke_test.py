import requests
import json
import io
import fitz # PyMuPDF
import sys

BASE_URL = "http://localhost:8080/api"

print("=" * 60)
print("MULTI-USER OFFLINE RAG 'SECOND BRAIN' END-TO-END SMOKE TEST")
print("=" * 60)

# -------------------------------------------------------------------
# Test 1: Admin Login & RBAC Tests
# -------------------------------------------------------------------
print("\n[Test 1] Testing Admin Login (admin / admin123)...")
res = requests.post(f"{BASE_URL}/auth/login", json={"username": "admin", "password": "admin123"})
assert res.status_code == 200, f"Admin login failed: {res.status_code} {res.text}"
admin_data = res.json()
admin_token = admin_data["token"]
admin_role = admin_data["user"]["role"]
print(f"SUCCESS: Admin authenticated! Role: {admin_role}")
assert admin_role == "ROLE_ADMIN", "Expected ROLE_ADMIN for admin"

print("\n[Test 2] Testing Admin Access to GET /api/admin/stats...")
headers_admin = {"Authorization": f"Bearer {admin_token}"}
res = requests.get(f"{BASE_URL}/admin/stats", headers=headers_admin)
assert res.status_code == 200, f"Admin stats failed: {res.status_code} {res.text}"
stats = res.json()["stats"]
print(f"SUCCESS: Total Users: {stats['totalUsers']}, Active: {stats['activeUsers']}, Total Docs: {stats['totalDocuments']}")

print("\n[Test 3] Testing Admin Access to GET /api/admin/users...")
res = requests.get(f"{BASE_URL}/admin/users", headers=headers_admin)
assert res.status_code == 200, f"Admin users failed: {res.status_code} {res.text}"
users = res.json()["users"]
print(f"SUCCESS: Retrieved {len(users)} user account(s).")

# -------------------------------------------------------------------
# Test 2: Student 1 Signup & RBAC Forbidden Test
# -------------------------------------------------------------------
student1_user = "student_alpha"
print(f"\n[Test 4] Testing Student 1 Signup ({student1_user})...")
res = requests.post(f"{BASE_URL}/auth/signup", json={"username": student1_user, "password": "password123"})
if res.status_code == 400 and "already taken" in res.text:
    res = requests.post(f"{BASE_URL}/auth/login", json={"username": student1_user, "password": "password123"})

assert res.status_code == 200, f"Student 1 auth failed: {res.status_code} {res.text}"
student1_data = res.json()
student1_token = student1_data["token"]
student1_id = student1_data["user"]["id"]
student1_role = student1_data["user"]["role"]
print(f"SUCCESS: Student 1 authenticated. ID: {student1_id}, Role: {student1_role}")
assert student1_role == "ROLE_USER", "Expected ROLE_USER for student"

print("\n[Test 5] Verifying Student 1 is REJECTED from /api/admin/users (HTTP 403 Forbidden)...")
headers_student1 = {"Authorization": f"Bearer {student1_token}"}
res = requests.get(f"{BASE_URL}/admin/users", headers=headers_student1)
print(f"Student 1 status code for admin endpoint: {res.status_code}")
assert res.status_code == 403, f"Expected HTTP 403 Forbidden but received {res.status_code}"
print("SUCCESS: Non-admin student was strictly rejected with HTTP 403 Forbidden!")

# -------------------------------------------------------------------
# Test 3: Page-Aware PDF Ingestion (Apache PDFBox)
# -------------------------------------------------------------------
print("\n[Test 6] Generating and uploading 3-page sample lecture notes PDF for Student 1...")
doc = fitz.open()

page1 = doc.new_page()
page1.insert_text((50, 80), "Biology Chapter 4: Cellular Respiration\n\nPage 1: Overview of Cellular Metabolism.\nGlycolysis takes place in the cytoplasm and breaks glucose into two pyruvate molecules, producing a net gain of 2 ATP and 2 NADH molecules without requiring oxygen.")

page2 = doc.new_page()
page2.insert_text((50, 80), "Biology Chapter 4: Cellular Respiration\n\nPage 2: The Citric Acid Cycle (Krebs Cycle).\nPyruvate is converted into Acetyl-CoA and enters the mitochondrial matrix. The Krebs cycle produces electron carriers: 6 NADH, 2 FADH2, and 2 ATP per glucose.")

page3 = doc.new_page()
page3.insert_text((50, 80), "Biology Chapter 4: Cellular Respiration\n\nPage 3: Oxidative Phosphorylation and ATP Synthase.\nATP synthase utilizes the electrochemical proton gradient across the inner mitochondrial membrane. As hydrogen ions flow through ATP synthase, it drives the mechanical phosphorylation of ADP into ATP, generating approximately 28 to 32 ATP molecules.")

pdf_bytes = doc.write()
doc.close()

files = {"file": ("Biology_Chapter_4_Respiration.pdf", pdf_bytes, "application/pdf")}
res = requests.post(f"{BASE_URL}/documents/upload", headers=headers_student1, files=files)
assert res.status_code == 200, f"PDF Upload failed: {res.status_code} {res.text}"
upload_result = res.json()["document"]
doc_id = upload_result["id"]
print(f"SUCCESS: PDF Ingested! Doc ID: {doc_id}, Pages: {upload_result['pageCount']}, Chunks: {upload_result['chunkCount']}")
assert upload_result["pageCount"] == 3, f"Expected 3 pages, got {upload_result['pageCount']}"

# Verify Page Inspector Endpoint
print("\n[Test 7] Testing Citation Inspector endpoint GET /api/documents/{docId}/page/3...")
res = requests.get(f"{BASE_URL}/documents/{doc_id}/page/3", headers=headers_student1)
assert res.status_code == 200, f"Page inspector failed: {res.status_code} {res.text}"
page_data = res.json()["page"]
print(f"SUCCESS: Page content retrieved. Text starts with: '{page_data['pageText'][:70]}...'")
assert "ATP synthase" in page_data["pageText"], "Expected 'ATP synthase' on page 3"

# -------------------------------------------------------------------
# Test 4: Grounded Q&A with Structured Citations (Student 1)
# -------------------------------------------------------------------
query_text = "What is the primary role of ATP synthase in cellular respiration?"
print(f"\n[Test 8] Grounded Q&A as Student 1: '{query_text}'...")
res = requests.post(f"{BASE_URL}/query", headers=headers_student1, json={"query": query_text})
assert res.status_code == 200, f"Query failed: {res.status_code} {res.text}"
query_res = res.json()
print("=" * 40)
print(f"Answer: {query_res['answer']}")
print("=" * 40)
print(f"Latency: Retrieval = {query_res['retrievalMs']}ms | Generation = {query_res['generationMs']}ms | Total = {query_res['totalLatencyMs']}ms")
print(f"Citations count: {len(query_res['citations'])}")
assert len(query_res['citations']) > 0, "Expected at least 1 citation"
first_citation = query_res['citations'][0]
print(f"Top Citation: File={first_citation['fileName']}, Page={first_citation['pageNumber']}, Score={first_citation['score']}")
assert first_citation['pageNumber'] == 3, f"Expected Page 3 citation, got Page {first_citation['pageNumber']}"

# -------------------------------------------------------------------
# Test 5: Strict User Isolation Verification (Student 2)
# -------------------------------------------------------------------
student2_user = "student_beta"
print(f"\n[Test 9] Registering Student 2 ({student2_user}) with ZERO uploaded notes...")
res = requests.post(f"{BASE_URL}/auth/signup", json={"username": student2_user, "password": "password123"})
if res.status_code == 400 and "already taken" in res.text:
    res = requests.post(f"{BASE_URL}/auth/login", json={"username": student2_user, "password": "password123"})

assert res.status_code == 200, f"Student 2 auth failed: {res.status_code} {res.text}"
student2_token = res.json()["token"]
headers_student2 = {"Authorization": f"Bearer {student2_token}"}

print("Asking the EXACT SAME question as Student 2...")
res = requests.post(f"{BASE_URL}/query", headers=headers_student2, json={"query": query_text})
assert res.status_code == 200, f"Student 2 query failed: {res.status_code} {res.text}"
student2_query_res = res.json()
print(f"Student 2 Answer: {student2_query_res['answer']}")
print(f"Student 2 Citations count: {len(student2_query_res['citations'])}")
assert len(student2_query_res['citations']) == 0, "Student 2 must not see Student 1 citations"
assert "cannot find sufficient evidence" in student2_query_res['answer'], "Expected strict grounded refusal"
print("SUCCESS: Strict Per-User Data Isolation CONFIRMED! Student 2 cannot access Student 1's documents.")

# -------------------------------------------------------------------
# Test 6: Evaluation Endpoints (GET /api/eval/metrics and POST /api/eval/run)
# -------------------------------------------------------------------
print("\n[Test 10] Testing Evaluation Endpoints for Student 1...")
# 1. Seed sample pairs
res = requests.post(f"{BASE_URL}/eval/seed-samples", headers=headers_student1)
assert res.status_code == 200, f"Seed failed: {res.status_code} {res.text}"
print(f"Seeded sample evaluation pairs: {res.json()['pairsSeeded']}")

# 2. Add specific ground truth pair for page 3
res = requests.post(f"{BASE_URL}/eval/pairs", headers=headers_student1, json={
    "docId": doc_id,
    "expectedPage": 3,
    "queryText": "How does ATP synthase work in oxidative phosphorylation?",
    "expectedAnswer": "ATP synthase uses the electrochemical proton gradient."
})
assert res.status_code == 200, f"Add eval pair failed: {res.status_code} {res.text}"
print("Registered custom evaluation pair for Page 3.")

# 3. GET /api/eval/metrics
print("Calling GET /api/eval/metrics...")
res = requests.get(f"{BASE_URL}/eval/metrics", headers=headers_student1)
assert res.status_code == 200, f"GET /api/eval/metrics failed: {res.status_code} {res.text}"
metrics_data = res.json()
print(f"SUCCESS: GET /api/eval/metrics returned HTTP 200! Tests: {metrics_data['report']['totalTests']}, Hit@5 rate: {metrics_data['report']['hitAtKRate']}%")

# 4. POST /api/eval/run
print("Calling POST /api/eval/run...")
res = requests.post(f"{BASE_URL}/eval/run", headers=headers_student1)
assert res.status_code == 200, f"POST /api/eval/run failed: {res.status_code} {res.text}"
run_report = res.json()["report"]
print(f"SUCCESS: POST /api/eval/run returned HTTP 200! Hits: {run_report['hits']}/{run_report['totalTests']} (Hit@5: {run_report['hitAtKRate']}%)")

print("\n" + "=" * 60)
print("ALL 10 END-TO-END SMOKE TESTS PASSED WITH 100% SUCCESS!")
print("=" * 60)
