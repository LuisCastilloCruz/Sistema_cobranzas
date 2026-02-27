# Sistema de Cobranzas (OTV)

Sistema web para gestión de cuentas por cobrar: dashboard, vencimientos, vendedores, importación Excel, alertas y envío rápido por WhatsApp.

## Stack
- **Frontend:** React + Vite + TypeScript + MUI + Recharts
- **Backend:** FastAPI (Python) + SQLAlchemy
- **DB:** SQLite (por defecto) *(puede migrarse a PostgreSQL en producción)*
- **Deploy recomendado:** Ubuntu + Nginx + Systemd

---

# 1) Requisitos

## Para desarrollo local
- Node.js 18+ (recomendado 20)
- Python 3.10+ (recomendado 3.11)
- Git

## Para servidor (producción)
- Ubuntu 22.04+ recomendado
- Nginx
- Python 3.10+
- Node.js 18+ (solo para compilar frontend)

---

# 2) Clonar proyecto

git clone https://github.com/LuisCastilloCruz/Sistema_cobranzas.git
cd Sistema_cobranzas

# 3) pasos para levantar el servidor
##primero el frontend 
##instalamos dependencias

cd frontend
npm install
npm run dev

# esto para producción

npm run build


# 4) Pasos para levantar el servidor backend



cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/Mac:
source .venv/bin/activate

pip install -r requirements.txt


# Variables de entorno



APP_ENV=dev
DATABASE_URL=sqlite:///./cobranzas.db
SECRET_KEY=tu_secret
CORS_ORIGINS=http://localhost:5173

uvicorn app.main:app --reload --host 0.0.0.0 --port 8000









```bash




