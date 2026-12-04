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

---

## 4. Recommended QA Port Configuration (`15173` and `18000`–`18003`)

Use this configuration when port `8001` is occupied on the host machine (e.g., by Docker Desktop) or when running isolated QA verification.

### 4.1. Start Destination Services (`:18001`, `:18002`, `:18003`)
```powershell
$env:FINANCE_PORT="18001"
$env:LMS_PORT="18002"
$env:NOTIFICATION_PORT="18003"
.\services\venv\Scripts\python.exe .\services\run_all.py
```

### 4.2. Start Integration Middleware (`:18000`)
```powershell
$env:FINANCE_SERVICE_URL="http://localhost:18001"
$env:LMS_SERVICE_URL="http://localhost:18002"
$env:NOTIFICATION_SERVICE_URL="http://localhost:18003"
$env:MIDDLEWARE_PORT="18000"
cd middleware
.\.venv\Scripts\python.exe -m uvicorn app:app --host 0.0.0.0 --port 18000
```

### 4.3. Start Dashboard Frontend (`:15173`)
> **Important:** Pass `--port 15173 --strictPort` explicitly (do not run `npm run dev 15173` without `--port`, as Vite treats a bare positional argument as the root directory).

```powershell
$env:VITE_MIDDLEWARE_URL="http://localhost:18000"
$env:VITE_FINANCE_URL="http://localhost:18001"
$env:VITE_LMS_URL="http://localhost:18002"
$env:VITE_NOTIFICATION_URL="http://localhost:18003"
cd dashboard
node node_modules\vite\bin\vite.js --port 15173 --strictPort
```
Open `http://localhost:15173` in your browser.
