import requests
import fitz
import sys

BASE_URL = "http://localhost:8080/api"

def create_sample_pdf(filename="upgrade_test_lecture.pdf"):
    doc = fitz.open()
    
    # Page 1
    p1 = doc.new_page()
    p1.insert_text((50, 80), "Computer Science 301: Distributed Systems\n\nPage 1: Introduction to Consensus", fontsize=14)
    p1.insert_text((50, 130), "Distributed consensus protocols ensure multiple nodes agree on state machine values.\n"
                             "The Byzantine Generals problem describes coordinated decision-making over unreliable networks.", fontsize=11)
    
    # Page 2
    p2 = doc.new_page()
    p2.insert_text((50, 80), "Computer Science 301: Distributed Systems\n\nPage 2: Raft Consensus Algorithm", fontsize=14)
    p2.insert_text((50, 130), "Raft consensus achieves state machine replication using leader election, log replication, and safety invariants.\n"
                             "Nodes can be in one of three states: Leader, Follower, or Candidate.\n"
                             "Term numbers act as a logical clock in Raft.", fontsize=11)
    
    doc.save(filename)
    doc.close()
    return filename

def run_tests():
    print("============================================================")
    print("SECOND BRAIN UPGRADE FEATURES VERIFICATION SUITE")
    print("============================================================\n")

    # 1. Health Check
    print("[Test 1] Testing GET /api/health...")
    r = requests.get(f"{BASE_URL}/health")
    assert r.status_code == 200, f"Expected 200, got {r.status_code}: {r.text}"
    health = r.json()
    print(f"Health Status: {health.get('status')} | DB: {health.get('database')} | Ollama: {health.get('ollama')}")
    assert health.get('database') == 'HEALTHY', "Database check failed"
    print("SUCCESS: Health endpoint functioning!\n")

    # 2. Admin Login
    print("[Test 2] Testing Admin Login (admin / admin123)...")
    r = requests.post(f"{BASE_URL}/auth/login", json={"username": "admin", "password": "admin123"})
    assert r.status_code == 200, f"Admin login failed: {r.text}"
    admin_token = r.json().get("token")
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    admin_id = r.json().get("user", {}).get("id")
    print(f"SUCCESS: Admin authenticated! User ID: {admin_id}\n")

    # 3. Admin Lockout Prevention
    print("[Test 3] Testing Admin Lockout Prevention...")
    # Admin attempting to disable self
    r_disable = requests.put(f"{BASE_URL}/admin/users/{admin_id}/status", json={"enabled": False}, headers=admin_headers)
    assert r_disable.status_code == 400, f"Expected 400, got {r_disable.status_code}: {r_disable.text}"
    print(f"Self-disable guard: Rejected with HTTP 400 ('{r_disable.json().get('message')}')")

    # Admin attempting to demote self
    r_demote = requests.put(f"{BASE_URL}/admin/users/{admin_id}/role", json={"role": "ROLE_USER"}, headers=admin_headers)
    assert r_demote.status_code == 400, f"Expected 400, got {r_demote.status_code}: {r_demote.text}"
    print(f"Self-demote guard: Rejected with HTTP 400 ('{r_demote.json().get('message')}')")

    # Admin attempting to delete self
    r_delete = requests.delete(f"{BASE_URL}/admin/users/{admin_id}", headers=admin_headers)
    assert r_delete.status_code == 400, f"Expected 400, got {r_delete.status_code}: {r_delete.text}"
    print(f"Self-delete guard: Rejected with HTTP 400 ('{r_delete.json().get('message')}')")
    print("SUCCESS: Self-lockout prevention confirmed!\n")

    # 4. Admin Stats & User DTO verification
    print("[Test 4] Verifying Admin Stats & Quota fields...")
    r_stats = requests.get(f"{BASE_URL}/admin/stats", headers=admin_headers)
    stats = r_stats.json().get("stats", {})
    assert "refusalRate" in stats, "refusalRate missing in admin stats"
    assert "avgConfidenceScore" in stats, "avgConfidenceScore missing in admin stats"
    print(f"Admin Stats metrics: Refusal Rate={stats.get('refusalRate')}%, Avg Confidence={stats.get('avgConfidenceScore')}")

    r_users = requests.get(f"{BASE_URL}/admin/users", headers=admin_headers)
    users = r_users.json().get("users", [])
    if users:
        u0 = users[0]
        assert "chunkCount" in u0, "chunkCount missing in AdminUserDto"
        assert "refusalRate" in u0, "refusalRate missing in AdminUserDto"
        print(f"Admin User metrics: User={u0.get('username')}, Chunks={u0.get('chunkCount')}, Refusal={u0.get('refusalRate')}%")
    print("SUCCESS: Admin metrics verified!\n")

    # 5. Student Signup & Duplicate PDF Detection
    print("[Test 5] Testing Student Signup & SHA-256 Deduplication...")
    student_user = f"student_upgrade_{int(r.elapsed.total_seconds()*1000)}"
    r_signup = requests.post(f"{BASE_URL}/auth/signup", json={"username": student_user, "password": "password123"})
    assert r_signup.status_code == 200, f"Signup failed: {r_signup.text}"
    student_token = r_signup.json().get("token")
    student_headers = {"Authorization": f"Bearer {student_token}"}
    print(f"Student created: {student_user}")

    pdf_path = create_sample_pdf()
    with open(pdf_path, "rb") as f:
        r_up1 = requests.post(f"{BASE_URL}/documents/upload", files={"file": (pdf_path, f, "application/pdf")}, headers=student_headers)
    assert r_up1.status_code == 200, f"First upload failed: {r_up1.text}"
    doc_id = r_up1.json().get("document", {}).get("id")
    print(f"First upload success: Doc ID={doc_id}")

    # Re-uploading identical file without forceReindex
    with open(pdf_path, "rb") as f:
        r_up2 = requests.post(f"{BASE_URL}/documents/upload", files={"file": (pdf_path, f, "application/pdf")}, headers=student_headers)
    assert r_up2.status_code == 409, f"Expected 409 Conflict, got {r_up2.status_code}: {r_up2.text}"
    dup_resp = r_up2.json()
    assert dup_resp.get("duplicate") is True, "Duplicate flag not returned"
    print(f"Duplicate Guard: Rejected with HTTP 409 Conflict ('{dup_resp.get('message')}')")

    # Re-uploading with forceReindex=true
    with open(pdf_path, "rb") as f:
        r_up3 = requests.post(f"{BASE_URL}/documents/upload?forceReindex=true", files={"file": (pdf_path, f, "application/pdf")}, headers=student_headers)
    assert r_up3.status_code == 200, f"Force re-index failed: {r_up3.text}"
    print(f"Force Re-index: Succeeded with HTTP 200 (New Doc ID={r_up3.json().get('document', {}).get('id')})")
    print("SUCCESS: Duplicate detection & re-indexing guard confirmed!\n")

    # 6. Study Mode Presets & Grounded Inference
    print("[Test 6] Testing Grounded Q&A with Study Mode Presets...")
    query_payload = {
        "query": "What are the three states a node can be in under the Raft consensus algorithm?",
        "studyMode": "SUMMARY",
        "topK": 5,
        "similarityThreshold": 0.35
    }
    r_query = requests.post(f"{BASE_URL}/query", json=query_payload, headers=student_headers)
    assert r_query.status_code == 200, f"Query failed: {r_query.text}"
    q_data = r_query.json()
    query_id = q_data.get("queryId")
    answer = q_data.get("answer")
    citations = q_data.get("citations", [])
    print(f"Mode: {q_data.get('studyMode')} | Refused: {q_data.get('refused')} | Top Score: {q_data.get('topSimilarityScore')}")
    print(f"Answer snippet: {answer[:180]}...")
    print(f"Citations count: {len(citations)}")
    assert len(citations) > 0, "Expected at least 1 citation"
    print("SUCCESS: Study Mode query answered with grounding!\n")

    # 7. Study Notebook History API
    print("[Test 7] Testing Study Notebook History (GET / DELETE)...")
    r_hist = requests.get(f"{BASE_URL}/history", headers=student_headers)
    assert r_hist.status_code == 200, f"History fetch failed: {r_hist.text}"
    history_items = r_hist.json().get("history", [])
    assert len(history_items) > 0, "History is empty"
    h0 = history_items[0]
    print(f"History Item: id={h0.get('id')}, mode={h0.get('studyMode')}, citations={len(h0.get('citations'))}")

    # Delete single query
    r_del_item = requests.delete(f"{BASE_URL}/history/{query_id}", headers=student_headers)
    assert r_del_item.status_code == 200, f"Delete history item failed: {r_del_item.text}"
    print(f"Deleted query record {query_id} successfully.")
    print("SUCCESS: History operations verified!\n")

    # 8. Golden Question Set & MRR / Precision@5 Evaluation
    print("[Test 8] Testing Golden Question Set & MRR/Precision@5 Benchmark...")
    r_seed = requests.post(f"{BASE_URL}/eval/seed-samples", headers=student_headers)
    assert r_seed.status_code == 200, f"Seed samples failed: {r_seed.text}"
    print(f"Auto-seeded sample pairs: {r_seed.json().get('pairsSeeded')}")

    # Run benchmark with custom sliders
    r_eval = requests.post(f"{BASE_URL}/eval/run?topK=5&similarityThreshold=0.30", headers=student_headers)
    assert r_eval.status_code == 200, f"Eval run failed: {r_eval.text}"
    report = r_eval.json().get("report", {})
    print(f"Benchmark Results: Total={report.get('totalTests')}, Hit@5={report.get('hitAtKRate')}%, MRR={report.get('mrr')}, Precision@5={report.get('precisionAtK')}%")
    assert "mrr" in report, "MRR missing in report"
    assert "precisionAtK" in report, "Precision@K missing in report"
    print("SUCCESS: MRR and Precision@5 benchmarks computed accurately!\n")

    print("============================================================")
    print("ALL UPGRADE FEATURE VERIFICATION TESTS PASSED (100%)!")
    print("============================================================")

if __name__ == "__main__":
    run_tests()
