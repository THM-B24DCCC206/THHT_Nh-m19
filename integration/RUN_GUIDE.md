# RUN GUIDE — Group 19 Full System (`integration/group19`)

## 1. Start Destination Services (TV1 — `:8001`, `:8002`, `:8003`)
*(Ensure port `8001` is free from any unrelated process first.)*
```powershell
cd services
..\middleware\.venv\Scripts\python.exe run_all.py
```

## 2. Start Integration Middleware (TV2 — `:8000`)
```powershell
cd middleware
.\.venv\Scripts\uvicorn.exe app:app --host 0.0.0.0 --port 8000
```

## 3. Start Dashboard Frontend (TV3 — `:5173`)
```powershell
cd dashboard
Copy-Item .env.example .env
npm ci
npm run dev
```
Open `http://localhost:5173` in your browser.
