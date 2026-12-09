# Multi-User Offline RAG "Second Brain" (Spring Boot + React + Ollama)

A 100% offline, privacy-first, multi-user academic study assistant and knowledge vault built with **Spring Boot 3.4.x (Java 21+)**, **Spring AI**, **MySQL 8.0**, **Persistent SimpleVectorStore (JSON on disk)**, **Apache PDFBox**, **React (Vite + Tailwind CSS)**, and **Ollama**. Optimized to run smoothly on an **8 GB RAM laptop** with zero external API calls and zero Docker/PostgreSQL dependencies.

---

## 🌟 Key Features

1. **Authentication & Role-Based Access Control (RBAC)**:
   - Stateless JWT tokens (signed via HS256) containing `userId` and `role`.
   - Pre-seeded superadmin account (`admin` / `admin123`) on application boot.
   - Strict per-user data isolation: every vector chunk contains `userId` in metadata, and every similarity search enforces server-side metadata filtering (`userId == currentUserId`) derived directly from the authenticated JWT principal.

2. **Full Admin Panel (`ROLE_ADMIN` Only)**:
   - Backend `/api/admin/**` endpoints secured with `@PreAuthorize("hasRole('ADMIN')")`.
   - Real-time system KPI cards: Total Users, Active Users, Total Documents, Total Pages, Vector Chunks, Total Queries, System Latencies, and 👍/👎 Satisfaction Rate.
   - All-Users Management Table: Enable/Disable user accounts, promote/demote roles (`ROLE_USER` / `ROLE_ADMIN`), and execute **Cascading Deletions** (removes SQL entities, physical PDF files, and vector embeddings in pgvector).

3. **Page-Aware PDF Ingestion (Apache PDFBox)**:
   - Upload lecture notes via React UI (`POST /api/documents/upload`).
   - Apache PDFBox extracts text page-by-page, chunking (~400–600 tokens with overlap) while tagging exact `docId`, `fileName`, and `pageNumber` coordinates.
   - Embeds locally via Spring AI Ollama (`nomic-embed-text`, 768 dimensions) into `data/vector_store.json`.
   - Saves raw page text in MySQL for instant lookup by the React Source Page Inspector.

4. **Grounded Q&A, Markdown & Source Page Inspector**:
   - Scope selector: Query across all uploaded notes or isolate search to a specific document.
   - Strict Grounding & Hallucination Guard: Refuses clearly if similarity score is below cutoff (`similarity-threshold: 0.40`).
   - Markdown rendering via `react-markdown` + `remark-gfm` (headings, bold text, bullet points).
   - Structured citations (`[Doc: Notes.pdf | Page 4 | 92% Match]`). Clicking any citation badge opens the in-app **Page Inspector Modal** displaying the exact extracted page text with the cited snippet highlighted in yellow.
   - Latency breakdown tags (`Retrieval: 28ms | Gen: 640ms | Total: 668ms`) and `👍` / `👎` feedback buttons.

5. **Hit@5 Retrieval Benchmark Runner**:
   - Built-in benchmark suite to evaluate whether expected target pages appear in the top-5 retrieved chunks.
   - Includes one-click automatic test pair generation from uploaded documents.

---

## 💻 8 GB RAM Memory Budget

| Component | RAM Footprint | Optimization Technique |
| :--- | :--- | :--- |
| **Windows OS + System** | ~2.8 GB | Base system processes |
| **Ollama (`qwen2.5:3b`)** | ~2.0 GB | 4-bit quantized model (`Q4_K_M`), unloaded when idle |
| **Ollama (`nomic-embed-text`)** | ~300 MB | 768-dim lightweight embedding model |
| **MySQL 8.0** | ~180 MB | Local relational database for JPA entities |
| **Spring AI Persistent SimpleVectorStore** | ~50 MB | In-memory with auto-sync to `data/vector_store.json` |
| **Spring Boot JVM** | ~400 MB | Capped with `-Xms256m -Xmx512m -XX:+UseG1GC` |
| **Node.js (Vite Dev)** | ~80 MB | Lightweight dev server |
| **Total Expected Usage** | **~5.8 GB** | **Comfortably fits in 8 GB RAM with ~2.2 GB headroom** |

---

## 📁 Project Structure

```
rag-9th/
├── backend/
│   ├── pom.xml
│   ├── src/main/java/com/secondbrain/
│   │   ├── SecondBrainApplication.java
│   │   ├── config/              # WebSecurityConfig, DataInitializer, schema.sql
│   │   ├── security/            # JwtUtils, JwtAuthenticationFilter, UserPrincipal, CustomUserDetailsService
│   │   ├── admin/               # AdminService (User management, stats, cascade delete)
│   │   ├── ingestion/           # PdfIngestionService (Apache PDFBox), TextChunker
│   │   ├── retrieval/           # RetrievalService (pgvector similarity search, userId metadata filter)
│   │   ├── generation/          # GroundedGenerationService (strict prompt, similarity threshold cutoff)
│   │   ├── evaluation/          # EvaluationService (Hit@5 benchmark runner, sample test generator)
│   │   ├── controller/          # AuthController, DocumentController, QueryController, EvaluationController, AdminController
│   │   ├── repository/          # UserRepository, DocumentRepository, DocumentPageRepository, QueryLogRepository, EvaluationPairRepository
│   │   ├── model/               # User, Role, Document, DocumentPage, QueryLog, EvaluationPair
│   │   └── dto/                 # Request & Response DTOs
│   └── src/main/resources/
│       ├── application.yml
│       └── schema.sql
├── frontend/
│   ├── package.json
│   ├── vite.config.js           # Proxies /api to http://localhost:8080
│   ├── tailwind.config.js
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   ├── index.css
│   │   ├── context/AuthContext.jsx
│   │   ├── services/api.js      # Axios instance with Bearer interceptor
│   │   └── components/
│   │       ├── Navbar.jsx
│   │       ├── AuthModal.jsx
│   │       ├── ChatView.jsx
│   │       ├── DocumentLibrary.jsx
│   │       ├── PageInspectorModal.jsx
│   │       ├── EvalDashboard.jsx
│   │       └── AdminPanel.jsx
├── docker-compose.yml           # PostgreSQL 16 + pgvector container
└── README.md
```

---

## 🚀 Setup & Startup Guide

### Step 1: Pull Local Ollama Models

Make sure [Ollama](https://ollama.com/) is installed and running on your laptop:

```bash
# 1. Pull the embedding model (768 dimensions)
ollama pull nomic-embed-text

# 2. Pull the chat LLM (qwen2.5:3b)
ollama pull qwen2.5:3b
```

---

### Step 2: Configure Local MySQL

Make sure MySQL Server (e.g. MySQL 8.0) is running locally on port **3306**:
1. Spring Boot automatically creates the database if it doesn't exist via:
   `jdbc:mysql://localhost:3306/second_brain_db?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`
2. If your MySQL `root` password is not `root`, set the `MYSQL_PASSWORD` environment variable or update `backend/src/main/resources/application.yml`:
   ```powershell
   $env:MYSQL_PASSWORD = "your_mysql_password"
   ```
3. Vector embeddings are managed by Spring AI's `PersistentVectorStore` and automatically saved to `data/vector_store.json` on disk with zero Docker or pgvector setup required.

---

### Step 3: Run the Spring Boot Backend

```bash
cd backend

# Build and run with 8GB RAM JVM caps:
mvn spring-boot:run -Dspring-boot.run.jvmArguments="-Xms256m -Xmx512m -XX:+UseG1GC"
```
The backend starts on port **8080**.

---

### Step 4: Run the React Frontend

In a new terminal:
```bash
cd frontend

# Install dependencies
npm install

# Start Vite dev server
npm run dev
```
Open your browser at:
👉 **`http://localhost:5173`**

---

## 🔑 Default Accounts & Role Verification

- **Default Administrator**:
  - Username: `admin`
  - Password: `admin123`
  - Has access to the **Admin Panel** tab: view all users, toggle status, promote/demote roles, cascade delete users, and inspect system KPIs.
- **Student User**:
  - Click **Sign Up** on the login screen (e.g. `student1` / `password123`).
  - Has access to **Study Q&A**, **Documents**, and **Eval & Metrics**. Data is completely isolated from other students.
